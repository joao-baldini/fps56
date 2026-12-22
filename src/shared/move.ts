/** Ponte entre o estado serializável do jogador (metros, radianos) e o motor de movimento do CS (unidades Source, graus). */
import { U, WALK_MUL, CROUCH_MUL, Btn } from './constants.ts';
import { DEG, type Vec3 } from './math.ts';
import type { World } from './world.ts';
import type { BoxClip, TriMesh } from './trimesh.ts';
import { DIST_EPSILON } from './cs-movement/physics/Collision/Collision.config.ts';
import type { MeshClip } from './cs-movement/physics/World/World.ts';
import {
  World as CsWorld, PlayerController, DEFAULT_SETTINGS, brushFromAABB, vec3, DUCK_SPEED_IDEAL, HULL_HALF_WIDTH, HULL_STAND_HEIGHT, HULL_DUCK_HEIGHT,
  type Brush, type LadderVolume,
} from './cs-movement/index.ts';

/** O que o motor precisa lembrar entre um comando e outro. */
export interface MoveState {
  time: number;
  /** Casco agachado em uso. */
  ducked: boolean;
  ducking: boolean;
  duckFlag: boolean;
  /** Velocidade do agachar: cai a cada aperto (fadiga) e volta com o tempo. */
  duckSpeed: number;
  rawDuck: boolean;
  lastDuck: number;
  fullX: number;
  fullZ: number;
  stamina: number;
  friction: number;
  oldJump: boolean;
  fall: number;
  ladder: number;
  ladderCd: number;
  ladderAt: number;
  punch: number;
  stuck: number;
  blocked: number;
}
export const newMove = (): MoveState => ({
  time: 0, ducked: false, ducking: false, duckFlag: false, duckSpeed: DUCK_SPEED_IDEAL, rawDuck: false, lastDuck: -9, fullX: 0, fullZ: 0,
  stamina: 0, friction: 1, oldJump: false, fall: 0, ladder: -1, ladderCd: 0, ladderAt: 0, punch: 0, stuck: 0, blocked: 0,
});

export interface Body { pos: Vec3; crouch: number }
interface Mover { pos: Vec3; vel: Vec3; yaw: number; pitch: number; crouch: number; onGround: boolean; mv: MoveState }

const engines = new WeakMap<World, { cs: CsWorld; pc: PlayerController; doors: Brush[] }>();
const u = (p: Vec3) => vec3(p.x / U, p.y / U, p.z / U);

function engine(world: World): { cs: CsWorld; pc: PlayerController; doors: Brush[] } {
  let e = engines.get(world);
  if (!e) {
    const cs = new CsWorld();
    const brush = (b: World['brushes'][number]): Brush => {
      const planes = [];
      for (let i = 0; i < b.n * 4; i += 4) planes.push({ normal: vec3(b.planes[i], b.planes[i + 1], b.planes[i + 2]), dist: b.planes[i + 3] / U });
      return { planes, min: vec3(b.minX / U, b.minY / U, b.minZ / U), max: vec3(b.maxX / U, b.maxY / U, b.maxZ / U) };
    };
    // portas mudam durante a partida: entram a cada tick, junto dos outros jogadores
    for (const b of world.brushes) if (b.clip && !world.doors.includes(b)) cs.solids.push(brush(b));
    if (world.shell) cs.mesh = meshClip(world.shell.mesh);
    for (const l of world.ladders) cs.ladders.push({ ...brushFromAABB(u(l.min), u(l.max)), facing: vec3(l.facing.x, 0, l.facing.z) } satisfies LadderVolume);
    engines.set(world, (e = { cs, doors: world.doors.map(brush), pc: new PlayerController(cs, structuredClone(DEFAULT_SETTINGS), vec3()) }));
  }
  return e;
}

/** A malha fica em metros; o motor pergunta em unidades Source. */
function meshClip(m: TriMesh): MeshClip {
  const c: BoxClip = { fraction: 1, startSolid: false, allSolid: false, tri: -1, nx: 0, ny: 0, nz: 0 }, h = U / 2;
  return {
    clip(a, b, lo, hi, out) {
      c.fraction = out.fraction; c.startSolid = c.allSolid = false; c.tri = -1;
      m.sweep((a.x * 2 + lo.x + hi.x) * h, (a.y * 2 + lo.y + hi.y) * h, (a.z * 2 + lo.z + hi.z) * h, (b.x - a.x) * U, (b.y - a.y) * U, (b.z - a.z) * U, (hi.x - lo.x) * h, (hi.y - lo.y) * h, (hi.z - lo.z) * h, DIST_EPSILON * U, c);
      if (c.startSolid) { out.startSolid = true; if (c.allSolid) out.allSolid = true; }
      if (c.fraction < out.fraction) { out.fraction = c.fraction; out.normal = vec3(c.nx, c.ny, c.nz); out.endPos.x = a.x + (b.x - a.x) * c.fraction; out.endPos.y = a.y + (b.y - a.y) * c.fraction; out.endPos.z = a.z + (b.z - a.z) * c.fraction; }
    },
    touches: (o, lo, hi) => m.touches((o.x * 2 + lo.x + hi.x) * h, (o.y * 2 + lo.y + hi.y) * h, (o.z * 2 + lo.z + hi.z) * h, (hi.x - lo.x) * h, (hi.y - lo.y) * h, (hi.z - lo.z) * h),
  };
}

function bodyBrush(b: Body): Brush {
  const x = b.pos.x / U, y = b.pos.y / U, z = b.pos.z / U, h = b.crouch >= 1 ? HULL_DUCK_HEIGHT : HULL_STAND_HEIGHT;
  return brushFromAABB(vec3(x - HULL_HALF_WIDTH, y, z - HULL_HALF_WIDTH), vec3(x + HULL_HALF_WIDTH, y + h, z + HULL_HALF_WIDTH));
}

export interface MoveResult { jumped: boolean; landed: number }

/** Um tick de movimento. `run` é a velocidade máxima atual (arma, zoom e tranco), em m/s; `base` a da arma. */
export function stepMove(p: Mover, buttons: number, still: boolean, run: number, world: World, dt: number, others: Body[]): MoveResult {
  const { cs, pc, doors } = engine(world), m = p.mv, s = pc.settings, i = pc.input;
  cs.extra = others.map(bodyBrush); doors.forEach((d, k) => { if (world.doors[k].clip) cs.extra.push(d); });

  s.runSpeed = run / U; s.walkSpeed = s.runSpeed * WALK_MUL; s.crouchSpeed = s.runSpeed * CROUCH_MUL;
  const on = (b: number) => !still && (buttons & b) !== 0;
  i.forward = on(Btn.FWD); i.back = on(Btn.BACK); i.left = on(Btn.LEFT); i.right = on(Btn.RIGHT); i.jump = on(Btn.JUMP);
  i.walk = on(Btn.WALK); i.duck = (buttons & Btn.CROUCH) !== 0;

  pc.origin.x = p.pos.x / U; pc.origin.y = p.pos.y / U; pc.origin.z = p.pos.z / U;
  pc.velocity.x = p.vel.x / U; pc.velocity.y = p.vel.y / U; pc.velocity.z = p.vel.z / U;
  Object.assign(pc.currPos, pc.origin);
  pc.yaw = p.yaw / DEG; pc.pitch = p.pitch / DEG; pc.onGround = p.onGround; pc.duckFrac = p.crouch;
  pc.time = m.time; pc.ducked = m.ducked; pc.ducking = m.ducking; pc.duckFlag = m.duckFlag; pc.duckSpeed = m.duckSpeed; pc.rawDuckPrev = m.rawDuck;
  pc.lastDuckTime = m.lastDuck; pc.fullDuckX = m.fullX; pc.fullDuckZ = m.fullZ; pc.stamina = m.stamina; pc.surfaceFriction = m.friction; pc.oldJump = m.oldJump;
  pc.fallVelocity = m.fall; pc.onLadder = cs.ladders[m.ladder] ?? null; pc.ladderCooldown = m.ladderCd; pc.ladderJumpAllowedAt = m.ladderAt;
  pc.landPunch = m.punch; pc.stuckTicks = m.stuck; pc.blockedTicks = m.blocked; pc.surfing = false; pc.hasJumpedBefore = false;

  const was = p.onGround, fall = -pc.velocity.y;
  pc.tick(dt);

  p.pos.x = pc.origin.x * U; p.pos.y = pc.origin.y * U; p.pos.z = pc.origin.z * U;
  p.vel.x = pc.velocity.x * U; p.vel.y = pc.velocity.y * U; p.vel.z = pc.velocity.z * U;
  p.onGround = pc.onGround; p.crouch = pc.duckFrac;
  m.time = pc.time; m.ducked = pc.ducked; m.ducking = pc.ducking; m.duckFlag = pc.duckFlag; m.duckSpeed = pc.duckSpeed; m.rawDuck = pc.rawDuckPrev;
  m.lastDuck = pc.lastDuckTime; m.fullX = pc.fullDuckX; m.fullZ = pc.fullDuckZ; m.stamina = pc.stamina; m.friction = pc.surfaceFriction; m.oldJump = pc.oldJump;
  m.fall = pc.fallVelocity; m.ladder = pc.onLadder ? cs.ladders.indexOf(pc.onLadder) : -1; m.ladderCd = pc.ladderCooldown; m.ladderAt = pc.ladderJumpAllowedAt;
  m.punch = pc.landPunch; m.stuck = pc.stuckTicks; m.blocked = pc.blockedTicks;
  return { jumped: pc.hasJumpedBefore, landed: !was && p.onGround ? Math.max(0, fall) * U : 0 };
}
