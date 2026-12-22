import { MapBuilder, type BoxOpts } from './builder.ts';
import type { Solid } from '../world.ts';
import { U } from '../constants.ts';
import { v3, type Vec3 } from '../math.ts';

/*
 * Objetos da vila no lugar da van, da guarita, dos paletes e dos cilindros do arquivo original.
 * Cada um ocupa o mesmo espaço do que saiu (coordenadas do arquivo, alturas incluídas), então as coberturas não mudam;
 * e, como são sólidos do mapa, o que se vê é o que para a bala.
 */
const at = (x: number, y: number, h: number): Vec3 => v3((x + 400) * U, (h + 224) * U, (-y - 640) * U);

/** Volumes [x0, x1, y0, y1, h0, h1] de onde as peças soltas do arquivo saem (tools/mirage.mjs). */
export const GONE: number[][] = [
  [-2450, -2195, 640, 775, -150, 0], [-2420, -2345, 600, 665, -150, -70], [-2350, -2265, 600, 668, -150, -70], [-2235, -2100, 325, 450, -170, -20], [-1990, -1865, 60, 235, -170, -20], [-2035, -1983, 60, 150, -180, -20],
  [-1980, -1875, 338, 442, -170, -80], [-965, -812, -2580, -2415, -175, -30], [-1035, -895, -2312, -2215, -175, -30], [-710, -500, -2165, -1985, -185, -50], [-380, -195, -2160, -2010, -185, -30],
  [-395, -215, -2415, -2222, -175, -80], [20, 115, -2190, -2095, -170, -100], [-50, 75, -1840, -1735, -200, -60], [-935, -850, -15, 65, -170, -50], [388, 470, 585, 700, -270, -150], [180, 360, -785, -525, -170, -75],
  [-262, -35, -1595, -1400, -175, -40], [-1882, -1788, -500, -348, -172, -70], [-1270, -1195, -510, -435, -172, -90], [-1565, -1508, 15, 98, -172, -80], [-2495, -2420, 218, 402, -175, -88], [-1770, -1733, -530, -493, -130, -108],
];

const WHITE = 0xffffff, SEA = 0x6fb4dc, BLUE = 0x3a7fce, DOME = 0x2f7fd8, OAK = 0xd8b27c, CLAY = 0xd08a60, DARK = 0xa98458;
/** Centro no chão, giro em graus (de cima, anti-horário), comprimento e largura. */
export interface Spot { x: number; y: number; rot: number; L: number; W: number; h0: number; h1: number }
/** O que o desenho enfeita depois: argolas de barril, nome do barco, porta da capela. */
export const BOAT: Spot = { x: -2321, y: 706, rot: -3, L: 232, W: 112, h0: -128, h1: -39 };
export const CHAPEL: Spot = { x: -857, y: -2531, rot: 9, L: 68, W: 84, h0: -168, h1: -40 };
export const RACKS: (Spot & { cols: number; rows: number; marble?: boolean })[] = [
  { x: -2165, y: 387, rot: 91, L: 104, W: 104, h0: -160, h1: -35, cols: 3, rows: 3 }, { x: -1928, y: 202, rot: 0, L: 102, W: 52, h0: -160, h1: -37, cols: 2, rows: 4 },
  { x: -955, y: -2271, rot: -5, L: 100, W: 50, h0: -168, h1: -37, cols: 2, rows: 4 }, { x: -253, y: -2066, rot: -45, L: 108, W: 54, h0: -178, h1: -43, cols: 2, rows: 4, marble: true },
];
export const JARS: Spot[] = [{ x: -319, y: -2102, rot: 15, L: 96, W: 92, h0: -180, h1: -117 }, { x: -328, y: -2348, rot: 30, L: 98, W: 92, h0: -172, h1: -107 }];
/** Raio do barril e altura do berço de uma pilha. */
export const cask = (q: Spot & { cols: number; rows: number }): { r: number; base: number } => { const r = q.W / q.cols / 2; return { r, base: q.h1 - q.h0 - 5 - q.rows * r * 2 }; };
/** Contorno do casco visto de cima, proa em -1: [ao longo, para o lado]. */
export const HULL_LINE: [number, number][] = [[-1, 0], [-0.8, -0.44], [-0.5, -0.8], [-0.08, -0.98], [0.5, -1], [1, -0.72], [1, 0.72], [0.5, 1], [-0.08, 0.98], [-0.5, 0.8], [-0.8, 0.44]];

export function vila(): Solid[] {
  const b = new MapBuilder();
  const go = (q: Spot, u: number, v: number): [number, number] => { const a = q.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [q.x + u * c - v * s, q.y + u * s + v * c]; };
  /** Caixa no sistema da peça: centro (u, v), alturas absolutas, comprimento, largura e giro próprio. */
  const box = (q: Spot, u: number, v: number, h0: number, h1: number, l: number, w: number, o: BoxOpts, turn = 0): void => { const [x, y] = go(q, u, v), c = at(x, y, h0), L = l * U, W = w * U; b.box(c.x - L / 2, c.y, c.z - W / 2, c.x + L / 2, c.y + (h1 - h0) * U, c.z + W / 2, { ...o, rot: (q.rot + turn) * Math.PI / 180 }); };
  /** Sólido entre dois contornos com o mesmo número de pontos: tampa, fundo e lados voltados para fora. */
  const loft = (top: Vec3[], low: Vec3[], o: BoxOpts): void => {
    const n = top.length, verts = [...top, ...low], faces = [top.map((_, i) => i), top.map((_, i) => 2 * n - 1 - i), ...top.map((_, i) => [n + i, n + (i + 1) % n, (i + 1) % n, i])], m = v3(); for (const p of verts) { m.x += p.x / verts.length; m.y += p.y / verts.length; m.z += p.z / verts.length; }
    for (const f of faces) { const [p, r, s] = f.map((i) => verts[i]), nx = (r.y - p.y) * (s.z - p.z) - (r.z - p.z) * (s.y - p.y), ny = (r.z - p.z) * (s.x - p.x) - (r.x - p.x) * (s.z - p.z), nz = (r.x - p.x) * (s.y - p.y) - (r.y - p.y) * (s.x - p.x); if (nx * (p.x - m.x) + ny * (p.y - m.y) + nz * (p.z - m.z) < 0) f.reverse(); }
    b.solids.push({ verts, faces, mat: o.mat ?? 'cal', tint: o.tint ?? WHITE, uv: o.uv ?? 'world', clip: o.clip ?? true, shot: o.shot ?? true, visible: true });
  };
  /** Tronco deitado ao longo da peça, com barriga no meio se `r1` for maior que `r`. */
  const log = (q: Spot, u0: number, u1: number, v: number, h: number, r: number, r1: number, o: BoxOpts, n = 12): void => {
    const ring = (u: number, R: number) => Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * Math.PI * 2, [x, y] = go(q, u, v + Math.cos(a) * R); return at(x, y, h + Math.sin(a) * R); }), m = (u0 + u1) / 2;
    if (r1 === r) loft(ring(u0, r), ring(u1, r), o); else { loft(ring(u0, r), ring(m, r1), o); loft(ring(m, r1), ring(u1, r), o); }
  };
  /** Vaso de barro: perfil [altura 0..1, raio 0..1]. */
  const jar = (x: number, y: number, h0: number, h1: number, R: number, tint = CLAY, neck = 0.5): void => { const P = [[0, 0.5], [0.3, 0.9], [0.55, 1], [0.8, 0.8], [0.9, neck], [1, neck + 0.1]]; for (let i = 0; i < 5; i++) { const c = at(x, y, h0 + (h1 - h0) * P[i][0]); b.cyl(c.x, c.y, c.z, P[i][1] * R * U, (h1 - h0) * (P[i + 1][0] - P[i][0]) * U, { r1: P[i + 1][1] * R * U, sides: 12, mat: 'plaster', tint }); } };
  const TINTS = [OAK, 0xf6f2e6, OAK, SEA, 0xe8cfa2, BLUE, 0xf6f2e6, OAK];
  /** Pilha de caixotes encostados: colunas ao longo, na largura e em altura. */
  const crates = (q: Spot, a: number, c: number, n: number, seed = 0): void => { const l = q.L / a, w = q.W / c, h = (q.h1 - q.h0) / n; for (let k = 0; k < n; k++) for (let i = 0; i < a; i++) for (let j = 0; j < c; j++) box(q, (i + 0.5) * l - q.L / 2, (j + 0.5) * w - q.W / 2, q.h0 + k * h, q.h0 + (k + 1) * h, l - 0.4, w - 0.4, { mat: 'caixote', uv: 'fit', tint: TINTS[(seed + i * 3 + j * 5 + k * 7) % 8] }); };

  /** Tampo recuado: a borda fica na altura do pulo agachado (64) e o meio na altura da peça original. */
  const lid = (q: Spot, h0: number, h1: number, inset = 11): void => box(q, 0, 0, h0, h1, q.L - inset * 2, q.W - inset * 2, { mat: 'pintura', tint: OAK });

  // bomb B: barco de pesca coberto na carreira, caixas de peixe ao lado
  const B = BOAT, line = (h: number, k: number, grow = 0): Vec3[] => HULL_LINE.map(([u, v]) => { const [x, y] = go(B, u * (B.L / 2 * k + grow), v * (B.W / 2 * k + grow)); return at(x, y, h); }), wide = (h: number) => 0.7 + 0.3 * (h + 128) / 62;
  for (const [h0, h1, tint] of [[-128, -106, 0xb5452f], [-106, -78, 0xfbf8ee], [-78, -66, BLUE]]) loft(line(h1, wide(h1)), line(h0, wide(h0)), { mat: 'pintura', tint });
  loft(line(-62, 1, 1.5), line(-66, 1, 1.5), { mat: 'pintura', tint: OAK }); loft(line(-46, 0.9), line(-62, 0.98), { mat: 'cal', tint: 0xf3ead2 }); loft(line(-39, 0.74), line(-46, 0.9), { mat: 'cal', tint: 0xf3ead2 });
  crates({ x: -2378, y: 638, rot: -7, L: 56, W: 50, h0: -128, h1: -80 }, 1, 1, 2, 1); crates({ x: -2312, y: 638, rot: -11, L: 74, W: 33, h0: -130, h1: -86 }, 2, 1, 2, 3);
  // adegas: barris deitados num berço de madeira, e tambores de coluna no A
  for (const q of RACKS) {
    const { r, base } = cask(q), wood: BoxOpts = { mat: 'pintura', tint: DARK }; box(q, 0, 0, q.h0, q.h0 + base, q.L, q.W, wood); box(q, 0, 0, q.h0 + base, q.h1 - 5, q.L - 12, q.W - r * 1.3, q.marble ? { mat: 'marble' } : wood); box(q, 0, 0, q.h1 - 5, q.h1, q.L + 2, q.W + 2, { mat: 'pintura', tint: OAK });
    for (let k = 0; k < q.rows; k++) for (let i = 0; i < q.cols; i++) { const v = (i + 0.5) * r * 2 - q.W / 2, h = q.h0 + base + (k * 2 + 1) * r; if (q.marble) log(q, -q.L / 2, q.L / 2, v, h, r - 0.3, r - 0.3, { mat: 'marble' }); else for (const s of [-1, 1]) log(q, s < 0 ? -q.L / 2 : 1, s < 0 ? -1 : q.L / 2, v, h, r * 0.84, r - 0.2, { mat: 'pintura', tint: (i + k + (s + 1) / 2) % 3 ? OAK : 0xc59a64 }); }
  }
  crates({ x: -1931, y: 122, rot: -1, L: 106, W: 100, h0: -160, h1: -35 }, 2, 2, 3); crates({ x: -2004, y: 103, rot: 94, L: 78, W: 34, h0: -168, h1: -97 }, 2, 1, 2, 5);
  // poço de azulejo com tampa de madeira
  const well: Spot = { x: -1927, y: 389, rot: 0, L: 86, W: 88, h0: -160, h1: -90 }; box(well, 0, 0, -160, -154, 91, 94, { mat: 'marble' }); box(well, 0, 0, -154, -102, 84, 87, { mat: 'azulejo' }); box(well, 0, 0, -102, -97, 91, 94, { mat: 'marble' }); box(well, 0, 0, -97, -90, 66, 68, { mat: 'pintura', tint: OAK });

  // bomb A: capelinha, lavadouro e cântaro
  const C = CHAPEL; box(C, 0, 0, C.h0, -162, 74, 90, { mat: 'marble' }); box(C, 0, 0, -162, -56, C.L, C.W, { mat: 'cal' }); box(C, 0, 0, -56, -50, C.L + 6, C.W + 6, { mat: 'pintura', tint: BLUE }); const cap = (k: number, h: number): Vec3[] => Array.from({ length: 16 }, (_, i) => { const a = (i + 0.5) / 16 * Math.PI * 2, [x, y] = go(C, Math.cos(a) * 36 * k, Math.sin(a) * 44 * k); return at(x, y, h); }); for (const [k0, h0, k1, h1] of [[1, -50, 0.94, -46], [0.94, -46, 0.78, -42], [0.78, -42, 0.5, -40]]) loft(cap(k1, h1), cap(k0, h0), { mat: 'cal', tint: DOME });
  const tub: Spot = { x: -906, y: -2454, rot: 13, L: 94, W: 62, h0: -168, h1: -104 }; box(tub, 0, 0, -168, -162, 94, 62, { mat: 'marble' }); box(tub, 0, 0, -162, -116, 88, 57, { mat: 'azulejo' }); box(tub, 0, 0, -116, -109, 94, 62, { mat: 'marble' }); box(tub, -4, 0, -109, -104, 70, 50, { mat: 'pintura', tint: OAK });
  jar(-1014, -2237, -168, -113, 17);
  crates({ x: -637, y: -2091, rot: 24, L: 113, W: 103, h0: -180, h1: -55 }, 2, 2, 2, 2);
  // blocos de mármore da obra da igreja
  const slab: Spot = { x: -557, y: -2040, rot: 9, L: 96, W: 90, h0: -180, h1: -103 }; box(slab, 0, 0, -180, -174, 92, 86, { mat: 'pintura', tint: DARK }); for (const s of [-1, 1]) box(slab, s * 24.2, 0, -174, -138, 47.6, 90, { mat: 'marble' }); for (const s of [-1, 1]) box(slab, 0, s * 22.7, -138, -117, 92, 44.8, { mat: 'marble', tint: s < 0 ? 0xf6eee0 : WHITE }); box(slab, 0, 0, -117, -103, 70, 66, { mat: 'marble' });
  // ânforas em pé, amarradas num estrado
  for (const q of JARS) { box(q, 0, 0, q.h0, q.h0 + 8, q.L, q.W, { mat: 'pintura', tint: DARK }); box(q, 0, 0, q.h0 + 8, q.h1 - 5, q.L - 32, q.W - 32, { mat: 'pintura', tint: DARK }); box(q, 0, 0, q.h1 - 5, q.h1, q.L, q.W, { mat: 'pintura', tint: OAK }); lid(q, q.h1, q.h1 + 14); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== 1 || j !== 1) { const [x, y] = go(q, (i - 1) * (q.L / 3 - 0.6), (j - 1) * (q.W / 3 - 0.6)); jar(x, y, q.h0 + 8, q.h1 - 5, 15, (i + j) % 3 ? CLAY : 0xd99a6a); } }
  const pile: Spot = { x: -272, y: -2281, rot: 15, L: 90, W: 92, h0: -172, h1: -106 }; crates(pile, 2, 2, 2, 4); lid(pile, -106, -99);
  crates({ x: 68, y: -2144, rot: -11, L: 73, W: 72, h0: -167, h1: -110 }, 1, 1, 1); crates({ x: 13, y: -1785, rot: -2, L: 106, W: 92, h0: -170, h1: -111 }, 2, 2, 1, 1); crates({ x: 39, y: -1787, rot: -7, L: 54, W: 78, h0: -111, h1: -63 }, 1, 2, 1, 5);

  // meio: carroça de feira entre os caixotes, com dois cântaros em cima
  const cart: Spot = { x: 287, y: -648, rot: 4, L: 98, W: 78, h0: -164, h1: -82 }; box(cart, 0, 0, -146, -139, 98, 74, { mat: 'pintura', tint: DARK }); for (const s of [-1, 1]) { box(cart, 0, s * 37, -139, -118, 98, 4, { mat: 'pintura', tint: BLUE }); box(cart, s * 47, 0, -139, -118, 4, 70, { mat: 'pintura', tint: BLUE }); }
  { const turn: Spot = { ...cart, rot: cart.rot + 90 }; for (const u of [-30, 30]) for (const s of [-1, 1]) log(turn, s * 43 - 2.5, s * 43 + 2.5, u, -146, 19, 19, { mat: 'pintura', tint: OAK }, 16); }
  for (const [u, v] of [[22, 16], [18, -20]]) { const [x, y] = go(cart, u, v); jar(x, y, -139, -83, 18); } { const [x, y] = go(cart, -24, 0); jar(x, y, -139, -96, 16, 0xd99a6a); } jar(235, -625, -164, -116, 16);
  box({ x: 225, y: -656, rot: 0, L: 6, W: 40, h0: -164, h1: -82 }, 0, 0, -166, -82, 4, 38, { mat: 'pintura', tint: 0xf4f1e6 });
  crates({ x: 322, y: -744, rot: 1, L: 64, W: 66, h0: -166, h1: -82 }, 2, 2, 2, 3); crates({ x: 245, y: -699, rot: 43, L: 68, W: 64, h0: -166, h1: -84 }, 2, 2, 2, 6); crates({ x: 312, y: -575, rot: 45, L: 58, W: 58, h0: -166, h1: -84 }, 2, 2, 2);
  // caverna do meio e base TR
  crates({ x: -893, y: 24, rot: 0, L: 74, W: 73, h0: -168, h1: -55 }, 2, 2, 2, 5); crates({ x: 416, y: 615, rot: -2, L: 36, W: 56, h0: -260, h1: -212 }, 1, 1, 1, 3); crates({ x: 436, y: 668, rot: 2, L: 52, W: 52, h0: -260, h1: -166 }, 1, 1, 2);
  // entrada do A, mercado e subida do B: as mesmas pilhas, em caixotes de porto
  crates({ x: -168, y: -1549, rot: 0, L: 132, W: 68, h0: -168, h1: -55 }, 4, 2, 3, 1); crates({ x: -130, y: -1488, rot: 0, L: 42, W: 52, h0: -168, h1: -69 }, 1, 1, 2, 4); crates({ x: -130, y: -1436, rot: 0, L: 42, W: 48, h0: -168, h1: -72 }, 1, 1, 2, 3); crates({ x: -67, y: -1434, rot: 0, L: 50, W: 44, h0: -168, h1: -120 }, 1, 1, 1, 5);
  crates({ x: -1837, y: -425, rot: 116, L: 145, W: 24, h0: -168, h1: -84 }, 4, 1, 2, 2); crates({ x: -1233, y: -473, rot: 0, L: 64, W: 64, h0: -168, h1: -106 }, 2, 2, 2, 7); crates({ x: -1536, y: 55, rot: 90, L: 68, W: 46, h0: -169, h1: -86 }, 2, 1, 2, 1);
  crates({ x: -1752, y: -512, rot: 74, L: 24, W: 24, h0: -128, h1: -116 }, 1, 1, 1, 5);
  // bomb B: banco caiado com muro em degraus
  const seat: Spot = { x: -2476, y: 304, rot: 90, L: 140, W: 8, h0: -168, h1: -94 }; for (const [a, c, h] of [[234, 250, -122], [250, 313, -94], [313, 337, -108], [337, 369, -120], [369, 375, -140]]) box(seat, (a + c) / 2 - 304, 0, -168, h, c - a, 8, { mat: 'cal' });
  box(seat, 0, -25, -168, -149, 96, 34, { mat: 'cal' }); box(seat, 0, -25, -149, -145, 94, 32, { mat: 'pintura', tint: BLUE }); box(seat, 0, -10, -145, -131, 94, 6, { mat: 'pintura', tint: 0xf6f2e6 });
  return b.solids;
}
