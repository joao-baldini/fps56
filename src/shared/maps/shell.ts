import { U } from '../constants.ts';
import type { MatId } from '../materials.ts';
import { attach, hasShell } from '../world.ts';
import { CLIP, SHOT, TriMesh } from '../trimesh.ts';
import type { GameMap } from './builder.ts';
import { fitPack } from './pacote.ts';
import { VISTA, levelStreets } from './mirage.ts';

/** Malha original: vértices em 1/4 de unidade Source; o material (+1) ocupa o byte alto do primeiro índice. */
export interface Raw { p: Int16Array; idx: Uint32Array; ni: number }
export function openRaw(data: ArrayBuffer): Raw {
  const [nv, ni] = new Uint32Array(data, 0, 2);
  return { p: new Int16Array(data, 8, nv), idx: new Uint32Array(data, 8 + 4 * Math.ceil(nv / 2), ni), ni };
}

/** Pedaços de um polígono convexo fora do volume da vista. */
export function outside(poly: number[][], [x0, x1, y0, y1, z]: number[]): number[][][] {
  if (poly.every((q) => q[0] <= x0) || poly.every((q) => q[0] >= x1) || poly.every((q) => q[1] <= y0) || poly.every((q) => q[1] >= y1) || poly.every((q) => q[2] <= z)) return [poly];
  const keep: number[][][] = []; let rest = poly;
  for (const [axis, at, sign] of [[0, x0, 1], [0, x1, -1], [1, y0, 1], [1, y1, -1], [2, z, 1]]) {
    const inside: number[][] = [], out: number[][] = [];
    rest.forEach((a, i) => {
      const b = rest[(i + 1) % rest.length], s = (a[axis] - at) * sign, t = (b[axis] - at) * sign;
      if (s >= 0) inside.push(a); if (s <= 0) out.push(a);
      if (s * t < 0) { const m = a.map((v, k) => v + (b[k] - v) * s / (s - t)); inside.push(m); out.push(m); }
    });
    if (out.length > 2) keep.push(out);
    rest = inside; if (rest.length < 3) break;
  }
  return keep;
}

/** Som, poeira e penetração por material do arquivo. */
const mat = (id: number): MatId => (id === 1 || id === 14 || id === 18 ? 'pintura' : id === 13 || id === 16 ? 'lages' : id === -1 ? 'metal' : 'cal');
/** Pisos, paredes e acabamentos: sempre sólidos para o corpo, por menores que sejam. */
const BUILT = new Set([0, 3, 13, 16, 17, 18, 19]);

/** Liga a malha desenhada à física: barra bala, granada, visão e corpo exatamente onde se vê parede. */
export function fit(map: GameMap, data: ArrayBuffer): void {
  if (hasShell(map.solids)) return; if (map.id !== 'mirage') return fitPack(map, data);
  const { p, idx, ni } = openRaw(data), n = p.length / 3, up = new Int32Array(n * 2), own = new Uint8Array(n), more = new Map<number, number>(); let top = n;
  levelStreets(p);
  for (let i = 0; i < up.length; i++) up[i] = i;
  // vértice usado por dois materiais vira dois: cada material é uma peça à parte
  const slot = (v: number, id: number): number => { if (!own[v]) own[v] = id + 1; if (own[v] === id + 1) return v; const k = v * 32 + id; let q = more.get(k); if (q === undefined) more.set(k, (q = top++)); return q; };
  const root = (i: number): number => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; }, nt = ni / 3, of = new Int32Array(nt), area = new Float32Array(n * 2), box = new Float32Array(n * 12);
  for (let t = 0, i = 0; t < nt; t++, i += 3) { const id = idx[i] >>> 24, a = slot(idx[i] & 0xffffff, id), r = root(a); of[t] = a; up[root(slot(idx[i + 1], id))] = r; up[root(slot(idx[i + 2], id))] = r; }
  for (let k = 0; k < box.length; k += 6) { box[k] = box[k + 1] = box[k + 2] = 1e9; box[k + 3] = box[k + 4] = box[k + 5] = -1e9; }
  const c = new Float32Array(9), read = (i: number) => { for (let j = 0; j < 3; j++) { const v = (j ? idx[i + j] : idx[i] & 0xffffff) * 3; c[j * 3] = p[v] / 4; c[j * 3 + 1] = -p[v + 1] / 4; c[j * 3 + 2] = p[v + 2] / 4; } };
  for (let t = 0; t < nt; t++) {
    read(t * 3); const r = (of[t] = root(of[t])), b = r * 6, ux = c[3] - c[0], uy = c[4] - c[1], uz = c[5] - c[2], wx = c[6] - c[0], wy = c[7] - c[1], wz = c[8] - c[2];
    area[r] += Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 2; for (let k = 0; k < 9; k++) { const x = c[k], q = b + (k % 3); if (x < box[q]) box[q] = x; if (x > box[q + 3]) box[q + 3] = x; }
  }
  const v: number[] = [], tags: number[] = [], put = (x: number, y: number, z: number) => { v.push((x + 400) * U, (z + 224) * U, (-y - 640) * U); };
  for (let t = 0; t < nt; t++) {
    const id = (idx[t * 3] >>> 24) - 1, r = of[t], b = r * 6, size = Math.hypot(box[b + 3] - box[b], box[b + 4] - box[b + 1], box[b + 5] - box[b + 2]), built = BUILT.has(id), tag = r * 128 + id + 1;
    // fios, cordas e ripas finas: a bala e o corpo passam; miudezas não prendem o pé de ninguém
    if (!built && size > 40 && area[r] / size < 4) continue; const body = built || size > 14 ? CLIP : 0; read(t * 3);
    let cut = false; for (const [x0, x1, y0, y1, z] of VISTA) if (Math.max(c[0], c[3], c[6]) > x0 && Math.min(c[0], c[3], c[6]) < x1 && Math.max(c[1], c[4], c[7]) > y0 && Math.min(c[1], c[4], c[7]) < y1 && Math.max(c[2], c[5], c[8]) > z) cut = true;
    if (!cut || body) { for (let k = 0; k < 9; k += 3) put(c[k], c[k + 1], c[k + 2]); tags.push(tag | body | (cut ? 0 : SHOT)); }
    if (cut) { let l = [[0, 3, 6].map((k) => [c[k], c[k + 1], c[k + 2]])]; for (const q of VISTA) l = l.flatMap((o) => outside(o, q)); for (const o of l) for (let k = 1; k < o.length - 1; k++) { for (const [x, y, z] of [o[0], o[k], o[k + 1]]) put(x, y, z); tags.push(tag | SHOT); } }
  }
  attach(map.solids, { mesh: new TriMesh(Float32Array.from(v), Int32Array.from(tags)), mat: (tag) => mat((tag & 31) - 1) });
}
