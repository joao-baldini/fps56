/**
 * Física das granadas do CS:GO (CBaseCSGrenade::ThrowGrenade e CBaseCSGrenadeProjectile), em metros.
 * O repositório cs-movement não traz granadas; os números abaixo são os do próprio jogo.
 */
import { DT, GRAVITY, U } from './constants.ts';
import { DEG, clamp, dirFrom, dot, len, lerp, mad, normalize, scale, v3, type Vec3 } from './math.ts';
import type { World } from './world.ts';

const THROW_VEL = 750 * 0.9 * U;
const GRAV = GRAVITY * 0.4;
const ELASTICITY = 0.45, PLAYER_ELASTICITY = 0.3;
/** Meia-largura do casco do projétil. */
export const NADE_R = 2 * U;

export interface NadeBody { pos: Vec3; vel: Vec3; rest: boolean }
export interface Box { min: Vec3; max: Vec3 }

/** Posição e velocidade iniciais. A velocidade de quem arremessa entra multiplicada por 1,25: é o que faz o arremesso no pulo ir longe. */
export function throwNade(world: World, eye: Vec3, yaw: number, pitch: number, vel: Vec3, strength: number): NadeBody {
  // o ângulo sobe até 10 graus quando se olha para o horizonte
  const deg = pitch / DEG, d = dirFrom(yaw, (deg + (10 * (90 - Math.abs(deg))) / 90) * DEG);
  const k = clamp(strength, 0, 1), src = v3(eye.x, eye.y + lerp(-12, 0, k) * U, eye.z);
  const tr = world.sweep(src, mad(src, d, 22 * U), NADE_R, NADE_R, NADE_R, false);
  return { pos: mad(tr.pos, d, -6 * U), vel: mad(scale(d, THROW_VEL * lerp(0.3, 1, k)), vel, 1.25), rest: false };
}

/** Entrada do segmento na caixa (0..1) ou 2 quando não toca. */
function hitBox(a: Vec3, b: Vec3, box: Box): { t: number; n: Vec3 } {
  let t0 = -Infinity, t1 = Infinity, n = v3(0, 1, 0);
  for (const k of ['x', 'y', 'z'] as const) {
    const lo = box.min[k] - NADE_R, hi = box.max[k] + NADE_R, d = b[k] - a[k];
    if (Math.abs(d) < 1e-9) { if (a[k] < lo || a[k] > hi) return { t: 2, n }; continue; }
    const p = (lo - a[k]) / d, q = (hi - a[k]) / d, e = Math.min(p, q);
    if (e > t0) { t0 = e; n = v3(); n[k] = d > 0 ? -1 : 1; }
    t1 = Math.min(t1, Math.max(p, q));
  }
  return t0 <= t1 && t0 >= 0 && t0 <= 1 ? { t: t0, n } : { t: 2, n };
}

export interface NadeStep { bounced: number; floor: Vec3 | null }

/** Avança um tick. `floor` é a normal do chão tocado neste tick (a molotov quebra nele). */
export function stepNade(world: World, n: NadeBody, players: Box[] = [], dt = DT): NadeStep {
  const out: NadeStep = { bounced: 0, floor: null };
  if (n.rest) return out;
  const g = GRAV * dt;
  let move = v3(n.vel.x * dt, (n.vel.y - g / 2) * dt, n.vel.z * dt);
  n.vel.y -= g;
  for (let i = 0; i < 2; i++) {
    const to = mad(n.pos, move, 1), tr = world.sweep(n.pos, to, NADE_R, NADE_R, NADE_R, false);
    let frac = tr.fraction, normal = tr.normal, elastic = ELASTICITY;
    for (const b of players) {
      const h = hitBox(n.pos, to, b);
      if (h.t < frac) { frac = h.t; normal = h.n; elastic = ELASTICITY * PLAYER_ELASTICITY; }
    }
    if (tr.startSolid && tr.fraction === 0) { n.rest = true; n.vel = v3(); return out; }
    n.pos = mad(n.pos, move, frac);
    if (frac >= 1) return out;
    const into = dot(n.vel, normal);
    out.bounced = Math.max(out.bounced, -into);
    n.vel = scale(mad(n.vel, normal, -2 * into), clamp(elastic, 0, 0.9));
    const sp = len(n.vel) / U;
    if (normal.y > 0.7) {
      out.floor = normal;
      // quique rápido de cima para baixo perde força extra
      if (sp * sp > 96000) { const l = dot(normalize(n.vel), normal); if (l > 0.5) n.vel = scale(n.vel, 1.5 - l); }
      if (sp < 20) { n.vel = v3(); n.rest = true; return out; }
    } else if (sp < 20) n.vel = v3();
    move = scale(n.vel, (1 - frac) * dt);
  }
  return out;
}
