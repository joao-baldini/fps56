import { type Vec3, v3 } from './math.ts';
import type { Solid } from './world.ts';

/** Porta de duas folhas num vão paralelo ao eixo x. */
export interface Door {
  x0: number; x1: number; y0: number; y1: number;
  /** Plano da dobradiça e o lado para onde as folhas abrem (+1 = z maior). */
  z: number; to: 1 | -1;
}
export const LEAF = 0.06;
/** Quantos metros à frente dos olhos a mão alcança. */
const REACH = 2.3;

const FACES = [[0, 1, 2, 3], [7, 6, 5, 4], [4, 5, 1, 0], [5, 6, 2, 1], [6, 7, 3, 2], [7, 4, 0, 3]];
type Box = [number, number, number, number, number, number];
/** Folhas fechadas, como uma peça só, e abertas, encostadas nas paredes. */
export const shutBox = (d: Door): Box => [d.x0, d.y0, Math.min(d.z, d.z + d.to * LEAF), d.x1, d.y1, Math.max(d.z, d.z + d.to * LEAF)];
export function openBoxes(d: Door): Box[] { const w = (d.x1 - d.x0) / 2, a = Math.min(d.z, d.z + d.to * w), b = Math.max(d.z, d.z + d.to * w); return [[d.x0 - LEAF, d.y0, a, d.x0, d.y1, b], [d.x1, d.y0, a, d.x1 + LEAF, d.y1, b]]; }

/** Sólido da porta fechada: barra corpo, bala, granada e visão enquanto não abre. */
export function doorSolid(d: Door): Solid {
  const [x0, y0, z0, x1, y1, z1] = shutBox(d);
  return { verts: [v3(x0, y1, z1), v3(x1, y1, z1), v3(x1, y1, z0), v3(x0, y1, z0), v3(x0, y0, z1), v3(x1, y0, z1), v3(x1, y0, z0), v3(x0, y0, z0)], faces: FACES, mat: 'metal', tint: 0xffffff, uv: 'world', clip: true, shot: true, visible: false };
}

function enter(o: Vec3, d: Vec3, b: Box, pad: number): number {
  let t0 = 0, t1 = REACH;
  for (const [p, v, lo, hi] of [[o.x, d.x, b[0], b[3]], [o.y, d.y, b[1], b[4]], [o.z, d.z, b[2], b[5]]]) {
    if (Math.abs(v) < 1e-6) { if (p < lo - pad || p > hi + pad) return Infinity; continue; }
    const a = (lo - pad - p) / v, c = (hi + pad - p) / v; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c));
  }
  return t0 <= t1 ? t0 : Infinity;
}
/** Porta em que se está mirando de perto, ou -1. `open` tem um bit por porta aberta. */
export function doorAt(doors: readonly Door[] | undefined, open: number, eye: Vec3, dir: Vec3): number {
  let best = -1, near = Infinity;
  doors?.forEach((d, i) => { for (const b of open >> i & 1 ? openBoxes(d) : [shutBox(d)]) { const t = enter(eye, dir, b, 0.05); if (t < near) { near = t; best = i; } } });
  return best;
}
/** Porta fechada que corta o caminho logo à frente, ou -1. */
export function doorAhead(doors: readonly Door[] | undefined, open: number, at: Vec3, path: readonly Vec3[], from: number, reach = 1.5): number {
  if (!doors) return -1;
  return doors.findIndex((d, i) => !(open >> i & 1) && Math.abs(at.z - d.z) < reach && at.x > d.x0 - 0.6 && at.x < d.x1 + 0.6 && at.y > d.y0 - 1.2 && at.y < d.y1
    && path.slice(from, from + 3).some((q) => (q.z - d.z) * (at.z - d.z) < 0 && q.y > d.y0 - 1.5 && q.y < d.y1));
}
