import { v3 } from '../math.ts';
import { HULL, STAND_H } from '../constants.ts';
import { World } from '../world.ts';
import { MapBuilder, type GameMap, type Site, type Spawn, type Theme } from './builder.ts';

export const CELL = 2;
/** Lê as marcas da planta. s: mata-mata, T/C: ataque e defesa, k/K: caixa simples e pilha, B: barril, Y/L: palmeira e poste. */
function marks(b: MapBuilder, rows: string[], tint: number): { dm: Spawn[]; T: Spawn[]; C: Spawn[] } {
  const W = rows[0].length, H = rows.length, at = (c: number, r: number): [number, number] => [(c + 0.5 - W / 2) * CELL, (r + 0.5 - H / 2) * CELL], out = { dm: [] as Spawn[], T: [] as Spawn[], C: [] as Spawn[] };
  const open = (c: number, r: number) => '.sTCkBYL'.includes(rows[r]?.[c] ?? '#'), low = (c: number, r: number) => '.sTCB'.includes(rows[r]?.[c] ?? '#');
  // olha para o lado com mais espaço livre, para ninguém nascer de cara na parede
  const face = (c: number, r: number): number => {
    let best = 0, yaw = 0;
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, dx = -Math.round(Math.sin(a)), dz = -Math.round(Math.cos(a)); let n = 0; while (low(c + dx * (n + 1), r + dz * (n + 1))) n++; const d = n * Math.hypot(dx, dz); if (d > best + 0.1) { best = d; yaw = a; } }
    return yaw;
  };
  rows.forEach((row, r) => {
    if (row.length !== W) throw new Error(`linha ${r} com ${row.length} colunas, esperado ${W}`);
    [...row].forEach((ch, c) => {
      const [x, z] = at(c, r);
      if (ch === 's' || ch === 'T' || ch === 'C') (ch === 's' ? out.dm : out[ch]).push({ x, y: 0, z, yaw: face(c, r) });
      else if (ch === 'k') { b.crate(x, 0, z, 1.45, ((c * 7 + r * 3) % 5) * 0.08 - 0.16); if ((c + r) % 2 && open(c + 1, r)) b.crate(x + 1.4, 0, z + 0.2, 0.95, 0.3); }
      else if (ch === 'K') { b.crate(x, 0, z, 1.7, 0.1); b.crate(x, 1.7, z, 1.3, -0.2); }
      else if (ch === 'B') { b.barrel(x - 0.35, z, tint); b.barrel(x + 0.35, z + 0.25, tint); }
      else if (ch === 'Y') b.prop('palm', x, 0, z, 0, 1);
      else if (ch === 'L') b.prop('lamp', x, 0, z, 0, 1);
    });
  });
  // completa com pontos espalhados: 12 jogadores precisam de sobra para nascer longe uns dos outros
  rows.forEach((row, r) => [...row].forEach((_, c) => {
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if (!low(c + i, r + j)) return;
    const [x, z] = at(c, r); if (out.dm.every((s) => Math.hypot(s.x - x, s.z - z) > 8.5)) out.dm.push({ x, y: 0, z, yaw: face(c, r) });
  }));
  return out;
}
/** Tira os nascimentos que caíram dentro de peças colocadas à mão. */
export function free(b: MapBuilder, list: Spawn[]): Spawn[] { const w = new World(b.solids); return list.filter((s) => { const c = v3(s.x, 0.02 + STAND_H / 2, s.z); return !w.sweep(c, c, HULL * 1.4, STAND_H / 2, HULL * 1.4).startSolid; }); }
/** Janelas e portas nas fachadas das letras dadas, só enfeite. */
export function facades(b: MapBuilder, rows: string[], letters: string, color: number, y = 2.7, awn = 0): void {
  const W = rows[0].length, H = rows.length, solid = (c: number, r: number) => /[#a-e]/.test(rows[r]?.[c] ?? '#');
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (letters.includes(rows[r][c])) for (const [dx, dz, rot] of [[0, 1, 0], [0, -1, Math.PI], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]] as const) {
    if (solid(c + dx, r + dz) || (c * 5 + r * 3) % 4 > 1) continue;
    const x = (c + 0.5 - W / 2 + dx * 0.5) * CELL, z = (r + 0.5 - H / 2 + dz * 0.5) * CELL, door = (c * 3 + r * 7) % 9 === 0;
    b.prop(door ? 'door' : 'window', x, door ? 0 : y, z, rot, 1, { color });
    if (door && awn && dx) b.prop('awning', x, 2.85, z, dx > 0 ? 0 : Math.PI, 1, { color: awn });
  }
}
/** Retângulo de células (coluna, linha), inclusive, em metros. */
export const site = (rows: string[], name: 'A' | 'B', c0: number, r0: number, c1: number, r1: number): Site =>
  ({ name, x0: (c0 - rows[0].length / 2) * CELL, z0: (r0 - rows.length / 2) * CELL, x1: (c1 + 1 - rows[0].length / 2) * CELL, z1: (r1 + 1 - rows.length / 2) * CELL, y: 0 });

const base = (rows: string[]): Pick<GameMap, 'kind' | 'bounds'> => { const x = rows[0].length - 2, z = rows.length - 2; return { kind: 'grande', bounds: [-x, -z, x, z] }; };
const floor = (rows: string[]): [number, number] => [rows[0].length * CELL / 2 + 4, rows.length * CELL / 2 + 4];

export function medina(day: Theme): GameMap {
  const R = [
    '##############################',
    '#s....K...bb...C....bb....s..#',
    '#.........bb........bb.......#',
    '#...k......s..CC..s....k..k..#',
    '#.............KK.............#',
    '#.........bb........bb.....k.#',
    '#k........bb........bb.......#',
    '#bb..aaabbbb..cccc..bbb..b...#',
    '#bb..aaabbbb..cccc..bbb..b...#',
    '#bb..aaab.......s........b..s#',
    '#.....aaa.k..............b...#',
    '#s....aaa.......dd....bbbb...#',
    '#.........s.....dd....bbbb.k.#',
    '#.....................bbbb...#',
    '#....kaaa..........k..bbbb...#',
    '#.....aaa...dd........bbbb...#',
    '#..aaaaaa...dd....bb..bbbb...#',
    '#..aaaaaaabb....bbbb........s#',
    '#..aaaaaaabb....bbbb.....k...#',
    '#s......k...........s........#',
    '#...........K..s..........k..#',
    '#.........bb........bb......s#',
    '#.........bb...TT...bb.......#',
    '#aaaaaaaaabb...T....bbbbbbbbb#',
    '#aaaaaaaaabb..s...s.bbbbbbbbb#',
    '##############################',
  ], b = new MapBuilder(), [fx, fz] = floor(R);
  b.box(-fx, -1, -fz, fx, 0, fz, { mat: 'sand' });
  b.plan(R, CELL, {
    '#': { h: 7.5, mat: 'sandbrick', cap: 'sandstone' }, a: { h: 5.4, mat: 'plaster', tint: 0xf2dcb8, cap: 'sandstone' }, b: { h: 6.2, mat: 'sandstone', cap: 'sandbrick' },
    c: { h: 4.6, mat: 'sandbrick', cap: 'sandstone' }, d: { h: 1.25, mat: 'sandstone', cap: 'sandbrick' },
  });
  const m = marks(b, R, 0x3f7f8c); facades(b, R, 'ab', 0x3d7f8a, 2.7, 0xc4553a); facades(b, R, '#', 0x3d7f8a, 4.7, 0xc4553a);
  // ponto A elevado, com rampa pelo lado da defesa
  b.box(20, -0.5, -24, 28, 0.9, -21, { mat: 'sandstone' }); b.ramp(16.5, -24, 20, -21, 0, 0.9, 'x+', { mat: 'sandstone' });
  for (const [x, z] of [[-26.5, 14.5], [12, 15], [26.8, -14.5]]) b.prop('palm', x, 0, z, 0, 1);
  return { id: 'medina', name: 'Medina', place: 'Cidade velha no deserto', blurb: 'Três rotas: corredor longo à direita, meio aberto e beco até o B.', ...base(R), theme: day, solids: b.solids, ladders: b.ladders, props: b.props,
    spawns: [m.T, m.C], bombSpawns: [m.T, m.C], dmSpawns: free(b, m.dm), sites: [site(R, 'A', 23, 1, 28, 5), site(R, 'B', 1, 1, 8, 5)] };
}

export function usina(day: Theme): GameMap {
  const R = [
    '################################',
    '#.......aaaa...........aa......#',
    '#.s.....aaaa.....s.....aa....s.#',
    '#...........................k..#',
    '#.L....................K.......#',
    '#...aa........k................#',
    '#...aa..bbbbbb..........bb.....#',
    '#.......bbbbbb...bbb....bb..bbb#',
    '#..k....bbbbbb...bbb....bb..bbb#',
    '#..K...............s....k......#',
    '#T.K.......................K..C#',
    '#T.....k....dd.............K..C#',
    '#T.K........dd....k........K..C#',
    '#..K......s...........s....K...#',
    '#.......bbbb...bbbbb.....bb..bb#',
    '#..k....bbbb...bbbbb.....bb..bb#',
    '#.......bbbb...bbbbb.....bb..bb#',
    '#...aa......................k..#',
    '#...aa.....k....K..............#',
    '#............s...............L.#',
    '#.s.....aaa........aa......s...#',
    '#.......aaa........aa..........#',
    '#.......aaa........aa..........#',
    '################################',
  ], b = new MapBuilder(), [fx, fz] = floor(R);
  b.box(-fx, -1, -fz, fx, 0, fz, { mat: 'asphalt' });
  b.plan(R, CELL, {
    '#': { h: 7, mat: 'concrete', cap: 'metal', capTint: 0xd9a126 }, a: { h: 5.2, mat: 'brick', cap: 'concrete' }, b: { h: 6, mat: 'concrete', tint: 0xd8dde0, cap: 'metal', capTint: 0x2f6f9f }, d: { h: 1.2, mat: 'concrete', tint: 0xf0c94a },
  });
  const m = marks(b, R, 0x2d62a8); facades(b, R, 'ab', 0x35505f, 3.1); facades(b, R, '#', 0x35505f, 4.6);
  b.container(-9, 0, -1.5, 'x', 0xc8472f); b.container(10, 0, 0.5, 'x', 0x2f6f9f); b.container(10, 2.62, 0.5, 'x', 0xe2e4e0); b.container(4, 0, 15, 'z', 0x3c8f6a); b.container(20, 0, -19.5, 'x', 0xd9a126); b.container(24, 0, 14, 'z', 0x7a8790);
  // plataforma de carga do ponto A
  b.box(4, -0.5, -22, 12, 0.9, -18.5, { mat: 'concrete', tint: 0xf0c94a }); b.ramp(0.5, -22, 4, -18.5, 0, 0.9, 'x+', { mat: 'concrete' });
  b.prop('crane', 20, 0, -56, 0, 1);
  return { id: 'usina', name: 'Usina', place: 'Complexo industrial', blurb: 'Pátios largos, galpões no meio e contêineres para segurar ângulo.', ...base(R),
    theme: { ...day, sunDir: v3(0.45, 0.62, 0.5), zenith: 0x5c93bd, horizon: 0xdfe8ea, haze: 0xe8ecea, fog: 0xd5dfe3, ground: 0x7d8387 }, solids: b.solids, ladders: b.ladders, props: b.props,
    spawns: [m.T, m.C], bombSpawns: [m.T, m.C], dmSpawns: free(b, m.dm), sites: [site(R, 'A', 15, 1, 22, 4), site(R, 'B', 11, 18, 18, 22)] };
}

export function orla(day: Theme): GameMap {
  const R = [
    '##############################',
    '#............bbbb............#',
    '#.s......k...bbbb.......s....#',
    '#...hh........CC.......hh....#',
    '#...hh........C........hh..k.#',
    '#............................#',
    '#....aaaaa.HHHHHHHH.aaaa.....#',
    '#....aaaaa..........aaaa..s..#',
    '#..k.aaaaa...p..p...aaaa.....#',
    '#............................#',
    '#.s..........................#',
    '#.......p............p.......#',
    '###..aaa..............aaa..###',
    '###..aaa..............aaa..###',
    '#.......p............p.......#',
    '#..........................s.#',
    '#...k......k........k........#',
    '#....aaaa....p..p....aaaaa...#',
    '#....aaaa............aaaaa..k#',
    '#.s..aaaa..HHHHHHHH..aaaaa...#',
    '#............................#',
    '#.......k............k.......#',
    '#...hh........TT.......hh....#',
    '#...hh..s....bbbb..s...hh..s.#',
    '#............bbbb............#',
    '##############################',
  ], b = new MapBuilder(), [fx, fz] = floor(R), teal = 0x3f9a94;
  b.box(-fx, -1, -fz, fx, 0, fz, { mat: 'tiles' });
  b.plan(R, CELL, {
    '#': { h: 6.5, mat: 'marble', cap: 'roof', capTint: teal }, a: { h: 5, mat: 'plaster', cap: 'roof', capTint: teal }, b: { h: 5.4, mat: 'marble', cap: 'roof', capTint: teal }, h: { h: 1.3, mat: 'hedge' }, H: { h: 2.5, mat: 'hedge' },
  });
  const m = marks(b, R, 0x3f7f8c); facades(b, R, 'ab', 0x3f9a94); facades(b, R, '#', 0x3f9a94, 4.3); m.T.push({ ...m.T[0], x: -3, z: 16.5 });
  R.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== 'p') return; const x = (c - 14.5) * CELL, z = (r - 12.5) * CELL; b.cyl(x, 0, z, 0.62, 0.35, { mat: 'marble', sides: 8 }); b.cyl(x, 0.35, z, 0.45, 3.9, { mat: 'marble' }); b.cyl(x, 4.25, z, 0.62, 0.3, { mat: 'marble', sides: 8 }); }));
  b.cyl(0, 0, 0, 2.3, 0.7, { mat: 'marble', sides: 16 }); b.cyl(0, 0.7, 0, 0.6, 1.7, { mat: 'marble', sides: 10 }); b.prop('fountain', 0, 0.7, 0);
  // coreto do ponto B
  b.box(20, -0.5, -9, 26, 0.6, -5, { mat: 'marble' }); b.ramp(17, -9, 20, -5, 0, 0.6, 'x+', { mat: 'marble' });
  for (const [x, z] of [[-26.5, -23], [26.5, 22.5], [-26.5, 9], [10, 20.5], [-10.5, -21]]) { b.cyl(x, 0, z, 0.25, 3, { mat: 'wood', sides: 8 }); b.prop('tree', x, 0, z); }
  return { id: 'orla', name: 'Orla', place: 'Centro histórico à beira-mar', blurb: 'Praça central com fonte, colunas e ruas largas em volta.', ...base(R),
    theme: { ...day, sunDir: v3(0.5, 0.8, -0.3), zenith: 0x2f7fd0, horizon: 0xdff0f4, haze: 0xf2f4ea, fog: 0xdcebee, ground: 0xcfc6b4 }, solids: b.solids, ladders: b.ladders, props: b.props,
    spawns: [m.T, m.C], bombSpawns: [m.T, m.C], dmSpawns: free(b, m.dm), sites: [site(R, 'A', 1, 1, 9, 4), site(R, 'B', 23, 7, 28, 11)] };
}
