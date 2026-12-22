import * as C from './constants.ts';
import { Btn } from './constants.ts';
import { type Vec3, v3, clamp, DEG, dirFrom, len2d, lerp, mad, rng, cross, normalize, smooth } from './math.ts';
import { NADES, NADE_MAX, WEAPONS, noNades, type NadeId, type WeaponDef } from './weapons.ts';
import { newMove, stepMove, type Body, type MoveState } from './move.ts';
import type { World } from './world.ts';

export const C4_SLOT = 6;

/** `alt`: rajada ligada ou silenciador fora. */
export interface Gun { id: string; mag: number; res: number; alt?: boolean }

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
  /** 0 em pé, 1 agachado (m_flDuckAmount). */
  crouch: number;
  onGround: boolean;
  mv: MoveState;
  prevB: number;
  /** Freio ao ser atingido: 1 - m_flVelocityModifier. */
  slow: number;
  walking: boolean;
  zeus: boolean;
  guns: [Gun | null, Gun | null];
  nades: Record<NadeId, number>;
  /** O seletor interno 5 é a Zeus (segundo toque no 3). A tecla 5 seleciona a C4, índice 6. */
  slot: number;
  lastSlot: number;
  nade: NadeId | '';
  drawEnd: number;
  nextFire: number;
  reloadEnd: number;
  zoom: number;
  zoomT: number;
  rezoom: number;
  /** Aparência da faca (`knives.ts`). */
  knife: string;
  recoil: number;
  lastShot: number;
  fireInac: number;
  px: number;
  py: number;
  shots: number;
  /** Tiros que faltam da rajada e hora do próximo. */
  burst: number;
  burstAt: number;
  /** Quando o cão do R8 começou a ser puxado. */
  cock: number;
  pin: number;
  /** Força do arremesso: 1 botão esquerdo, 0,5 os dois, 0 direito. */
  nadeStr: number;
  throwAt: number;
  using: boolean;
  /** Voando no practice. */
  noclip: boolean;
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
  /** Corpos sólidos dos outros jogadores. */
  others?: Body[];
  onShot?: (p: PlayerState, s: Shot) => void;
  onKnife?: (p: PlayerState, heavy: boolean, fresh: boolean) => void;
  onThrow?: (p: PlayerState, kind: NadeId, strength: number) => void;
  onAlt?: (p: PlayerState) => void;
  onReload?: (p: PlayerState) => void;
  onLand?: (p: PlayerState, speed: number) => void;
  onJump?: (p: PlayerState) => void;
  onDry?: (p: PlayerState) => void;
  /** Pente e granadas não acabam. */
  endless?: boolean;
  /** Pode ligar o voo com sel = 'noclip'. */
  noclip?: boolean;
}

export function newPlayer(id: number, name: string, team: number, bot = false): PlayerState {
  return {
    id, name, team, bot, alive: false, hp: 100, armor: 0, helmet: false, kit: false, bomb: false, money: 800,
    kills: 0, deaths: 0, damage: 0, hsKills: 0, level: 0, t: 1, pos: v3(), vel: v3(), yaw: 0, pitch: 0, crouch: 0, onGround: true,
    mv: newMove(), prevB: 0, slow: 0, walking: false, zeus: false, guns: [null, null], nades: noNades(), slot: 3, lastSlot: 2, nade: '',
    drawEnd: 0, nextFire: 0, reloadEnd: 0, zoom: 0, zoomT: 0, rezoom: 0, recoil: 0, lastShot: 0, fireInac: 0, px: 0, py: 0, shots: 0,
    knife: 'padrao', burst: 0, burstAt: 0, cock: 0, pin: 0, nadeStr: 1, throwAt: 0, using: false, noclip: false,
  };
}

export const makeGun = (id: string): Gun => ({ id, mag: WEAPONS[id].mag, res: WEAPONS[id].reserve });
export const activeGun = (p: PlayerState): Gun | null => (p.slot === 1 ? p.guns[0] : p.slot === 2 ? p.guns[1] : null);
export function activeId(p: PlayerState): string {
  if (p.slot === 4 && p.nade) return p.nade;
  if (p.slot === C4_SLOT) return 'c4';
  if (p.slot === 5) return 'zeus';
  return activeGun(p)?.id ?? 'knife';
}
export const activeWeapon = (p: PlayerState): WeaponDef => WEAPONS[activeId(p)];
/** Altura dos olhos, com a mesma curva suave do CS ao agachar. */
export const eyeHeight = (p: { crouch: number }): number => lerp(C.EYE_STAND, C.EYE_CROUCH, smooth(p.crouch));
export const eyePos = (p: { pos: Vec3; crouch: number }): Vec3 => v3(p.pos.x, p.pos.y + eyeHeight(p), p.pos.z);

export function maxSpeed(p: PlayerState): number {
  const w = activeWeapon(p);
  return p.zoom > 0 && w.zoomSpeed ? w.zoomSpeed : w.speed;
}

export function selectSlot(p: PlayerState, slot: number, nade?: NadeId): boolean {
  if (!Number.isInteger(slot) || slot < 1 || slot > C4_SLOT || (slot === C4_SLOT && !p.bomb)) return false;
  if (slot === 1 && !p.guns[0]) return false;
  if (slot === 2 && !p.guns[1]) return false;
  // 3 alterna entre faca e Zeus
  if (slot === 3 && p.slot === 3 && p.zeus) slot = 5; else if (slot === 5 && !p.zeus) return false;
  if (slot === 4) {
    // vindo de outra arma, volta à última escolhida; com uma granada na mão, passa à seguinte da fila
    const l = NADES.filter((n) => p.nades[n] > 0), i = l.indexOf(p.nade as NadeId), k = nade ?? (p.slot === 4 ? l[(i + 1) % l.length] : l[Math.max(0, i)]);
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
  p.reloadEnd = 0; p.zoom = 0; p.rezoom = 0; p.recoil = 0; p.pin = 0; p.throwAt = 0; p.burst = 0; p.cock = 0;
}

export function bestSlot(p: PlayerState): number { return p.guns[0] ? 1 : p.guns[1] ? 2 : 3; }

const remap = (v: number, a: number, b: number): number => clamp((v - a) / (b - a), 0, 1);

/** Raio de imprecisão atual em radianos, sem o espalhamento fixo da arma (CWeaponCSBase::GetInaccuracy). */
export function inaccuracy(p: PlayerState): number {
  const w = activeWeapon(p);
  let v = p.onGround ? lerp(w.stand, w.crouch, p.crouch) : w.stand; if (p.noclip) return (v + p.fireInac) / 1000;
  if (w.scope === 'optic' && p.zoom > 0) v *= 0.7;
  if (activeGun(p)?.alt && w.alt === 'silencer') v *= 1.15;
  if (w.noscope) v += w.noscope * (p.zoom > 0 ? 1 - clamp((p.t - p.zoomT) / 0.12, 0, 1) : 1);
  // correndo: de 34% a 95% da velocidade da arma, com curva dura (na caminhada ela é linear)
  const m = remap(len2d(p.vel), maxSpeed(p) * 0.34, maxSpeed(p) * 0.95);
  if (m > 0) v += w.move * (p.walking ? m : Math.pow(m, 0.25));
  if (!p.onGround) { const s = Math.sqrt(C.JUMP_V); v += w.apex + w.jump * remap(Math.sqrt(Math.abs(p.vel.y)), s * 0.25, s); }
  return (v + p.fireInac) / 1000;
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

/** Ponto do recuo no tiro `i`. `endless`: munição infinita do practice, em que a rajada passa do tamanho do pente. */
export function patternAt(w: WeaponDef, i: number, endless = false): [number, number] {
  const n = w.pattern.length, h = Math.floor(n / 2);
  // depois do fim da tabela, repete a segunda metade
  const at = (k: number) => w.pattern[k < n ? k : h + ((k - h) % (n - h))];
  if (!endless || i < w.mag) return at(i);
  // pente sem fim: vai e volta pelo último terço, um passo por vez, sem saltos
  const end = Math.min(w.mag, n) - 1, back = Math.min(end, Math.max(2, Math.floor(end / 3))), k = (i - w.mag + 1) % Math.max(1, back * 2);
  return at(end - (k <= back ? k : back * 2 - k));
}

function stepWeapon(p: PlayerState, cmd: Cmd, dt: number, ctx: StepCtx): void {
  const pressed = cmd.b & ~p.prevB;

  if (cmd.sel) {
    if (cmd.sel === 'last') selectSlot(p, p.lastSlot);
    else if (cmd.sel >= '1' && cmd.sel <= '5') selectSlot(p, cmd.sel === '5' ? C4_SLOT : +cmd.sel);
    else if (cmd.sel in NADE_MAX) selectSlot(p, 4, cmd.sel as NadeId);
  }

  const w = activeWeapon(p), gun = activeGun(p);

  // recuperação de precisão e recuo
  const rec = lerp(w.recover, w.recoverCrouch, p.crouch);
  p.fireInac *= Math.exp((-dt * Math.LN10) / rec);
  const idle = p.t - p.lastShot;
  const burst = w.alt === 'burst' && !!gun?.alt, cyc = w.cycle;
  if (idle > cyc * 1.2 + 0.005) {
    const k = Math.exp(-dt * 8.5);
    p.px *= k; p.py *= k;
    p.recoil = Math.max(0, p.recoil * Math.exp(-dt * 5) - dt * 5);
    if (Math.abs(p.px) + Math.abs(p.py) < 0.02) { p.px = 0; p.py = 0; }
  }

  if (p.slot === C4_SLOT) return;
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
        ctx.onThrow?.(p, kind, p.nadeStr);
        p.throwAt = 0; p.pin = 0;
        if (ctx.endless) { equip(p); return; }
        p.nades[kind]--;
        const next = p.lastSlot >= 1 && p.lastSlot <= 3 && (p.lastSlot === 3 || p.guns[p.lastSlot - 1]) ? p.lastSlot : bestSlot(p);
        p.slot = next; p.nade = ''; equip(p);
      }
      return;
    }
    const l = !!(cmd.b & Btn.FIRE), r = !!(cmd.b & Btn.ALT), want = l && r ? 0.5 : l ? 1 : 0;
    if (canAct && !p.pin && (l || r)) { p.pin = 1; p.nadeStr = want; }
    else if (p.pin && (l || r)) p.nadeStr += clamp(want - p.nadeStr, -dt * 3, dt * 3);
    else if (p.pin) p.throwAt = p.t + 0.1;
    return;
  }

  // ------------------------------------------------------------------ faca
  if (w.cls === 'knife') {
    if (ctx.frozen || !canAct || p.t < p.nextFire) return;
    if (cmd.b & (Btn.FIRE | Btn.ALT)) {
      const heavy = !(cmd.b & Btn.FIRE);
      const fresh = p.t - p.lastShot > 0.9;
      p.nextFire = p.t + (heavy ? 1 : 0.4); p.lastShot = p.t; p.shots++;
      ctx.onKnife?.(p, heavy, fresh);
    }
    return;
  }

  // ------------------------------------------------------------------ Zeus
  if (w.cls === 'taser') {
    if (ctx.frozen || !canAct || !(pressed & Btn.FIRE)) return;
    const shot = buildShot(p, w, (cmd.seq * 7919 + p.id * 104729) >>> 0);
    p.shots++; p.lastShot = p.t;
    ctx.onShot?.(p, shot);
    if (ctx.endless) { equip(p); return; }
    p.zeus = false;
    p.slot = bestSlot(p); equip(p); p.drawEnd += 0.35; p.nextFire = p.drawEnd;
    return;
  }

  // --------------------------------------------------------- armas de fogo
  if (!gun) return;
  if (pressed & Btn.ALT && canAct && !p.reloadEnd && !p.burst && p.t >= p.nextFire && (w.alt === 'burst' || w.alt === 'silencer')) {
    gun.alt = !gun.alt; ctx.onAlt?.(p);
    p.nextFire = p.t + 0.25;
    if (w.alt === 'silencer') { p.drawEnd = p.nextFire = p.t + (w.cls === 'pistol' ? 2.6 : 2); return; }
  }
  if (pressed & Btn.ALT && w.zoom && canAct && !p.reloadEnd && (w.scope === 'optic' || p.t >= p.nextFire)) {
    p.zoom = (p.zoom + 1) % (w.zoom.length + 1); p.zoomT = p.t; p.rezoom = 0;
  }
  const wantReload = pressed & Btn.RELOAD || (gun.mag === 0 && p.t >= p.lastShot + cyc + 0.12);
  if (wantReload && canAct && !p.reloadEnd && gun.mag < w.mag && gun.res > 0 && p.t >= p.nextFire - 0.001) {
    p.reloadEnd = p.t + w.reload + (w.shellReload ? 0.25 : 0);
    p.zoom = 0; p.rezoom = 0; p.recoil = 0; p.burst = 0; p.cock = 0;
    ctx.onReload?.(p);
    return;
  }
  if (ctx.frozen || !canAct) return;
  const inBurst = p.burst > 0;
  if (inBurst) {
    if (p.t + dt * 0.5 < p.burstAt) return;
    if (gun.mag <= 0) { p.burst = 0; return; }
  } else {
    const fan = w.alt === 'fan' && !!(cmd.b & Btn.ALT) && !(cmd.b & Btn.FIRE);
    if (!(cmd.b & Btn.FIRE) && !fan) { p.cock = 0; return; }
    if ((!w.auto || burst) && !(pressed & Btn.FIRE)) return;
    if (p.reloadEnd) {
      if (w.shellReload && gun.mag > 0) { p.reloadEnd = 0; p.nextFire = Math.max(p.nextFire, p.t); } else return;
    }
    // tolera meio tick de atraso para a cadência não perder tempo com o arredondamento
    if (p.t + dt * 0.5 < p.nextFire) return;
    if (gun.mag <= 0) { if (pressed & (Btn.FIRE | Btn.ALT)) { ctx.onDry?.(p); p.nextFire = p.t + 0.2; } return; }
    if (w.alt === 'fan') {
      if (fan) p.fireInac += 68;
      else {
        if (!p.cock) p.cock = p.t;
        if (p.t - p.cock < 0.2) return;
        p.cock = 0;
      }
    }
    if (burst) p.burst = Math.min(3, gun.mag);
  }

  const shot = buildShot(p, w, (cmd.seq * 7919 + p.id * 104729) >>> 0);
  if (!ctx.endless) gun.mag--;
  p.shots++;
  if (p.burst) {
    p.burst--; p.burstAt = Math.max(p.burstAt, p.t - dt) + (w.cls === 'pistol' ? 0.05 : 0.075);
    if (!inBurst) p.nextFire = p.t + (w.cls === 'pistol' ? 0.5 : 0.55);
  } else p.nextFire = Math.max(p.nextFire, p.t - dt) + (w.alt === 'fan' && cmd.b & Btn.ALT && !(cmd.b & Btn.FIRE) ? 0.4 : cyc);
  const i = Math.floor(p.recoil), a = patternAt(w, i, ctx.endless), b = patternAt(w, i + 1, ctx.endless);
  const mul = w.scope === 'optic' && p.zoom ? 0.8 : 1;
  p.px += (b[0] - a[0]) * mul; p.py += (b[1] - a[1]) * mul;
  p.recoil = i + 1;
  p.fireInac += w.fire;
  p.lastShot = p.t;
  if (w.bolt && p.zoom) { p.rezoom = p.zoom; p.zoom = 0; }
  ctx.onShot?.(p, shot);
}

/** Voo do sv_noclipspeed 5: segue a mira, atravessa tudo, Shift anda na metade da velocidade. */
function fly(p: PlayerState, b: number, dt: number): { jumped: boolean; landed: number } {
  const f = dirFrom(p.yaw, p.pitch), on = (k: number) => (b & k ? 1 : 0), x = on(C.Btn.RIGHT) - on(C.Btn.LEFT), z = on(C.Btn.FWD) - on(C.Btn.BACK), y = on(C.Btn.JUMP) - on(C.Btn.CROUCH);
  const d = v3(f.x * z + Math.cos(p.yaw) * x, f.y * z + y, f.z * z - Math.sin(p.yaw) * x), l = Math.hypot(d.x, d.y, d.z), sp = l ? (C.RUN_SPEED * (b & C.Btn.WALK ? 1 : 2.4)) / l : 0, k = 1 - Math.exp(-dt * 9);
  p.vel = v3(lerp(p.vel.x, d.x * sp, k), lerp(p.vel.y, d.y * sp, k), lerp(p.vel.z, d.z * sp, k));
  p.pos = v3(clamp(p.pos.x + p.vel.x * dt, -90, 90), clamp(p.pos.y + p.vel.y * dt, -4, 45), clamp(p.pos.z + p.vel.z * dt, -90, 90)); p.onGround = false; p.crouch = 0;
  return { jumped: false, landed: 0 };
}

/** Avança um jogador em um comando. Função pura sobre `p`: roda igual no anfitrião e na previsão do convidado. */
export function stepPlayer(p: PlayerState, cmd: Cmd, world: World, dt: number, ctx: StepCtx): void {
  p.t += dt;
  p.yaw = cmd.yaw;
  p.pitch = clamp(cmd.pitch, -1.55, 1.55);
  if (!p.alive) { p.prevB = cmd.b; return; }
  if (cmd.sel === 'noclip' && ctx.noclip) { p.noclip = !p.noclip; p.mv = newMove(); if (!p.noclip) p.vel = v3(); }
  const r = p.noclip ? fly(p, cmd.b, dt) : stepMove(p, cmd.b, !!(ctx.frozen || ctx.locked), maxSpeed(p) * (1 - p.slow), world, dt, ctx.others ?? []);
  p.slow = Math.max(0, p.slow - dt * 0.4);
  p.walking = !!(cmd.b & Btn.WALK) && p.crouch === 0;
  if (r.jumped) ctx.onJump?.(p);
  if (r.landed > 0) {
    p.fireInac += activeWeapon(p).jump * 0.3 * clamp(r.landed / C.JUMP_V, 0, 1.5);
    ctx.onLand?.(p, r.landed);
  }
  stepWeapon(p, cmd, dt, ctx);
  p.using = !!(cmd.b & Btn.USE) || (p.slot === C4_SLOT && !!(cmd.b & Btn.FIRE));
  p.prevB = cmd.b;
}
