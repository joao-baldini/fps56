import { point } from '../../shared/maps/mirage.ts';
import { BOAT, CHAPEL, HULL_LINE, JARS, RACKS, cask, type Spot } from '../../shared/maps/vila.ts';
import type { Kit } from './kit.ts';

type P = [number, number, number];
const U = 0.0254, BLUE = 0x2566c0, ROPE = 0xcdb68c, IRON = 0x4a4f55, OAK = 0xc99f6c, WHITE = 0xfbfaf5, RED = 0xb5452f, CLAY = 0xc8784e, HIGH = [-151, -138, -124, -111, -98];
/** Prateleiras do mercado: [x0, y0, x1, y1, alturas das tábuas]. */
const SHELVES: [number, number, number, number, number[]][] = [
  [-2086, -389, -2023, -389, HIGH], [-1960, -696, -1897, -696, HIGH], [-1878, -697, -1817, -688, HIGH], [-2371, -577, -2371, -518, [-152, -138, -124]], [-2368, -652, -2368, -594, [-152, -138, -124]], [-2232, -695, -2106, -695, [-137, -117, -102]],
];

/** Acabamento dos objetos da vila: finos demais para esconder alguém, por isso ficam só no desenho. */
export function vilaDeco(k: Kit): void {
  const at = (q: Spot, u: number, v: number, h: number): P => { const a = q.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), o = point(q.x + u * c - v * s, q.y + u * s + v * c, h); return [o.x, o.y, o.z]; };
  const slab = (q: Spot, u: number, v: number, h: number, l: number, w: number, t: number, color: number): void => { k.box(l * U, t * U, w * U, at(q, u, v, h), color, 'matte', [0, q.rot * Math.PI / 180, 0]); };

  // barris: dois aros de ferro por barril e a torneira; tambores de mármore: junta entre as peças
  for (const q of RACKS) {
    const { r, base } = cask(q);
    for (let j = 0; j < q.rows; j++) for (let i = 0; i < q.cols; i++) {
      const v = (i + 0.5) * r * 2 - q.W / 2, h = q.h0 + base + (j * 2 + 1) * r;
      if (q.marble) { for (const u of [-18, 18]) k.rod(at(q, u - 0.4, v, h), at(q, u + 0.4, v, h), (r - 0.1) * U, (r - 0.1) * U, 0xb9b3a6, 'matte', 20); continue; }
      const half = q.L / 4; for (const s of [-1, 1]) for (const t of [0.42, 1.58]) { const u = s * half * t, m = s * half, bulge = r * 0.84 + (r - 0.2 - r * 0.84) * (1 - Math.abs(u - m) / half); k.rod(at(q, u - 1, v, h), at(q, u + 1, v, h), (bulge + 0.25) * U, (bulge + 0.25) * U, IRON, 'metal', 12); }
      for (const s of [-1, 1]) k.rod(at(q, s * q.L / 2, v, h), at(q, s * (q.L / 2 + 0.5), v, h), 1.5 * U, 1.5 * U, IRON, 'metal', 8);
    }
  }
  // ânforas: alças e corda em volta
  for (const q of JARS) {
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== 1 || j !== 1) for (const s of [-1, 1]) { const u = (i - 1) * (q.L / 3 - 0.6), v = (j - 1) * (q.W / 3 - 0.6), H = q.h1 - 5; k.rod(at(q, u, v + s * 11, H - 14), at(q, u, v + s * 13, H - 7), 0.02, 0.02, 0xb8744a, 'matte', 6).rod(at(q, u, v + s * 13, H - 7), at(q, u, v + s * 7, H - 3), 0.02, 0.02, 0xb8744a, 'matte', 6); }
    const h = q.h0 + 38, l = q.L / 2, w = q.W / 2, c: [number, number][] = [[-l, -w], [l, -w], [l, w], [-l, w]]; c.forEach(([a, b], i) => { const [e, f] = c[(i + 1) % 4]; k.rod(at(q, a, b, h), at(q, e, f, h), 0.014, 0.014, ROPE, 'matte', 6); });
    for (const [a, b] of c) k.rod(at(q, a * 0.98, b * 0.98, q.h0 + 8), at(q, a * 0.98, b * 0.98, q.h1 - 5), 0.028, 0.028, OAK, 'matte', 6);
  }
  // barco: friso, amarração da lona, olho na proa, leme, escoras e âncora
  const B = BOAT, edge = (i: number, grow: number, h: number): P => { const [u, v] = HULL_LINE[(i + HULL_LINE.length) % HULL_LINE.length]; return at(B, u * (B.L / 2 + grow), v * (B.W / 2 + grow), h); };
  for (let i = 0; i < HULL_LINE.length; i++) { k.rod(edge(i, 1.6, -64), edge(i + 1, 1.6, -64), 0.03, 0.03, WHITE, 'matte', 6); const [u, v] = HULL_LINE[i]; k.rod(at(B, u * 116, v * 56, -62), at(B, u * 104, v * 50, -46), 0.012, 0.012, ROPE, 'matte', 5).rod(at(B, u * 104, v * 50, -45.4), at(B, u * 86, v * 41, -38.6), 0.012, 0.012, ROPE, 'matte', 5); }
  k.rod(at(B, -92, 0, -38.4), at(B, 92, 0, -38.4), 0.016, 0.016, ROPE, 'matte', 6);
  for (const s of [-1, 1]) {
    k.ball(4.6 * U, at(B, -84, s * 27.5, -84), WHITE, [1, 1, 1], 'matte', 12).ball(2.6 * U, at(B, -86, s * 30.2, -84), BLUE, [1, 1, 1], 'matte', 10);
    for (const u of [-50, 55]) { k.rod(at(B, u, s * 58, -166), at(B, u, s * 47, -98), 0.05, 0.05, OAK, 'matte', 7); slab(B, u, s * 59, -166, 12, 8, 4, OAK); }
    for (const u of [-20, 30, 78]) k.ball(5 * U, at(B, u, s * 57.5, -80), u === 30 ? 0xf2f0e6 : 0xe2703a, [0.8, 1.5, 0.8], 'matte', 10).rod(at(B, u, s * 57.5, -74), at(B, u, s * 57.5, -64), 0.012, 0.012, ROPE, 'matte', 5);
  }
  slab(B, 113, 0, -96, 9, 3, 46, RED); slab(B, 113, 0, -70, 7, 4, 10, OAK);
  for (const u of [-55, 0, 60]) slab(B, u, 0, -134, 9, 104, 7, OAK);

  // capela: porta azul em arco dos dois lados, janelinha, cruz e sineta
  const C = CHAPEL;
  for (const s of [-1, 1]) {
    slab(C, s * 34, 0, -134, 1.2, 34, 56, BLUE); k.rod(at(C, s * 33.4, 0, -106), at(C, s * 34.6, 0, -106), 17 * U, 17 * U, BLUE, 'matte', 24);
    for (const v of [-8.5, 0, 8.5]) slab(C, s * 34.4, v, -132, 1.2, 0.8, 50, 0x174788); k.ball(1.4 * U, at(C, s * 35, 11, -132), 0xb08a3a, [1, 1, 1], 'metal', 8); slab(C, s * 36, 0, -160.5, 6, 38, 3, 0xe9e6de);
    slab(C, 0, s * 42, -98, 20, 1.2, 22, BLUE); slab(C, 0, s * 42.4, -98, 1.6, 1.2, 22, WHITE); slab(C, 0, s * 42.4, -98, 20, 1.2, 1.6, WHITE);
  }
  // mercado: potes, azeite, queijo, pão e fruta nas prateleiras
  const goods = (x: number, y: number, h: number, i: number): void => {
    const q: Spot = { x, y, rot: 0, L: 0, W: 0, h0: h, h1: h }, t = Math.abs(i * 7 + Math.round(h / 13) * 5 + (i >> 1) + Math.round(x / 90)) % 6;
    if (t === 0) k.rod(at(q, 0, 0, h), at(q, 0, 0, h + 5), 2 * U, 3.4 * U, CLAY, 'matte', 10).rod(at(q, 0, 0, h + 5), at(q, 0, 0, h + 8.5), 3.4 * U, 1.7 * U, CLAY, 'matte', 10);
    else if (t === 1) k.rod(at(q, 0, 0, h), at(q, 0, 0, h + 6.5), 1.7 * U, 1.7 * U, 0x5d7a35, 'matte', 8).rod(at(q, 0, 0, h + 6.5), at(q, 0, 0, h + 10), 0.8 * U, 0.6 * U, 0xd9b25a, 'matte', 7);
    else if (t === 2) k.rod(at(q, 0, 0, h), at(q, 0, 0, h + 3), 3.6 * U, 3.6 * U, 0xf0dca4, 'matte', 14).rod(at(q, 0, 0, h + 3), at(q, 0, 0, h + 5.6), 3 * U, 3 * U, 0xe6c983, 'matte', 14);
    else if (t === 3) k.ball(3.6 * U, at(q, 0, 0, h + 2), 0xc98a48, [1, 0.62, 1], 'matte', 9);
    else if (t === 4) { k.rod(at(q, 0, 0, h), at(q, 0, 0, h + 3.6), 2.4 * U, 3.8 * U, BLUE, 'matte', 12); for (const [a, b] of [[-1.5, 0], [1.4, 0.8], [0.2, -1.4]]) k.ball(1.7 * U, at(q, a, b, h + 4.4), i % 2 ? 0xf2c230 : 0xe5642e, [1, 1, 1], 'matte', 7); }
    else k.rod(at(q, 0, 0, h), at(q, 0, 0, h + 7), 2.8 * U, 2.8 * U, WHITE, 'matte', 12).rod(at(q, 0, 0, h + 2.6), at(q, 0, 0, h + 4.4), 2.9 * U, 2.9 * U, BLUE, 'matte', 12);
  };
  for (const [x0, y0, x1, y1, l] of SHELVES) for (const h of l) { const L = Math.hypot(x1 - x0, y1 - y0), n = Math.floor(L / 9.5); for (let i = 0; i <= n; i++) if ((i * 5 + Math.round(h)) % 9) goods(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, h, i); }
  // fruta no balcão e cestos
  const F: Spot = { x: -1752, y: -512, rot: 74, L: 24, W: 24, h0: -128, h1: -116 }; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) k.ball(2.7 * U, at(F, i * 5.4 - 8.1, j * 5.4 - 8.1, F.h1 + 1), (i + j) % 3 ? 0xf0952a : 0xf2c230, [1, 1, 1], 'matte', 8);
  slab(C, 0, 0, -29, 2.6, 2.6, 22, WHITE); slab(C, 0, 0, -26, 2.6, 13, 2.6, WHITE);
}
