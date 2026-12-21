import { type Vec3, v3, lerp, mad, dot, sub } from './math.ts';
import { MATS, type MatId } from './materials.ts';
import { rangedDamage, type WeaponDef } from './weapons.ts';
import type { World } from './world.ts';

export type Part = 'head' | 'chest' | 'stomach' | 'arm' | 'leg';

/** Pose mínima para reconstruir as hitboxes (também usada pelo histórico do servidor). */
export interface Pose { pos: Vec3; yaw: number; crouch: number }

export interface Capsule { part: Part; a: Vec3; b: Vec3; r: number }

/** Alturas das articulações; o modelo 3D usa estes mesmos números para casar com as hitboxes. */
export function joints(crouch: number) {
  return {
    head: lerp(1.67, 1.22, crouch), headF: lerp(0.05, 0.12, crouch),
    neck: lerp(1.52, 1.07, crouch),
    chest: lerp(1.35, 0.92, crouch), chestF: lerp(0, 0.05, crouch),
    belly: lerp(1.13, 0.73, crouch),
    pelvis: lerp(0.95, 0.54, crouch), pelvisF: lerp(0, -0.12, crouch),
    kneeF: lerp(0.05, 0.27, crouch), kneeY: lerp(0.5, 0.42, crouch),
  };
}

export function hitboxes(p: Pose): Capsule[] {
  const j = joints(p.crouch), s = Math.sin(p.yaw), c = Math.cos(p.yaw);
  const at = (r: number, y: number, f: number): Vec3 => v3(p.pos.x + c * r - s * f, p.pos.y + y, p.pos.z - s * r - c * f);
  const out: Capsule[] = [
    { part: 'head', a: at(0, j.head - 0.045, j.headF), b: at(0, j.head + 0.045, j.headF), r: 0.125 },
    { part: 'chest', a: at(-0.12, j.chest, j.chestF), b: at(0.12, j.chest, j.chestF), r: 0.175 },
    { part: 'stomach', a: at(-0.08, j.belly, j.chestF / 2), b: at(0.08, j.belly, j.chestF / 2), r: 0.16 },
    { part: 'stomach', a: at(-0.08, j.pelvis, j.pelvisF), b: at(0.08, j.pelvis, j.pelvisF), r: 0.16 },
  ];
  for (const k of [-1, 1]) {
    out.push(
      { part: 'leg', a: at(0.11 * k, j.pelvis - 0.05, j.pelvisF), b: at(0.13 * k, j.kneeY, j.kneeF), r: 0.09 },
      { part: 'leg', a: at(0.13 * k, j.kneeY, j.kneeF), b: at(0.14 * k, 0.08, lerp(0, -0.05, p.crouch)), r: 0.075 },
      { part: 'arm', a: at(0.23 * k, j.chest + 0.08, j.chestF), b: at(0.2 * k, j.chest - 0.12, j.chestF + 0.2), r: 0.065 },
      { part: 'arm', a: at(0.2 * k, j.chest - 0.12, j.chestF + 0.2), b: at(0.06 * k, j.chest, j.chestF + 0.42), r: 0.05 },
    );
  }
  return out;
}

/** Distância até a cápsula ao longo do raio (dir unitária), ou -1. */
export function rayCapsule(o: Vec3, d: Vec3, a: Vec3, b: Vec3, r: number): number {
  const ba = sub(b, a), oa = sub(o, a);
  const baba = dot(ba, ba), bard = dot(ba, d), baoa = dot(ba, oa), rdoa = dot(d, oa), oaoa = dot(oa, oa);
  const A = baba - bard * bard, B = baba * rdoa - baoa * bard, C = baba * oaoa - baoa * baoa - r * r * baba;
  if (A > 1e-9) {
    const h = B * B - A * C;
    if (h >= 0) {
      const t = (-B - Math.sqrt(h)) / A, y = baoa + t * bard;
      if (y > 0 && y < baba && t > 0) return t;
    } else return -1;
  }
  let best = -1;
  for (const e of [a, b]) {
    const oc = sub(o, e), bb = dot(d, oc), h = bb * bb - (dot(oc, oc) - r * r);
    if (h > 0) { const t = -bb - Math.sqrt(h); if (t > 0 && (best < 0 || t < best)) best = t; }
  }
  return best;
}

export interface Impact { pos: Vec3; normal: Vec3; mat: MatId; exit: boolean }
export interface BulletHit { id: number; part: Part; pos: Vec3; dist: number; mul: number; wall: boolean }
export interface BulletResult { end: Vec3; impacts: Impact[]; hit: BulletHit | null }

const RANGE = 150;

/** Trajetória instantânea com penetração de materiais finos. */
export function traceBullet(world: World, o: Vec3, d: Vec3, w: WeaponDef, targets: { id: number; pose: Pose }[]): BulletResult {
  let tT = Infinity, who = -1, part: Part = 'chest';
  for (const tg of targets) {
    for (const c of hitboxes(tg.pose)) {
      const t = rayCapsule(o, d, c.a, c.b, c.r);
      // a cabeça vence empates curtos: o braço na frente do rosto não rouba o tiro
      const bias = c.part === 'arm' ? 0.3 : 0;
      if (t > 0 && t + bias < tT) { tT = t + bias; who = tg.id; part = c.part; }
    }
  }
  const hits = world.ray(o, d, RANGE), impacts: Impact[] = [];
  let mul = 1, pens = 4, i = 0;
  while (i < hits.length) {
    const h = hits[i];
    if (tT < h.enter) break;
    impacts.push({ pos: mad(o, d, h.enter), normal: h.normal, mat: h.brush.mat, exit: false });
    let exit = h.exit, normal = h.exitNormal, factor = MATS[h.brush.mat].pen, j = i + 1;
    while (j < hits.length && hits[j].enter <= exit + 0.01) {
      factor = Math.min(factor, MATS[hits[j].brush.mat].pen);
      if (hits[j].exit > exit) { exit = hits[j].exit; normal = hits[j].exitNormal; }
      j++;
    }
    const thick = exit - h.enter, max = w.pen * factor;
    if (pens-- <= 0 || thick > max) return { end: mad(o, d, h.enter), impacts, hit: null };
    mul *= 1 - (0.12 + 0.6 * (thick / max));
    impacts.push({ pos: mad(o, d, exit), normal, mat: h.brush.mat, exit: true });
    i = j;
  }
  if (who >= 0) {
    const pos = mad(o, d, tT);
    return { end: pos, impacts, hit: { id: who, part, pos, dist: tT, mul, wall: mul < 1 } };
  }
  return { end: mad(o, d, RANGE), impacts, hit: null };
}

const PART_MUL: Record<Part, number> = { head: 4, chest: 1, stomach: 1.25, arm: 1, leg: 0.75 };

export function bulletDamage(w: WeaponDef, hit: BulletHit): number {
  return rangedDamage(w, hit.dist) * (hit.part === 'head' ? w.head : PART_MUL[hit.part]) * hit.mul;
}

/** Aplica colete e devolve [dano na vida, dano no colete]. */
export function armorSplit(dmg: number, armorPen: number, part: Part | 'blast', armor: number, helmet: boolean): [number, number] {
  const covered = armor > 0 && part !== 'leg' && (part !== 'head' || helmet);
  if (!covered) return [Math.floor(dmg), 0];
  let hp = dmg * armorPen, ar = (dmg - hp) * 0.5;
  if (ar > armor) { ar = armor; hp = dmg - armor * 2; }
  return [Math.floor(hp), Math.ceil(ar)];
}
