import { v3 } from '../math.ts';
import { MapBuilder, type GameMap, type Spawn, type Theme } from './builder.ts';

const flip = (s: Spawn): Spawn => ({ x: -s.x, y: s.y, z: -s.z, yaw: s.yaw + Math.PI });
const sp = (x: number, z: number, yaw: number): Spawn => ({ x, y: 0, z, yaw });
/** Completa a planta com a metade de baixo girada 180°: os dois lados ficam idênticos. */
export const mirror = (half: string[]): string[] => [...half, ...[...half].reverse().map((r) => [...r].reverse().join(''))];

const DAY: Theme = {
  sunDir: v3(-0.5, 0.75, 0.42), sun: 0xfff0d2, sunI: 3, sky: 0xbfdcff, ground: 0xb89f78, ambI: 1.1,
  zenith: 0x3f86cf, horizon: 0xe9e2cf, haze: 0xf3e3c2, fog: 0xe6dcc6, fogNear: 45, fogFar: 150, clouds: 0.35, exposure: 1,
};

function poeira(): GameMap {
  const b = new MapBuilder();
  b.box(-28, -1, -24, 28, 0, 24, { mat: 'sand' });
  b.plan(mirror([
    '########################',
    '#.......aa.............#',
    '#.......aa.............#',
    '#......................#',
    '#..........aa..........#',
    '#.......bbbbbbb....a...#',
    '#.......b........ccc...#',
    '##..bbbbb........ccc...#',
    '#...bbbb...........c...#',
    '#...bbbb...............#',
  ]), 2, {
    '#': { h: 7, mat: 'sandbrick', cap: 'sandstone' }, a: { h: 4.5, mat: 'sandstone', cap: 'sandbrick' },
    b: { h: 6, mat: 'plaster', tint: 0xf2dcb8, cap: 'sandstone' }, c: { h: 5.2, mat: 'sandbrick', cap: 'sandstone' },
  });
  // pilha central: tapa a diagonal entre os dois nascimentos
  b.crate(0, 0, 0, 1.7, 0.2); b.crate(0, 1.7, 0, 1.3, 0.2);
  b.twice((m) => {
    const c = (x: number, y: number, z: number, s = 1.25, r = 0) => { const [a, d] = m(x, z); b.crate(a, y, d, s, r); };
    c(-18, 0, -13, 1.4); c(-16.6, 0, -13, 1.25, 0.1); c(-18, 1.4, -13, 1.1, 0.3); c(-10, 0, -8); c(-21, 0, 1, 1.4); c(-6, 0, 7.4); c(-2, 0, 15.5, 1.4);
    const [x, z] = m(-12, -16.5); b.barrel(x, z, 0x3f7f8c);
    const [px, pz] = m(-21, 8); b.prop('palm', px, 0, pz, px, 1);
    const [lx, lz] = m(-7.9, -3); b.prop('awning', lx, 2.8, lz, x > 0 ? Math.PI : 0, 1, { color: 0xc4553a });
  });
  const s = [sp(-17, 15, -0.6), sp(-14, 16, -0.6), sp(-19, 13, -0.4)];
  return {
    id: 'poeira', name: 'Poeira', place: 'Vila no deserto', blurb: 'Três rotas, meio perigoso e corredores longos.', theme: DAY,
    solids: b.solids, ladders: b.ladders, props: b.props, spawns: [s, s.map(flip)], bombSpawns: [s, [sp(8.2, -7, 2.4), sp(5, -5, 2.4)]],
    dmSpawns: [...s, ...s.map(flip), sp(-19, -7, -2.6), sp(19, 7, 0.5), sp(-3, 7, 0), sp(3, -7, Math.PI)],
    sites: [{ name: 'A', x0: -21, z0: -17, x1: -12, z1: -9, y: 0 }, { name: 'B', x0: 12, z0: 9, x1: 21, z1: 17, y: 0 }], bounds: [-24, -20, 24, 20],
  };
}

function porto(): GameMap {
  const b = new MapBuilder();
  b.box(-24, -1, -20, 24, 0, 20, { mat: 'asphalt' });
  for (const [x0, z0, x1, z1] of [[-21, -17, 21, -16], [-21, 16, 21, 17], [-21, -16, -20, 16], [20, -16, 21, 16]]) b.box(x0, -0.5, z0, x1, 5, z1, { mat: 'concrete' });
  b.container(0, 0, 0, 'z', 0xc8472f); b.container(0, 2.62, 0, 'z', 0x2f6f9f);
  b.twice((m, f) => {
    const k = (x: number, z: number, along: 'x' | 'z', t: number, y = 0) => { const [a, d] = m(x, z); b.container(a, y, d, along, t); };
    k(-8, -7, 'x', f ? 0x3c8f6a : 0xd9a126); k(-9, 5, 'z', f ? 0xb8412f : 0x2f6f9f); k(-6, 11, 'x', 0x7a8790); k(-6, 11, 'x', 0xe2e4e0, 2.62); k(-13.5, 0, 'z', 0x7a8790);
    const [ex, ez] = m(-11.08, -7), s0 = f ? 1 : -1; b.ladder(ex, 0, ez, 2.6, s0, 0);
    const [x, z] = m(-4.5, 1); b.crate(x, 0, z, 1.3); const [x2, z2] = m(-2, -10); b.crate(x2, 0, z2, 1.3, 0.2);
    const [x3, z3] = m(-14, -12); b.crate(x3, 0, z3, 1.5); const [x4, z4] = m(3, -14); b.barrel(x4, z4, 0x2d62a8);
    const [lx, lz] = m(-19, -15); b.prop('lamp', lx, 0, lz, 0, 1);
  });
  b.prop('crane', 0, 0, -48, 0, 1);
  const s = [sp(-18, 0, -Math.PI / 2), sp(-18, 4, -Math.PI / 2), sp(-18, -4, -Math.PI / 2)];
  return {
    id: 'porto', name: 'Porto', place: 'Terminal de carga', blurb: 'Contêineres, quinas fechadas e duelos de meia distância.',
    theme: { ...DAY, sunDir: v3(0.45, 0.6, 0.5), zenith: 0x5c93bd, horizon: 0xdfe8ea, haze: 0xe8ecea, fog: 0xd5dfe3, ground: 0x7d8387 },
    solids: b.solids, ladders: b.ladders, props: b.props, spawns: [s, s.map(flip)], bombSpawns: [s, [sp(8, 0, Math.PI / 2), sp(10, 1.5, Math.PI / 2)]],
    dmSpawns: [...s, ...s.map(flip), sp(-17, -14, -2), sp(17, 14, 1), sp(-15, 13, -1), sp(15, -13, 2)],
    sites: [{ name: 'A', x0: -6, z0: -15.5, x1: 2, z1: -9, y: 0 }, { name: 'B', x0: -2, z0: 9, x1: 6, z1: 15.5, y: 0 }], bounds: [-20, -16, 20, 16],
  };
}

function jardim(): GameMap {
  const b = new MapBuilder();
  b.box(-26, -1, -26, 26, 0, 26, { mat: 'tiles' });
  b.plan(mirror([
    '######################',
    '#........aa..........#',
    '#........aa..........#',
    '#....................#',
    '#...hhh......bbbb....#',
    '#...h........bbbb....#',
    '#...h..hh............#',
    '#..........hh....aaa.#',
    '##.aaa...........aaa##',
    '#..aaa...............#',
    '#.......h............#',
  ]), 2, {
    '#': { h: 6, mat: 'marble', cap: 'roof', capTint: 0x3f9a94 }, a: { h: 5, mat: 'marble', cap: 'roof', capTint: 0x3f9a94 },
    b: { h: 4.4, mat: 'plaster', cap: 'roof', capTint: 0x3f9a94 }, h: { h: 1.35, mat: 'hedge' },
  });
  b.cyl(0, 0, 0, 2.1, 0.7, { mat: 'marble', sides: 16 }); b.cyl(0, 0.7, 0, 0.55, 1.7, { mat: 'marble', sides: 10 });
  b.prop('fountain', 0, 0.7, 0);
  b.twice((m) => {
    const [x, z] = m(-16, -16); b.block(x, 0, z, 1.6, 1.3, 1.6, { mat: 'marble' });
    const [tx, tz] = m(-18.6, -9); b.cyl(tx, 0, tz, 0.25, 3, { mat: 'wood', sides: 8 }); b.prop('tree', tx, 0, tz);
    const [cx, cz] = m(-6, 14); b.cyl(cx, 0, cz, 0.45, 4, { mat: 'marble' });
  });
  const s = [sp(-15, 17, -0.6), sp(-17, 15, -0.5), sp(-12, 18, -0.8)];
  return {
    id: 'jardim', name: 'Jardim', place: 'Palácio à beira-mar', blurb: 'Pátio aberto, sebes baixas e a fonte no centro.',
    theme: { ...DAY, sunDir: v3(0.5, 0.8, -0.3), zenith: 0x2f7fd0, horizon: 0xdff0f4, haze: 0xf2f4ea, fog: 0xdcebee, ground: 0xcfc6b4 },
    solids: b.solids, ladders: b.ladders, props: b.props, spawns: [s, s.map(flip)], bombSpawns: [s, [sp(8, -6, 2.4), sp(6, -8, 2.4)]],
    dmSpawns: [...s, ...s.map(flip), sp(-19, -17, -2.4), sp(19, 17, 0.8), sp(-18, 0, -1.6), sp(18, 0, 1.6)],
    sites: [{ name: 'A', x0: -19, z0: -19, x1: -7, z1: -14, y: 0 }, { name: 'B', x0: 7, z0: 14, x1: 19, z1: 19, y: 0 }], bounds: [-22, -22, 22, 22],
  };
}

function ringue(): GameMap {
  const b = new MapBuilder();
  b.box(-16, -1, -10, 16, 0, 10, { mat: 'rubber', tint: 0xb9c2cc });
  for (const [x0, z0, x1, z1] of [[-15, -9, 15, -8], [-15, 8, 15, 9], [-15, -8, -14, 8], [14, -8, 15, 8]]) b.box(x0, -0.5, z0, x1, 4, z1, { mat: 'panel' });
  b.block(0, 0, 0, 1.2, 2.3, 5, { mat: 'panel', tint: 0xf0c419 });
  b.twice((m, f) => {
    const t = f ? 0x2f7fb0 : 0xd8603a, k = (x: number, z: number, w: number, h: number, d: number) => { const [a, c] = m(x, z); b.block(a, 0, c, w, h, d, { mat: 'panel', tint: t }); };
    k(-10.5, 0, 0.6, 2.3, 3.4); k(-6, 4.8, 2.4, 1.1, 0.6); k(-5, -3.5, 0.6, 2.3, 2.4); k(-2.5, 6.6, 0.6, 2.3, 2.6); k(-9, -6, 1.2, 1.1, 1.2);
  });
  const s = [sp(-12.8, 0, -Math.PI / 2), sp(-12.8, 1, -Math.PI / 2), sp(-12.8, -1, -Math.PI / 2)];
  return {
    id: 'ringue', name: 'Ringue', place: 'Arena de treino', blurb: 'Pequeno e direto: o contato vem em segundos.',
    theme: { ...DAY, sunDir: v3(-0.3, 0.85, 0.35), ground: 0xaab4bf, horizon: 0xe9eef2, fog: 0xe4eaee },
    solids: b.solids, ladders: b.ladders, props: b.props, spawns: [s, s.map(flip)], bombSpawns: [s, s.map(flip)],
    dmSpawns: [...s.slice(0, 1), flip(s[0]), sp(-12.5, -6.5, -1.9), sp(12.5, 6.5, 1.2), sp(-12.5, 6.5, -1.2), sp(12.5, -6.5, 1.9)],
    sites: [{ name: 'A', x0: -4, z0: -7.8, x1: 4, z1: -3, y: 0 }, { name: 'B', x0: -4, z0: 3, x1: 4, z1: 7.8, y: 0 }], bounds: [-14, -8, 14, 8],
  };
}

const makers = { poeira, porto, jardim, ringue };
export type MapId = keyof typeof makers;
export const MAP_IDS = Object.keys(makers) as MapId[];
const cache = new Map<string, GameMap>();
export function getMap(id: string): GameMap {
  if (!Object.hasOwn(makers, id)) throw new Error(`mapa desconhecido: ${id}`);
  let m = cache.get(id);
  if (!m) cache.set(id, (m = makers[id as MapId]()));
  return m;
}
