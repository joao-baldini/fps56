import { v3 } from '../math.ts';
import { CELL, facades, free, site } from './big.ts';
import { MapBuilder, type GameMap, type Place, type Spawn, type Theme } from './builder.ts';

const W = 52, H = 46;
const X = (c: number): number => (c - W / 2) * CELL, Z = (r: number): number => (r - H / 2) * CELL;
type Rect = [c0: number, r0: number, c1: number, r1: number];

/**
 * Ruas e largos escavados num quarteirão fechado. A estrutura é a dos mapas clássicos de bomba:
 * ataque numa ponta, defesa na outra e mais perto dos dois pontos, três rotas (longa, meio e beco) e o meio
 * ligando tudo, com uma travessa para o A e uma passarela para o B. Quem domina o meio ataca qualquer ponto por dois lados.
 */
const STREETS: Record<string, Rect[]> = {
  'Base da defesa': [[21, 3, 30, 8]],
  'Largo da igreja': [[37, 3, 48, 15]],
  Mercado: [[3, 3, 13, 14]],
  'Rua da defesa': [[31, 4, 36, 7]],
  Arco: [[14, 4, 20, 6]],
  Meio: [[24, 11, 29, 31]],
  Porta: [[27, 9, 29, 10]],
  Janela: [[21, 9, 23, 13]],
  Passarela: [[22, 16, 23, 27]],
  Curta: [[13, 15, 21, 17], [10, 14, 12, 17]],
  Travessa: [[30, 19, 34, 21], [32, 8, 34, 21], [35, 12, 36, 14]],
  Porão: [[9, 29, 23, 30]],
  Beco: [[7, 32, 11, 40], [3, 22, 8, 33]],
  Túnel: [[6, 15, 8, 22]],
  Longa: [[43, 16, 49, 27], [44, 28, 46, 31]],
  Portão: [[33, 37, 46, 40], [43, 31, 47, 40]],
  Sobrado: [[38, 14, 40, 36]],
  Ladeira: [[22, 32, 24, 35], [12, 37, 18, 40]],
  'Base do ataque': [[19, 36, 32, 43]],
};

export function ladeira(day: Theme): GameMap {
  const grid = Array.from({ length: H }, (_, r) => Array.from({ length: W }, (_, c) => (c < 1 || r < 1 || c >= W - 1 || r >= H - 1 ? '#' : 'abcde'[(Math.floor((c + (Math.floor(r / 5) % 2) * 2) / 4) * 3 + Math.floor(r / 5) * 2) % 5])));
  for (const l of Object.values(STREETS)) for (const [c0, r0, c1, r1] of l) for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) grid[r][c] = '.';
  const R = grid.map((l) => l.join('')), b = new MapBuilder(), tile = 0xb8583a, old = 0xe6d2ab;
  b.box(X(0) - 4, -1, Z(0) - 4, X(W) + 4, 0, Z(H) + 4, { mat: 'tiles', tint: 0xd9cdb8 });
  const roof = { cap: 'roof', capTint: tile, hip: true } as const;
  b.plan(R, CELL, {
    '#': { h: 8, mat: 'sandstone', cap: 'roof', capTint: tile },
    a: { h: 6.2, mat: 'plaster', tint: 0xf3c977, ...roof }, b: { h: 7.1, mat: 'plaster', tint: 0xf7efe0, ...roof }, c: { h: 5.6, mat: 'plaster', tint: 0xe39a72, ...roof },
    d: { h: 6.6, mat: 'plaster', tint: 0x9fc0cc, ...roof }, e: { h: 5.9, mat: 'plaster', tint: 0xefd9b0, ...roof },
  });
  /** Caixa em células, com alturas em metros. */
  const cell = (c0: number, r0: number, c1: number, r1: number, y0: number, y1: number, mat: 'sandstone' | 'plaster' | 'wood' | 'marble' = 'sandstone', tint = 0xffffff) => b.box(X(c0), y0, Z(r0), X(c1), y1, Z(r1), { mat, tint });
  /** Passagem coberta: o andar de cima do casarão passa por cima da rua. */
  const cover = (c0: number, r0: number, c1: number, r1: number, y = 3, tint = old) => { b.box(X(c0), y, Z(r0), X(c1), 6.2, Z(r1), { mat: 'plaster', tint }); b.box(X(c0) - 0.3, 6.2, Z(r0) - 0.3, X(c1) + 0.3, 7.3, Z(r1) + 0.3, { mat: 'roof', tint: tile, taper: 1.6, clip: false, shot: false }); };

  // --- ponto A: adro da igreja, um degrau acima da rua
  b.box(28, -0.5, -34, 42, 0.4, -21, { mat: 'sandstone' });
  b.block(35, 0.4, -27.5, 2.6, 0.45, 2.6, { mat: 'marble' }); b.block(35, 0.85, -27.5, 1.5, 0.9, 1.5, { mat: 'marble' }); b.block(35, 1.75, -27.5, 0.4, 3.4, 0.4, { mat: 'sandstone' }); b.block(35, 3.9, -27.5, 1.9, 0.4, 0.4, { mat: 'sandstone' });
  b.crate(29.6, 0.4, -31.6, 1.7, 0.1); b.crate(29.6, 2.1, -31.6, 1.25, -0.2); b.crate(31.4, 0.4, -32.2, 1.45, 0.3);
  b.crate(40, 0.4, -23.2, 1.7, -0.08); b.crate(40.2, 0.4, -25.1, 1.25, 0.25); b.crate(44.6, 0, -33, 1.7); b.crate(44.6, 1.7, -33, 1.25, 0.2); b.crate(44.8, 0, -31.2, 1.25, 0.1);
  b.block(24.6, 0, -23.5, 0.9, 1.2, 4.2, { mat: 'sandstone' }); b.barrel(23.2, -33.6, 0x7a4a2c); b.barrel(23.2, -32.7, 0x7a4a2c);
  // fachada da igreja, atrás do ponto
  b.box(29, 0, -40.02, 41, 8.4, -38.8, { mat: 'plaster', tint: 0xfbf6ea }); for (const x of [29, 40]) { b.box(x, 0, -40, x + 1, 9, -38.5, { mat: 'sandstone' }); b.box(x - 1.4, 8, -44, x + 2.4, 13.5, -40, { mat: 'plaster', tint: 0xfbf6ea }); b.box(x - 1.7, 13.5, -44.3, x + 2.7, 15.6, -39.7, { mat: 'roof', tint: tile, taper: 2.1 }); }
  b.prop('door', 35, 0, -38.8, 0, 1, { color: 0x2f6f5a }); for (const x of [32, 38]) b.prop('window', x, 5.4, -38.8, 0, 1, { color: 0x2f6f5a });

  // --- ponto B: mercado com o chafariz e barracas
  b.cyl(-35, 0, -29, 2.2, 0.75, { mat: 'marble', sides: 16 }); b.cyl(-35, 0.75, -29, 0.55, 1.6, { mat: 'marble', sides: 10 }); b.prop('fountain', -35, 0.75, -29);
  for (const [x, z, t] of [[-42.6, -34.6, 0xc4553a], [-42.6, -25.2, 0x2f7f7a], [-27.2, -25.4, 0xd9a126]]) {
    b.block(x, 0, z, 1.3, 1.05, 3, { mat: 'wood' }); for (const k of [-1.55, 1.55]) b.block(x, 0, z + k, 0.14, 2.5, 0.14, { mat: 'wood' }); b.box(x - 1.15, 2.45, z - 1.8, x + 1.15, 2.6, z + 1.8, { mat: 'plaster', tint: t });
  }
  b.crate(-29.4, 0, -34.8, 1.7, 0.1); b.crate(-29.4, 1.7, -34.8, 1.25, -0.15); b.crate(-31.1, 0, -35.4, 1.25, 0.2); b.crate(-41.2, 0, -30, 1.45, 0.05); b.crate(-38.2, 0, -21.6, 1.7, -0.1); b.crate(-36.6, 0, -21.3, 1.25, 0.2); b.barrel(-24.8, -37.4, 0x2f6f5a); b.barrel(-44.9, -20.4, 0x2f6f5a);
  for (const z of [-33, -21]) { b.cyl(-25.2, 0, z, 0.42, 3.4, { mat: 'sandstone', sides: 8 }); }

  // --- meio: coreto que corta a visão de base a base, passarela alta do lado do B e a janela da defesa
  b.block(2.2, 0, -4.6, 5, 2.7, 3.4, { mat: 'sandstone' }); b.box(-0.6, 2.7, -6.7, 5, 3.9, -2.5, { mat: 'roof', tint: tile, taper: 1.7, clip: false, shot: false });
  b.crate(-1.9, 0, 6.2, 1.45, 0.1); b.crate(6.8, 0, 8.4, 1.7, -0.05); b.crate(6.8, 1.7, 8.4, 1.25, 0.25); b.crate(-2.8, 0, -17.8, 1.7, 0.05); b.crate(-1.2, 0, -18.3, 1.25, 0.25); b.crate(7, 0, -13.4, 1.45, 0.1); b.barrel(7.2, -1.6, 0x7a4a2c);
  const top = 1.25; cell(22, 16, 24, 24, -0.5, top); b.ramp(X(22), Z(24), X(24), Z(27.5), 0, top, 'z-', { mat: 'sandstone' });
  for (const [r0, r1] of [[18.4, 20.4], [21.6, 23.6]]) b.box(X(24) - 0.28, top, Z(r0), X(24), top + 0.85, Z(r1), { mat: 'sandstone' });
  cell(15, 15, 22, 18, -0.5, top); b.stairs(X(13), Z(15), X(15), Z(18), 0, top, 'x+', { mat: 'sandstone' }); cover(17, 15, 20, 18, 4.3);
  b.crate(X(16.2), top, Z(17.4), 1.25, 0.1); b.box(X(21) + 1.7, top, Z(16) - 0.3, X(24), top + 0.95, Z(16), { mat: 'sandstone' });
  // janela: sala da defesa um metro e pouco acima do meio
  cell(21, 11, 24, 14, -0.5, top); b.stairs(X(21), Z(9), X(24), Z(11), 0, top, 'z+', { mat: 'sandstone' }); cover(21, 10, 24, 14, 4.2, 0xf7efe0);
  b.box(X(24) - 0.35, top, Z(11), X(24), 2.15, Z(14), { mat: 'plaster', tint: 0xf7efe0 }); b.box(X(24) - 0.35, 3.5, Z(11), X(24), 4.2, Z(14), { mat: 'plaster', tint: 0xf7efe0 }); b.box(X(24) - 0.35, -0.5, Z(9), X(24), 6.2, Z(11), { mat: 'plaster', tint: 0xf7efe0 });
  cover(27, 9, 30, 10.5, 3.2);

  // --- travessa: meio, rua da defesa e adro
  cover(32, 16, 35, 19, 3); b.crate(X(34.4), 0, Z(9.4), 1.45, 0.1); b.crate(X(30.6), 0, Z(21.3), 1.45, 0.05); b.barrel(X(32.4), Z(20.6), 0x2f6f5a);
  // --- sobrado: escada, corredor no andar de cima e sacada para o adro
  cell(38, 14, 41, 32, -0.5, top); b.stairs(X(38), Z(32), X(41), Z(34), 0, top, 'z-', { mat: 'wood' }); cover(38, 17, 41, 36, 4.2, 0x9fc0cc);
  b.box(X(38), top, Z(14), X(39.4), top + 0.95, Z(14) + 0.25, { mat: 'wood' }); b.crate(X(38.5), top, Z(16.2), 1.25, 0.08); b.crate(X(40.5), top, Z(25), 1.25, 0.1); b.crate(X(38.4), top, Z(29.4), 1.25, -0.1);
  // --- longa: portão estreito, trecho aberto e coberturas
  cover(44, 28, 47, 31, 3.1); b.crate(X(43.6), 0, Z(21), 1.7, 0.06); b.crate(X(43.6), 1.7, Z(21), 1.25, 0.2); b.crate(X(49.3), 0, Z(18.6), 1.7, 0.1); b.crate(X(49.4), 0, Z(26.4), 1.45); b.block(X(46.6), 0, Z(16.4), 3.4, 1.15, 0.8, { mat: 'sandstone' }); b.barrel(X(43.4), Z(26.6), 0x7a4a2c);
  b.crate(X(43.7), 0, Z(33), 1.45, 0.1); b.crate(X(36), 0, Z(40.3), 1.7, 0.05); b.crate(X(36), 1.7, Z(40.3), 1.25, -0.1);
  // --- beco do B e o porão que o liga ao meio
  cover(6, 16, 9, 21, 3); cover(10, 29, 22, 31, 2.9, 0xe39a72); b.crate(X(3.7), 0, Z(24.6), 1.7, 0.08); b.crate(X(8.2), 0, Z(32.4), 1.45, 0.15); b.crate(X(3.6), 0, Z(31.6), 1.45, 0.05); b.barrel(X(8.6), Z(23.2), 0x2f6f5a); b.crate(X(10.6), 0, Z(36.4), 1.45, 0.2); b.block(X(5.4), 0, Z(28), 3, 1.15, 0.8, { mat: 'sandstone' });
  // --- bases
  cover(16, 4, 18, 7, 3.3); b.crate(X(22), 0, Z(4), 1.7, 0.1); b.crate(X(29.6), 0, Z(3.7), 1.7); b.crate(X(31.6), 0, Z(4.5), 1.25, 0.2); b.crate(X(20.2), 0, Z(42.6), 1.7, 0.08); b.crate(X(31.6), 0, Z(42.8), 1.7, -0.1); b.crate(X(31.6), 1.7, Z(42.8), 1.25, 0.2); b.crate(X(14), 0, Z(37.6), 1.45, 0.1);

  facades(b, R, 'ac', 0x2f6f5a, 3.9, 0xc4553a); facades(b, R, 'bd', 0x2f5f8a, 3.9, 0xd9a126); facades(b, R, 'e', 0x8a4a32, 3.9, 0x2f7f7a);
  b.props = b.props.filter((p) => !['window', 'door', 'awning'].includes(p.type) || !blocked(b, p.x, p.y, p.z, p.rot));
  for (const [c, r] of [[36.6, 4.4], [14.3, 13.6], [29.7, 29.4], [48.6, 22.5], [21, 36.6], [7.6, 38.6]]) b.prop('lamp', X(c), 0, Z(r), 0, 1);
  for (const [c, r] of [[47.6, 13.6], [4, 13.4], [27.4, 42.6]]) { b.cyl(X(c), 0, Z(r), 0.25, 3, { mat: 'wood', sides: 8 }); b.prop('tree', X(c), 0, Z(r)); }

  // placas de estêncil: apontam o caminho dos pontos, como nos mapas do CS
  for (const [x, y, z, rot, text, seta, k] of [[19.44, 2.3, 32.6, -Math.PI / 2, 'A', 0, 1.1], [30, 2.3, 28, 0, 'A', 1, 1], [-38, 2.3, 32.6, Math.PI / 2, 'B', 1, 1], [8, 2.4, 0.6, -Math.PI / 2, 'A', 1, 1], [-8, 3.1, -4.4, Math.PI / 2, 'B', 1, 1], [46, 2.6, -21.5, -Math.PI / 2, 'A', 0, 1.9], [-46, 2.6, -21.6, Math.PI / 2, 'B', 0, 1.9], [4.6, 2.3, -40, 0, 'A', 1, 1], [-4.6, 2.3, -40, 0, 'B', -1, 1]] as const) b.prop('sign', x, y, z, rot, k, { text, color: seta });
  // bandeirinhas
  for (const [x0, y0, z0, x1, z1] of [[-8, 5.6, 14, 8, 11], [-8, 5.8, -10, 8, -13], [22, 5.6, -18, 46, -24], [-46, 5.6, -18, -24, -23], [34, 5.4, 8, 48, 5], [-13, 5.6, 30, 14, 33], [-46, 5.4, 10, -34, 7]]) b.prop('cable', x0, y0, z0, 0, 1, { to: v3(x1, y0 + 0.1, z1) });

  const line = (z: number, xs: number[], yaw: number): Spawn[] => xs.map((x) => ({ x, y: 0, z, yaw }));
  const T = [...line(Z(41), [-6, -3, 0, 3, 6], 0), ...line(Z(42.4), [-4.5, -1.5, 5.5], 0)], C = [...line(Z(5.6), [-6, -3, 0, 3, 6], Math.PI), ...line(Z(4.2), [-3.5, 0.5, 4], Math.PI)];
  const dm: Spawn[] = [[23, 5, 3.1], [29, 6, 3.1], [46, 4, 2.6], [38, 9, -1.6], [4.6, 4.2, -2.4], [12, 9, 1.6], [28, 24, 0], [25, 13, 3.1], [33, 11, 3.1], [33, 20, 0], [47, 20, 3.1], [45, 35, 0], [38, 38.5, 1.6], [25, 38, 0], [16, 39, 1.6], [8.6, 35, 0], [6, 26, 0], [7, 18, 3.1], [15, 29.9, 1.6], [48, 9, 1.6]].map(([c, r, yaw]) => ({ x: X(c + 0.5), y: 0, z: Z(r + 0.5), yaw }));
  const places: Place[] = Object.entries(STREETS).flatMap(([name, l]) => l.map(([c0, r0, c1, r1]) => ({ name, x0: X(c0), z0: Z(r0), x1: X(c1 + 1), z1: Z(r1 + 1) })));
  return {
    id: 'ladeira', name: 'Ladeira', place: 'Centro colonial', blurb: 'Longa e sobrado para o A, beco para o B, e o meio que abre os dois.', kind: 'bomba',
    theme: { ...day, sunDir: v3(-0.42, 0.78, 0.46), sun: 0xffeccb, zenith: 0x3b83cf, horizon: 0xe8e6da, haze: 0xf6e6c6, fog: 0xe7dfcd, fogNear: 60, fogFar: 190, ground: 0xb9a384 },
    solids: b.solids, ladders: b.ladders, props: b.props, spawns: [T, C], bombSpawns: [T, C], dmSpawns: free(b, dm), places,
    sites: [{ ...site(R, 'A', 40, 6, 46, 12), y: 0.4, x0: 28, x1: 42, z0: -34, z1: -21 }, site(R, 'B', 4, 5, 11, 11)], bounds: [X(1), Z(1), X(W - 1), Z(H - 1)],
  };
}

/** Enfeite de fachada que ficaria atravessado por uma peça colocada depois. */
function blocked(b: MapBuilder, x: number, y: number, z: number, rot: number): boolean {
  const px = x + Math.sin(rot) * 0.25, pz = z + Math.cos(rot) * 0.25, h = y || 1.2, inside = (q: { x: number; y: number; z: number }[], a: number, c: number) => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; for (const v of q) { x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); } return a > x0 && a < x1 && c > z0 && c < z1 && h + 0.8 > y0 && h - 0.8 < y1; };
  const sx = Math.cos(rot) * 0.8, sz = -Math.sin(rot) * 0.8; return b.solids.some((s) => inside(s.verts, px, pz) || inside(s.verts, px + sx, pz + sz) || inside(s.verts, px - sx, pz - sz));
}
