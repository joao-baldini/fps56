import * as C from './constants.ts';
import { Btn } from './constants.ts';
import { type Vec3, v3, clamp, DEG, dirFrom, dot, len2d, lerp, mad, rng, cross, normalize } from './math.ts';
import { NADES, NADE_MAX, WEAPONS, type NadeId, type WeaponDef } from './weapons.ts';
import type { World } from './world.ts';

export interface Gun { id: string; mag: number; res: number }

/** Estado completo e serializável de um jogador; cliente prevê e servidor confirma o mesmo objeto. */
export interface PlayerState {
  id: number;
  name: string;
  team: number;
  bot: boolean;
  alive: boolean;
  hp: number;
  armor: number;
  helmet: boolean;
  kit: boolean;
  bomb: boolean;
  money: number;
  kills: number;
  deaths: number;
  damage: number;
  hsKills: number;
  level: number;
  /** Relógio próprio: avança só com os comandos do jogador. */
  t: number;
  pos: Vec3;
  vel: Vec3;
  yaw: number;
  pitch: number;
  crouch: number;
  onGround: boolean;
  prevB: number;
  slow: number;
  land: number;
  guns: [Gun | null, Gun | null];
  nades: Record<NadeId, number>;
  slot: number;
  lastSlot: number;
  nade: NadeId | '';
  drawEnd: number;
  nextFire: number;
  reloadEnd: number;
  zoom: number;
  zoomT: number;
  rezoom: number;
  recoil: number;
  lastShot: number;
  fireInac: number;
  px: number;
  py: number;
  shots: number;
  pin: number;
  throwAt: number;
  using: boolean;
}

export interface Cmd {
  seq: number;
  b: number;
  yaw: number;
  pitch: number;
  /** Pedido de troca: '' | '1' | '2' | '3' | '4' | 'last' | id de granada. */
  sel: string;
  /** Tick que o cliente estava vendo dos outros (compensação de latência). */
  rt: number;
}

export interface Shot { weapon: WeaponDef; origin: Vec3; dirs: Vec3[]; seed: number }

export interface StepCtx {
  frozen?: boolean;
  /** Plantando ou desarmando. */
  locked?: boolean;
  infiniteReserve?: boolean;
  onShot?: (p: PlayerState, s: Shot) => void;
  onKnife?: (p: PlayerState, heavy: boolean) => void;
  onThrow?: (p: PlayerState, kind: NadeId, strong: boolean) => void;
  onReload?: (p: PlayerState) => void;
  onLand?: (p: PlayerState, speed: number) => void;
  onJump?: (p: PlayerState) => void;
  onDry?: (p: PlayerState) => void;
}

export function newPlayer(id: number, name: string, team: number, bot = false): PlayerState {
  return {
    id, name, team, bot, alive: false, hp: 100, armor: 0, helmet: false, kit: false, bomb: false, money: 800,
    kills: 0, deaths: 0, damage: 0, hsKills: 0, level: 0, t: 1, pos: v3(), vel: v3(), yaw: 0, pitch: 0, crouch: 0, onGround: true,
    prevB: 0, slow: 0, land: 0, guns: [null, null], nades: { he: 0, flash: 0, smoke: 0, fire: 0 }, slot: 3, lastSlot: 2, nade: '',
    drawEnd: 0, nextFire: 0, reloadEnd: 0, zoom: 0, zoomT: 0, rezoom: 0, recoil: 0, lastShot: 0, fireInac: 0, px: 0, py: 0, shots: 0,
    pin: 0, throwAt: 0, using: false,
  };
}

export const makeGun = (id: string): Gun => ({ id, mag: WEAPONS[id].mag, res: WEAPONS[id].reserve });
export const activeGun = (p: PlayerState): Gun | null => (p.slot === 1 ? p.guns[0] : p.slot === 2 ? p.guns[1] : null);
export function activeId(p: PlayerState): string {
  if (p.slot === 4 && p.nade) return p.nade;
  return activeGun(p)?.id ?? 'knife';
}
export const activeWeapon = (p: PlayerState): WeaponDef => WEAPONS[activeId(p)];
export const hullHeight = (p: { crouch: number }): number => lerp(C.STAND_H, C.CROUCH_H, p.crouch);
export const eyeHeight = (p: { crouch: number }): number => lerp(C.EYE_STAND, C.EYE_CROUCH, p.crouch);
export const eyePos = (p: { pos: Vec3; crouch: number }): Vec3 => v3(p.pos.x, p.pos.y + eyeHeight(p), p.pos.z);

export function maxSpeed(p: PlayerState): number {
  const w = activeWeapon(p);
  return p.zoom > 0 && w.zoomSpeed ? w.zoomSpeed : w.speed;
}

export function selectSlot(p: PlayerState, slot: number, nade?: NadeId): boolean {
  if (slot === 1 && !p.guns[0]) return false;
  if (slot === 2 && !p.guns[1]) return false;
  if (slot === 4) {
    const k = nade ?? NADES.find((n) => p.nades[n] > 0 && n !== p.nade) ?? NADES.find((n) => p.nades[n] > 0);
    if (!k || p.nades[k] <= 0) return false;
    if (p.slot === 4 && p.nade === k) return false;
    p.nade = k;
  } else if (p.slot === slot) return false;
  if (p.slot !== 4) p.lastSlot = p.slot;
  p.slot = slot;
  equip(p);
  return true;
}

export function equip(p: PlayerState): void {
  p.drawEnd = p.t + activeWeapon(p).draw;
  p.nextFire = p.drawEnd;
  p.reloadEnd = 0; p.zoom = 0; p.rezoom = 0; p.recoil = 0; p.pin = 0; p.throwAt = 0;
}

export function bestSlot(p: PlayerState): number { return p.guns[0] ? 1 : p.guns[1] ? 2 : 3; }

/** Raio de imprecisão atual em radianos (sem o espalhamento fixo da arma). */
export function inaccuracy(p: PlayerState): number {
  const w = activeWeapon(p);
  let v = lerp(w.stand, w.crouch, p.onGround ? p.crouch : 0);
  if (w.scope === 'ads' && p.zoom > 0) v *= 0.7;
  if (w.noscope) {
    const k = p.zoom > 0 ? clamp((p.t - p.zoomT) / 0.12, 0, 1) : 0;
    v += w.noscope * (1 - k);
  }
  const m = clamp((len2d(p.vel) / maxSpeed(p) - 0.34) / 0.61, 0, 1);
  if (m > 0) v += w.move * Math.pow(m, 0.25) * (p.onGround ? 1 : 0.4);
  if (!p.onGround) v += w.jump * (0.35 + 0.65 * Math.min(1, Math.abs(p.vel.y) / C.JUMP_V));
  v += p.fireInac + p.land * w.jump * 0.25;
  return v / 1000;
}

function buildShot(p: PlayerState, w: WeaponDef, seed: number): Shot {
  const r = rng(seed);
  const inac = inaccuracy(p), spread = w.spread / 1000;
  const f = dirFrom(p.yaw - p.px * DEG, clamp(p.pitch + p.py * DEG, -1.55, 1.55));
  const right = v3(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
  const up = normalize(cross(right, f));
  const a1 = r() * Math.PI * 2, r1 = r() * inac;
  const dirs: Vec3[] = [];
  for (let i = 0; i < (w.pellets ?? 1); i++) {
    const a2 = r() * Math.PI * 2, r2 = (w.pellets ? Math.sqrt(r()) : r()) * spread;
    const sx = Math.cos(a1) * r1 + Math.cos(a2) * r2, sy = Math.sin(a1) * r1 + Math.sin(a2) * r2;
    dirs.push(normalize(mad(mad(f, right, sx), up, sy)));
  }
  return { weapon: w, origin: eyePos(p), dirs, seed };
}

export function patternAt(w: WeaponDef, i: number): [number, number] {
  const n = w.pattern.length;
  if (i < n) return w.pattern[i];
  // depois do fim da tabela, repete a segunda metade
  const h = Math.floor(n / 2);
  return w.pattern[h + ((i - h) % (n - h))];
}

function stepWeapon(p: PlayerState, cmd: Cmd, dt: number, ctx: StepCtx): void {
  const pressed = cmd.b & ~p.prevB;

  if (cmd.sel) {
    if (cmd.sel === 'last') selectSlot(p, p.lastSlot);
    else if (cmd.sel >= '1' && cmd.sel <= '4') selectSlot(p, +cmd.sel);
    else if (cmd.sel in NADE_MAX) selectSlot(p, 4, cmd.sel as NadeId);
  }

  const w = activeWeapon(p), gun = activeGun(p);

  // recuperação de precisão e recuo
  const rec = lerp(w.recover, w.recoverCrouch, p.crouch);
  p.fireInac *= Math.exp((-dt * Math.LN10) / rec);
  p.land = Math.max(0, p.land - dt * 3);
  const idle = p.t - p.lastShot;
  const cyc = w.cycle * (p.zoom && w.zoomCycleMul ? w.zoomCycleMul : 1);
  if (idle > cyc * 1.2 + 0.005) {
    const k = Math.exp(-dt * 8.5);
    p.px *= k; p.py *= k;
    p.recoil = Math.max(0, p.recoil * Math.exp(-dt * 5) - dt * 5);
    if (Math.abs(p.px) + Math.abs(p.py) < 0.02) { p.px = 0; p.py = 0; }
  }

  if (p.reloadEnd && p.t >= p.reloadEnd && gun) {
    if (w.shellReload) {
      gun.mag++; if (!ctx.infiniteReserve) gun.res--;
      if (gun.mag < w.mag && gun.res > 0) { p.reloadEnd += w.reload; ctx.onReload?.(p); } else { p.reloadEnd = 0; p.nextFire = Math.max(p.nextFire, p.t + 0.35); }
    } else {
      const n = Math.min(w.mag - gun.mag, gun.res);
      gun.mag += n; if (!ctx.infiniteReserve) gun.res -= n;
      p.reloadEnd = 0;
    }
  }
  if (p.rezoom && p.t >= p.nextFire - 0.02) {
    if (gun && gun.mag > 0) { p.zoom = p.rezoom; p.zoomT = p.t; }
    p.rezoom = 0;
  }
  if (ctx.frozen || ctx.locked) { p.pin = 0; }

  const canAct = p.t >= p.drawEnd && !ctx.locked;

  // ------------------------------------------------------------- granadas
  if (w.cls === 'nade') {
    if (ctx.frozen) return;
    const kind = p.nade as NadeId;
    if (p.throwAt) {
      if (p.t >= p.throwAt) {
        ctx.onThrow?.(p, kind, p.pin !== 2);
        p.nades[kind]--; p.throwAt = 0; p.pin = 0;
        const next = p.lastSlot >= 1 && p.lastSlot <= 3 && (p.lastSlot === 3 || p.guns[p.lastSlot - 1]) ? p.lastSlot : bestSlot(p);
        p.slot = next; p.nade = ''; equip(p);
      }
      return;
    }
    if (canAct && !p.pin && cmd.b & (Btn.FIRE | Btn.ALT)) p.pin = cmd.b & Btn.FIRE ? 1 : 2;
    else if (p.pin && !(cmd.b & (Btn.FIRE | Btn.ALT))) p.throwAt = p.t + 0.12;
    return;
  }

  // ------------------------------------------------------------------ faca
  if (w.cls === 'knife') {
    if (ctx.frozen || !canAct || p.t < p.nextFire) return;
    if (cmd.b & (Btn.FIRE | Btn.ALT)) {
      const heavy = !(cmd.b & Btn.FIRE);
      p.nextFire = p.t + (heavy ? 1 : 0.5); p.lastShot = p.t; p.shots++;
      ctx.onKnife?.(p, heavy);
    }
    return;
  }

  // --------------------------------------------------------- armas de fogo
  if (!gun) return;
  if (pressed & Btn.ALT && w.zoom && canAct && !p.reloadEnd && (w.scope === 'ads' || p.t >= p.nextFire)) {
    p.zoom = (p.zoom + 1) % (w.zoom.length + 1); p.zoomT = p.t; p.rezoom = 0;
  }
  const wantReload = pressed & Btn.RELOAD || (gun.mag === 0 && p.t >= p.lastShot + cyc + 0.12);
  if (wantReload && canAct && !p.reloadEnd && gun.mag < w.mag && gun.res > 0 && p.t >= p.nextFire - 0.001) {
    p.reloadEnd = p.t + w.reload + (w.shellReload ? 0.25 : 0);
    p.zoom = 0; p.rezoom = 0; p.recoil = 0;
    ctx.onReload?.(p);
    return;
  }
  if (ctx.frozen || !canAct || !(cmd.b & Btn.FIRE)) return;
  if (!w.auto && !(pressed & Btn.FIRE)) return;
  if (p.reloadEnd) {
    if (w.shellReload && gun.mag > 0) { p.reloadEnd = 0; p.nextFire = Math.max(p.nextFire, p.t); } else return;
  }
  // tolera um tick de atraso para a cadência não perder tempo com o arredondamento
  if (p.t + dt * 0.5 < p.nextFire) return;
  if (gun.mag <= 0) { if (pressed & Btn.FIRE) { ctx.onDry?.(p); p.nextFire = p.t + 0.2; } return; }

  const shot = buildShot(p, w, (cmd.seq * 7919 + p.id * 104729) >>> 0);
  gun.mag--;
  p.shots++;
  p.nextFire = Math.max(p.nextFire, p.t - dt) + cyc;
  const i = Math.floor(p.recoil), a = patternAt(w, i), b = patternAt(w, i + 1);
  const mul = (p.zoom && w.zoomRecoilMul ? w.zoomRecoilMul : 1) * lerp(1, 0.88, p.crouch);
  p.px += (b[0] - a[0]) * mul; p.py += (b[1] - a[1]) * mul;
  p.recoil = i + 1;
  p.fireInac += w.fire;
  p.lastShot = p.t;
  if (w.bolt && p.zoom) { p.rezoom = p.zoom; p.zoom = 0; }
  ctx.onShot?.(p, shot);
}

// ------------------------------------------------------------------ movimento

function accelerate(p: PlayerState, wx: number, wz: number, wish: number, accel: number, cap: number, dt: number): void {
  const w = Math.min(wish, cap);
  const cur = p.vel.x * wx + p.vel.z * wz, addS = w - cur;
  if (addS <= 0) return;
  const s = Math.min(accel * wish * dt, addS);
  p.vel.x += wx * s; p.vel.z += wz * s;
}

function slide(world: World, pos: Vec3, vel: Vec3, h: number, dt: number): boolean {
  let left = dt, blocked = false;
  const planes: Vec3[] = [];
  const orig = v3(vel.x, vel.y, vel.z);
  for (let i = 0; i < 4 && left > 1e-6; i++) {
    const a = v3(pos.x, pos.y + h / 2, pos.z);
    const tr = world.sweep(a, mad(a, vel, left), C.HULL, h / 2, C.HULL);
    if (tr.startSolid && tr.fraction === 0) { vel.x = vel.y = vel.z = 0; return true; }
    pos.x = tr.pos.x; pos.y = tr.pos.y - h / 2; pos.z = tr.pos.z;
    if (tr.fraction >= 1) break;
    blocked = true;
    left -= left * tr.fraction;
    planes.push(tr.normal);
    let ok = false;
    for (let j = 0; j < planes.length && !ok; j++) {
      const n = planes[j], bk = dot(orig, n);
      const c = mad(orig, n, -bk);
      const into = dot(c, n); if (into < 0) { c.x -= n.x * into; c.y -= n.y * into; c.z -= n.z * into; }
      ok = planes.every((m, k) => k === j || dot(c, m) >= -1e-6);
      if (ok) { vel.x = c.x; vel.y = c.y; vel.z = c.z; }
    }
    if (!ok) {
      if (planes.length !== 2) { vel.x = vel.y = vel.z = 0; break; }
      const d = normalize(cross(planes[0], planes[1])), s = dot(d, vel);
      vel.x = d.x * s; vel.y = d.y * s; vel.z = d.z * s;
    }
    if (dot(vel, orig) <= 0) { vel.x = vel.y = vel.z = 0; break; }
  }
  return blocked;
}

function stepSlide(world: World, p: PlayerState, h: number, dt: number): void {
  const p0 = { ...p.pos }, v0 = { ...p.vel };
  const a = { ...p.pos }, va = { ...p.vel };
  if (!slide(world, a, va, h, dt)) { p.pos = a; p.vel = va; return; }
  // tenta subir o degrau
  const b = { ...p0 }, vb = { ...v0 };
  let c = v3(b.x, b.y + h / 2, b.z);
  const up = world.sweep(c, v3(c.x, c.y + C.STEP_H, c.z), C.HULL, h / 2, C.HULL);
  b.y = up.pos.y - h / 2;
  slide(world, b, vb, h, dt);
  c = v3(b.x, b.y + h / 2, b.z);
  const dn = world.sweep(c, v3(c.x, c.y - C.STEP_H, c.z), C.HULL, h / 2, C.HULL);
  if (!dn.startSolid) b.y = dn.pos.y - h / 2;
  const da = (a.x - p0.x) ** 2 + (a.z - p0.z) ** 2, db = (b.x - p0.x) ** 2 + (b.z - p0.z) ** 2;
  if ((dn.fraction < 1 && dn.normal.y < 0.7) || da >= db) { p.pos = a; p.vel = va; } else { p.pos = b; vb.y = va.y; p.vel = vb; }
}

function stepMove(p: PlayerState, cmd: Cmd, world: World, dt: number, ctx: StepCtx): void {
  const pressed = cmd.b & ~p.prevB;
  const still = ctx.frozen || ctx.locked;

  // agachar
  const h0 = hullHeight(p);
  const want = cmd.b & Btn.CROUCH && !ctx.frozen ? 1 : 0;
  if (p.crouch !== want) {
    const next = want ? Math.min(1, p.crouch + dt / 0.16) : Math.max(0, p.crouch - dt / 0.18);
    const h1 = lerp(C.STAND_H, C.CROUCH_H, next), d = h1 - h0;
    if (d <= 0) { p.crouch = next; if (!p.onGround) p.pos.y -= d; } else {
      const c = v3(p.pos.x, p.pos.y + h0 / 2, p.pos.z);
      if (!p.onGround) {
        const t = world.sweep(c, v3(c.x, c.y - d, c.z), C.HULL, h0 / 2, C.HULL);
        const down = d * t.fraction, t2 = world.sweep(c, v3(c.x, c.y + d - down, c.z), C.HULL, h0 / 2, C.HULL);
        if (t2.fraction >= 1) { p.pos.y -= down; p.crouch = next; }
      } else if (world.sweep(c, v3(c.x, c.y + d + 0.002, c.z), C.HULL, h0 / 2, C.HULL).fraction >= 1) p.crouch = next;
    }
  }
  const h = hullHeight(p);

  let max = maxSpeed(p);
  if (cmd.b & Btn.WALK) max *= C.WALK_MUL;
  if (p.onGround) max *= lerp(1, C.CROUCH_MUL, p.crouch);
  max *= 1 - p.slow;
  p.slow = Math.max(0, p.slow - dt * (p.slow > 0.35 ? 0.9 : 1.3));

  let fx = 0, fz = 0;
  if (!still) {
    const f = (cmd.b & Btn.FWD ? 1 : 0) - (cmd.b & Btn.BACK ? 1 : 0), s = (cmd.b & Btn.RIGHT ? 1 : 0) - (cmd.b & Btn.LEFT ? 1 : 0);
    const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
    fx = -sy * f + cy * s; fz = -cy * f - sy * s;
    const l = Math.hypot(fx, fz); if (l > 0) { fx /= l; fz /= l; }
  }
  const wish = fx || fz ? max : 0;

  if (pressed & Btn.JUMP && p.onGround && !still) {
    p.vel.y = C.JUMP_V; p.onGround = false;
    const sp = len2d(p.vel), lim = maxSpeed(p) * 1.1;
    if (sp > lim) { p.vel.x *= lim / sp; p.vel.z *= lim / sp; }
    ctx.onJump?.(p);
  }

  if (p.onGround) {
    const sp = len2d(p.vel);
    if (sp > 0) {
      const k = Math.max(0, sp - Math.max(sp, C.STOP_SPEED) * C.FRICTION * dt) / sp;
      p.vel.x *= k; p.vel.z *= k;
    }
    if (wish) accelerate(p, fx, fz, wish, C.ACCEL, wish, dt);
    p.vel.y = 0;
    if (len2d(p.vel) > 0.001) {
      stepSlide(world, p, h, dt);
      // gruda no chão ao descer degraus e rampas
      const c = v3(p.pos.x, p.pos.y + h / 2, p.pos.z);
      const g = world.sweep(c, v3(c.x, c.y - C.STEP_H, c.z), C.HULL, h / 2, C.HULL);
      if (!g.startSolid && g.fraction < 1 && g.normal.y >= 0.7) p.pos.y = g.pos.y - h / 2;
    }
    p.vel.y = 0;
  } else {
    p.vel.y -= C.GRAVITY * dt * 0.5;
    if (wish) accelerate(p, fx, fz, wish, C.AIR_ACCEL, C.AIR_WISH, dt);
    stepSlide(world, p, h, dt);
    p.vel.y -= C.GRAVITY * dt * 0.5;
  }

  // chão
  const c = v3(p.pos.x, p.pos.y + h / 2, p.pos.z), was = p.onGround, vy = p.vel.y;
  if (p.vel.y > 3.5) p.onGround = false;
  else {
    const g = world.sweep(c, v3(c.x, c.y - 0.05, c.z), C.HULL, h / 2, C.HULL);
    p.onGround = g.fraction < 1 && g.normal.y >= 0.7;
    if (p.onGround && !g.startSolid) p.pos.y = g.pos.y - h / 2;
  }
  if (p.onGround && !was) {
    p.vel.y = 0;
    if (vy < -3) { p.land = Math.min(1, -vy / 8); p.slow = Math.max(p.slow, 0.22); ctx.onLand?.(p, -vy); }
  }
}

/** Avança um jogador em um comando. Função pura sobre `p`: roda igual no cliente e no servidor. */
export function stepPlayer(p: PlayerState, cmd: Cmd, world: World, dt: number, ctx: StepCtx): void {
  p.t += dt;
  p.yaw = cmd.yaw;
  p.pitch = clamp(cmd.pitch, -1.55, 1.55);
  if (!p.alive) { p.prevB = cmd.b; return; }
  stepMove(p, cmd, world, dt, ctx);
  stepWeapon(p, cmd, dt, ctx);
  p.using = !!(cmd.b & Btn.USE);
  p.prevB = cmd.b;
}
