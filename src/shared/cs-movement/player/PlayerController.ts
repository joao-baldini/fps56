/**
 * @license
 * @unsurf/cs-movement — Counter-Strike style movement physics
 * Copyright 2026 unsurf
 * SPDX-License-Identifier: Apache-2.0
 */
// Modificado para o RIXA: sem captura de teclado/mouse nem histórico de depuração (o jogo grava e repõe o estado a cada comando, ver ../move.ts).
// Per-tick player simulation following Source's CGameMovement pipeline
// (cstrike15_src@f82112a): duck -> ladder -> StartGravity -> CheckJumpButton
// -> Friction/Accelerate (ground) or AirAccelerate (air/surf) + TryPlayerMove
// -> CategorizePosition -> FinishGravity. All state is in Source units, Y-up.
//
// This class IS a MovementContext (see MovementContext.ts) — its fields are
// passed by reference to each extracted behavior (Jump, WalkMove, ...), so
// tick() is a thin, ordered sequence of calls with no extra allocation.

import { type Vec3, clone, copy, length2D, set, vec3 } from '../math/vec3.ts';
import { recoverStamina } from '../physics/Stamina/Stamina.ts';
import { createTraceResult } from '../physics/Collision/Collision.ts';
import type { LadderVolume, TraceResult } from '../physics/Collision/Collision.types.ts';
import type { World } from '../physics/World/World.ts';
import type { Settings } from '../settings/Settings.types.ts';

import { type InputState, type MovementContext } from './MovementContext.ts';
import { DUCK_MAXS, DUCK_MINS, STAND_MAXS, STAND_MINS, updateDuck } from './Duck/Duck.ts';
import { DUCK_SPEED_IDEAL, EYE_DUCK, EYE_STAND } from './Duck/Duck.config.ts';
import { checkLadder, ladderMove } from './Ladder/Ladder.ts';
import { checkJump } from './Jump/Jump.ts';
import { checkVelocity } from './CheckVelocity/CheckVelocity.ts';
import { finishGravity, startGravity } from './Gravity/Gravity.ts';
import { walkMove } from './WalkMove/WalkMove.ts';
import { airMove } from './AirMove/AirMove.ts';
import { categorizePosition } from './CategorizePosition/CategorizePosition.ts';
import { START_OF_TICK_LIFTOFF_VELOCITY } from './CategorizePosition/CategorizePosition.config.ts';
import { checkStuck } from './StuckCheck/StuckCheck.ts';
import { detectBlockedMove } from './BlockedMove/BlockedMove.ts';
import { ContactLog } from './ContactLog/ContactLog.ts';

/** Optional host hooks. Movement never logs or touches globals on its own. */
export interface PlayerOptions {
  /** Called on anomalies (unstuck pops, velocity kills). Default: no-op. */
  log?: (msg: string) => void;
}

export class PlayerController implements MovementContext {
  readonly world: World;
  readonly settings: Settings;
  readonly log: (msg: string) => void;

  origin: Vec3;
  velocity = vec3();
  yaw = 0; // degrees; 0 looks down -Z
  pitch = 0;

  onGround = false;
  surfaceFriction = 1;
  groundNormal = vec3(0, 1, 0);
  ducked = false;
  ducking = false;
  duckFlag = false;
  duckHeld = false;
  duckFrac = 0; // m_flDuckAmount: 0 standing, 1 ducked (drives eye height)
  duckSpeed = DUCK_SPEED_IDEAL;
  rawDuckPrev = false;
  lastDuckTime = Number.NEGATIVE_INFINITY;
  fullDuckX = 0;
  fullDuckZ = 0;
  time = 0;
  onLadder: LadderVolume | null = null;

  /** True while standing on a surf-steep slope (airborne rules, no friction). */
  surfing = false;
  /** True from the moment surfing starts until the next real ground landing. */
  surfedSinceGrounded = false;

  // Interpolation snapshots (position + eye height per tick).
  prevPos: Vec3;
  currPos: Vec3;
  prevEye = EYE_STAND;
  currEye = EYE_STAND;

  landPunch = 0; // downward view offset from landing, decays each tick

  /** 0..settings.stamina.max; only meaningful while settings.stamina.enabled. */
  stamina = 0;
  /** Quality of the most recent takeoff; only set while settings.perf.enabled. */
  lastHopQuality: 'perfect' | 'normal' | null = null;

  readonly input: InputState = {
    forward: false,
    back: false,
    left: false,
    right: false,
    jump: false,
    duck: false,
    walk: false,
    reset: false,
  };

  oldJump = false; // was +jump held last tick (Source's pogo-stick check)
  ladderCooldown = 0; // seconds before ladder can re-grip after jump-off
  ladderJumpAllowedAt = 0;
  fallVelocity = 0;
  groundTicksSinceLanding = 0; // ground-friction ticks elapsed since landing
  // Gravity settling you onto the ground you spawned on isn't a jump landing
  // — this only flips true the moment checkJump actually launches a real
  // jump, so the perfect-bhop carry can never fire on a jump with no
  // previous jump to chain from (see Jump.ts).
  hasJumpedBefore = false;
  /** Horizontal velocity snapshotted the instant of the last landing; see PerfBonus. */
  landingVelocity = vec3();
  stuckTicks = 0;
  blockedTicks = 0;
  contactsThisTick = new ContactLog();

  // Scratch vectors — reused across ticks to avoid allocation.
  readonly wishDir = vec3();
  readonly moveEnd = vec3();
  readonly tmpA = vec3();
  readonly tmpB = vec3();
  readonly traceResult: TraceResult = createTraceResult();

  private readonly spawn: Vec3;

  constructor(world: World, settings: Settings, spawn: Vec3, opts: PlayerOptions = {}) {
    this.world = world;
    this.settings = settings;
    this.log = opts.log ?? (() => {});
    this.spawn = clone(spawn);
    this.origin = clone(spawn);
    this.prevPos = clone(spawn);
    this.currPos = clone(spawn);
  }

  get mins(): Vec3 {
    return this.ducked ? DUCK_MINS : STAND_MINS;
  }

  get maxs(): Vec3 {
    return this.ducked ? DUCK_MAXS : STAND_MAXS;
  }

  get eyeHeight(): number {
    // SetDuckedEyeOffset eases the view height with SimpleSpline.
    const t = this.duckFrac;
    return EYE_STAND + (EYE_DUCK - EYE_STAND) * (3 * t * t - 2 * t * t * t);
  }

  get horizontalSpeed(): number {
    return length2D(this.velocity);
  }

  respawn(): void {
    copy(this.origin, this.spawn);
    set(this.velocity, 0, 0, 0);
    copy(this.prevPos, this.spawn);
    copy(this.currPos, this.spawn);
    this.onGround = false;
    this.surfaceFriction = 1;
    this.onLadder = null;
    this.ladderJumpAllowedAt = 0;
    this.ducked = false;
    this.ducking = false;
    this.duckFlag = false;
    this.duckHeld = false;
    this.duckFrac = 0;
    this.duckSpeed = DUCK_SPEED_IDEAL;
    this.rawDuckPrev = false;
    this.lastDuckTime = Number.NEGATIVE_INFINITY;
    this.stamina = 0;
    this.groundTicksSinceLanding = 0;
    this.hasJumpedBefore = false;
    this.surfedSinceGrounded = false;
    set(this.landingVelocity, 0, 0, 0);
    this.lastHopQuality = null;
  }

  // -- Simulation -----------------------------------------------------------

  tick(dt: number): void {
    copy(this.prevPos, this.currPos);
    this.prevEye = this.currEye;

    if (this.input.reset) {
      this.input.reset = false;
      this.respawn();
    }

    // PlayerMove: shot upward fast enough (jump pad, boost) and you are not on
    // the ground, whatever the last categorize said. Must precede the duck
    // update and the fall-speed sample so they see an airborne player.
    if (this.onGround && this.velocity.y > START_OF_TICK_LIFTOFF_VELOCITY) this.onGround = false;

    if (this.ladderCooldown > 0) this.ladderCooldown -= dt;
    this.time += dt;
    updateDuck(this, dt);
    if (this.settings.stamina.enabled) {
      this.stamina = recoverStamina(this.stamina, this.settings.stamina.recoveryRate, dt);
    }

    if (!checkStuck(this)) {
      const ladder = checkLadder(this);
      // A jump-off hands the rest of the tick to the walk/air move below,
      // like Source switching movetype to WALK inside LadderMove.
      const stillOnLadder = ladder !== null && ladderMove(this, dt, ladder);
      if (!stillOnLadder) {
        this.onLadder = null;
        // FullWalkMove order: fall speed is sampled before any gravity, then
        // half gravity, jump, ground friction/walk or air move, categorize,
        // the other half gravity, and finally ground zeroes vertical speed.
        if (!this.onGround) this.fallVelocity = -this.velocity.y;
        startGravity(this, dt);
        checkJump(this, dt);
        if (this.onGround) {
          this.velocity.y = 0;
          this.fallVelocity = 0;
        }
        checkVelocity(this.velocity);
        if (this.onGround) {
          walkMove(this, dt);
          this.groundTicksSinceLanding++;
        } else {
          airMove(this, dt);
        }
        categorizePosition(this);
        checkVelocity(this.velocity);
        finishGravity(this, dt);
        if (this.onGround) this.velocity.y = 0;
      }
    }

    detectBlockedMove(this);

    // Landing view punch (render-only, optional).
    this.landPunch *= Math.max(0, 1 - 10 * dt);
    this.oldJump = this.input.jump;
    this.contactsThisTick.clear();

    copy(this.currPos, this.origin);
    this.currEye = this.eyeHeight;
  }
}
