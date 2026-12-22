import { MATS, type MatId } from '../materials.ts';
import { attach, hasShell } from '../world.ts';
import { CLIP, SHOT, TriMesh } from '../trimesh.ts';
import type { GameMap } from './builder.ts';

/** Lote de triângulos com um material. Posições em `step` metros; os endereços contam a partir do fim do cabeçalho. */
export interface Batch { mat: MatId; n: number; ni: number; pos: number; nor: number; col: number; idx: number; uv?: number; img?: number; pass?: number }
export interface Pack { step: number; batches: Batch[]; images: { at: number; n: number }[]; /** Folhas de porta: figura e recorte [u0, v0, u1, v1] da esquerda e da direita. */ leaf?: { img: number; uv: number[][] }; data: ArrayBuffer; base: number }
/** Abre um .bin feito por tools/glb-mapa.mjs. */
export function openPack(data: ArrayBuffer): Pack {
  const n = new Uint32Array(data, 0, 1)[0], h = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, n))) as Omit<Pack, 'data' | 'base'>;
  return { ...h, data, base: 4 + n };
}
export const positions = (p: Pack, b: Batch): Int16Array => new Int16Array(p.data, p.base + b.pos, b.n * 3);
export const indices = (p: Pack, b: Batch): Uint16Array => new Uint16Array(p.data, p.base + b.idx, b.ni);

/** Margem em volta dos limites do mapa em que a malha ainda para bala e granada. */
const EDGE = 14;
/** Liga a malha desenhada à física: o que se vê é o que barra. */
export function fitPack(map: GameMap, data: ArrayBuffer): void {
  if (hasShell(map.solids)) return;
  const pack = openPack(data), s = pack.step, [x0, z0, x1, z1] = map.bounds, v: number[] = [], tags: number[] = [], mats = [...new Set(pack.batches.map((b) => b.mat))]; let serial = 0;
  for (const mat of mats) {
    // peças soltas do mesmo material, juntando os vértices que ocupam o mesmo lugar
    const own = pack.batches.filter((b) => b.mat === mat), seen = new Map<number, number>(), up: number[] = [], P = own.map((b) => positions(pack, b)), I = own.map((b) => indices(pack, b));
    const id = P.map((p) => { const o = new Int32Array(p.length / 3); for (let i = 0; i < o.length; i++) { const k = ((p[i * 3] + 32768) * 65536 + p[i * 3 + 2] + 32768) * 65536 + p[i * 3 + 1] + 32768; let q = seen.get(k); if (q === undefined) { seen.set(k, (q = up.length)); up.push(q); } o[i] = q; } return o; });
    const root = (i: number): number => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
    I.forEach((ix, k) => { for (let i = 0; i < ix.length; i += 3) { const a = root(id[k][ix[i]]); up[root(id[k][ix[i + 1]])] = a; up[root(id[k][ix[i + 2]])] = a; } });
    const area = new Float64Array(up.length), box = new Float64Array(up.length * 6).map((_, i) => (i % 6 < 3 ? 1e9 : -1e9)), no = new Map<number, number>();
    const each = (fn: (r: number, c: number[], pass: boolean) => void) => I.forEach((ix, k) => { const p = P[k]; for (let i = 0; i < ix.length; i += 3) { const c: number[] = []; for (let j = 0; j < 3; j++) { const o = ix[i + j] * 3; c.push(p[o] * s, p[o + 1] * s, p[o + 2] * s); } fn(root(id[k][ix[i]]), c, !!own[k].pass); } });
    each((r, c) => {
      const ux = c[3] - c[0], uy = c[4] - c[1], uz = c[5] - c[2], wx = c[6] - c[0], wy = c[7] - c[1], wz = c[8] - c[2]; area[r] += Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 2;
      for (let k = 0; k < 9; k++) { const q = r * 6 + (k % 3); if (c[k] < box[q]) box[q] = c[k]; if (c[k] > box[q + 3]) box[q + 3] = c[k]; }
    });
    const slot = mats.indexOf(mat) + 1, solid = MATS[mat].step === 'stone' || MATS[mat].step === 'sand';
    each((r, c, pass) => {
      if (Math.max(c[0], c[3], c[6]) < x0 - EDGE || Math.min(c[0], c[3], c[6]) > x1 + EDGE || Math.max(c[2], c[5], c[8]) < z0 - EDGE || Math.min(c[2], c[5], c[8]) > z1 + EDGE) return;
      const b = r * 6, size = Math.hypot(box[b + 3] - box[b], box[b + 4] - box[b + 1], box[b + 5] - box[b + 2]);
      // fios, cabos e varetas: a bala e o corpo passam; miudezas não prendem o pé de ninguém
      if (!solid && size > 0.9 && area[r] / size < 0.12) return; let q = no.get(r); if (q === undefined) no.set(r, (q = ++serial));
      for (const x of c) v.push(x); tags.push(q * 128 | SHOT | (solid || pass || size > 0.4 ? CLIP : 0) | slot);
    });
  }
  attach(map.solids, { mesh: new TriMesh(Float32Array.from(v), Int32Array.from(tags)), mat: (tag) => mats[(tag & 31) - 1] });
}
