import { v3 } from '../math.ts';
import type { MatId } from '../materials.ts';
import { medina, orla, usina } from './big.ts';
import { azulejo } from './azulejo.ts';
import { cais } from './cais.ts';
import { prison } from './prison.ts';
import { hangar } from './hangar.ts';
import { mirage } from './mirage.ts';
import { duna } from './duna.ts';
import { reator } from './reator.ts';
import { toscana } from './toscana.ts';
import { ladeira } from './ladeira.ts';
import { MapBuilder, type GameMap, type Spawn, type Theme } from './builder.ts';

const flip = (s: Spawn): Spawn => ({ x: -s.x, y: s.y, z: -s.z, yaw: s.yaw + Math.PI });
const sp = (x: number, z: number, yaw: number): Spawn => ({ x, y: 0, z, yaw });

const DAY: Theme = {
  sunDir: v3(-0.5, 0.75, 0.42), sun: 0xfff0d2, sunI: 3, sky: 0xbfdcff, ground: 0xb89f78, ambI: 1.1,
  zenith: 0x3f86cf, horizon: 0xe9e2cf, haze: 0xf3e3c2, fog: 0xe6dcc6, fogNear: 45, fogFar: 150, clouds: 0.35, exposure: 1,
};

/**
 * Regra dos mapas 1v1, a mesma de aim_map e aim_redline: pátio aberto, nascimentos frente a frente nas pontas,
 * uma cobertura inteira logo adiante, caixas de alturas diferentes alinhadas dos dois lados e nada de corredor.
 * `four` repete cada peça nos quatro cantos: os dois lados, e as duas laterais, são idênticos.
 */
const four = (fn: (sx: number, sz: number) => void): void => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) fn(sx, sz); };
const two = (fn: (sx: number) => void): void => { fn(-1); fn(1); };
/** Muro em volta da área livre [-x, x] por [-z, z]. */
function ring(b: MapBuilder, x: number, z: number, h: number, mat: MatId, cap?: MatId, capTint?: number): void {
  for (const [x0, z0, x1, z1] of [[-x - 1, -z - 1, x + 1, -z], [-x - 1, z, x + 1, z + 1], [-x - 1, -z, -x, z], [x, -z, x + 1, z]]) {
    b.box(x0, -0.5, z0, x1, h, z1, { mat }); if (cap) b.box(x0 - 0.12, h, z0 - 0.12, x1 + 0.12, h + 0.25, z1 + 0.12, { mat: cap, tint: capTint, clip: false, shot: false });
  }
}
const duelSpawns = (x: number): [Spawn[], Spawn[]] => { const s = [sp(-x, 0, -Math.PI / 2), sp(-x, 1.1, -Math.PI / 2), sp(-x, -1.1, -Math.PI / 2)]; return [s, s.map(flip)]; };
const corners = (x: number, z: number): Spawn[] => [sp(-x, -z, -2.2), sp(x, z, 0.95), sp(-x, z, -0.95), sp(x, -z, 2.2)];

function poeira(): GameMap {
  const b = new MapBuilder();
  b.box(-30, -1, -24, 30, 0, 24, { mat: 'sand' }); ring(b, 19, 12, 3.6, 'sandbrick', 'sandstone');
  two((sx) => {
    // cobertura do nascimento: duas caixas de largura, duas de altura
    for (const z of [-0.85, 0.85]) { b.crate(sx * 12.5, 0, z, 1.7); b.crate(sx * 12.5, 1.7, z, 1.3, z * 0.12); }
    b.block(sx * 5.2, 0, 0, 0.8, 1.2, 3.4, { mat: 'sandstone' });
    // passarela lateral com rampa nas duas pontas
    b.box(-4, -0.5, sx > 0 ? 9.4 : -12, 4, 1.25, sx > 0 ? 12 : -9.4, { mat: 'sandstone' });
    for (const k of [-1, 1]) b.ramp(k < 0 ? -8 : 4, sx > 0 ? 9.4 : -12, k < 0 ? -4 : 8, sx > 0 ? 12 : -9.4, 0, 1.25, k < 0 ? 'x+' : 'x-', { mat: 'sandstone' });
    b.crate(0, 1.25, sx * 10.7, 1.25);
  });
  four((sx, sz) => { b.crate(sx * 8.6, 0, sz * 4.9, 1.6); b.crate(sx * 8.6, 0, sz * 6.4, 1.2, 0.12); b.crate(sx * 13.5, 0, sz * 8.4, 1.6, 0.05); b.barrel(sx * 14.9, sz * 8.6, 0x3f7f8c); });
  two((sz) => b.crate(0, 0, sz * 4.4, 1.6, 0.12));
  // casario do lado de fora: dá fundo ao mapa sem fechar a arena
  for (const [x, z, w, d, h, t] of [[-14, -18, 9, 7, 7, 0xf2dcb8], [-3, -19, 8, 8, 5.4, 0xffffff], [10, -18, 11, 7, 6.6, 0xead0a6], [-9, 18.5, 12, 8, 5.8, 0xead0a6], [6, 18, 9, 7, 7.4, 0xf2dcb8], [-26, 2, 7, 13, 6.4, 0xf2dcb8], [26, -3, 7, 13, 6.4, 0xead0a6]]) { b.block(x, 0, z, w, h, d, { mat: 'plaster', tint: t }); b.block(x, h, z, w + 0.4, 0.35, d + 0.4, { mat: 'sandstone' }); }
  for (const [x, z] of [[-21.5, -9], [21.5, 9], [16.5, 15], [-17, 14.6], [17.5, -15]]) b.prop('palm', x, 0, z, 0, 1);
  const s = duelSpawns(17);
  return {
    id: 'poeira', name: 'Poeira', place: 'Pátio no deserto', blurb: 'Caixas alinhadas, meio aberto e passarela dos dois lados.', kind: 'duelo', theme: DAY,
    solids: b.solids, ladders: b.ladders, props: b.props, spawns: s, bombSpawns: s, dmSpawns: [s[0][0], s[1][0], ...corners(17.4, 10.4)], sites: [], bounds: [-19, -12, 19, 12],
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
    id: 'porto', name: 'Porto', place: 'Terminal de carga', blurb: 'Contêineres, quinas fechadas e duelos de meia distância.', kind: 'duelo',
    theme: { ...DAY, sunDir: v3(0.45, 0.6, 0.5), zenith: 0x5c93bd, horizon: 0xdfe8ea, haze: 0xe8ecea, fog: 0xd5dfe3, ground: 0x7d8387 },
    solids: b.solids, ladders: b.ladders, props: b.props, spawns: [s, s.map(flip)], bombSpawns: [s, s.map(flip)],
    dmSpawns: [...s, ...s.map(flip), sp(-17, -14, -2), sp(17, 14, 1), sp(-15, 13, -1), sp(15, -13, 2)],
    sites: [], bounds: [-20, -16, 20, 16],
  };
}

function jardim(): GameMap {
  const b = new MapBuilder();
  b.box(-30, -1, -24, 30, 0, 24, { mat: 'grass' }); b.box(-19, -0.5, -12, 19, 0.004, 12, { mat: 'tiles' }); ring(b, 19, 12, 3.4, 'marble', 'roof', 0x3f9a94);
  b.cyl(0, 0, 0, 2.1, 0.7, { mat: 'marble', sides: 16 }); b.cyl(0, 0.7, 0, 0.5, 1.7, { mat: 'marble', sides: 10 }); b.prop('fountain', 0, 0.7, 0);
  two((sx) => { b.block(sx * 12.5, 0, 0, 1.2, 2.5, 3.6, { mat: 'hedge' }); b.block(sx * 12.5, 0, 0, 1.5, 0.35, 3.9, { mat: 'marble' }); b.block(0, 0, sx * 8.2, 3.2, 1.25, 0.9, { mat: 'hedge' }); });
  four((sx, sz) => {
    b.block(sx * 6.4, 0, sz * 4.2, 1, 1.25, 3, { mat: 'hedge' }); b.block(sx * 6.4, 0, sz * 4.2, 1.25, 0.3, 3.25, { mat: 'marble' });
    const x = sx * 9.6, z = sz * 8.2; b.cyl(x, 0, z, 0.62, 0.35, { mat: 'marble', sides: 8 }); b.cyl(x, 0.35, z, 0.46, 2.9, { mat: 'marble' }); b.cyl(x, 3.25, z, 0.62, 0.25, { mat: 'marble', sides: 8 });
    b.block(sx * 14.6, 0, sz * 7.4, 1.6, 1.25, 1.6, { mat: 'marble' }); b.block(sx * 14.6, 1.25, sz * 7.4, 1.2, 0.3, 1.2, { mat: 'hedge' });
    b.cyl(sx * 22.5, 0, sz * 9, 0.25, 3, { mat: 'wood', sides: 8 }); b.prop('tree', sx * 22.5, 0, sz * 9); b.cyl(sx * 7, 0, sz * 16, 0.25, 3, { mat: 'wood', sides: 8 }); b.prop('tree', sx * 7, 0, sz * 16);
  });
  for (const [x, z, w, d, h] of [[0, -21, 16, 7, 7], [0, 21, 16, 7, 7], [-27, 0, 6, 10, 6], [27, 0, 6, 10, 6]]) { b.block(x, 0, z, w, h, d, { mat: 'marble' }); b.block(x, h, z, w + 0.6, 0.5, d + 0.6, { mat: 'roof', tint: 0x3f9a94 }); }
  const s = duelSpawns(17);
  return {
    id: 'jardim', name: 'Jardim', place: 'Palácio à beira-mar', blurb: 'Pátio aberto, sebes baixas que a bala atravessa e a fonte no centro.', kind: 'duelo',
    theme: { ...DAY, sunDir: v3(0.5, 0.8, -0.3), zenith: 0x2f7fd0, horizon: 0xdff0f4, haze: 0xf2f4ea, fog: 0xdcebee, ground: 0xcfc6b4 },
    solids: b.solids, ladders: b.ladders, props: b.props, spawns: s, bombSpawns: s, dmSpawns: [s[0][0], s[1][0], ...corners(17.4, 10.4)], sites: [], bounds: [-19, -12, 19, 12],
  };
}

function ringue(): GameMap {
  const b = new MapBuilder(), line = (x0: number, z0: number, x1: number, z1: number, tint: number) => b.box(x0, 0, z0, x1, 0.012, z1, { mat: 'glow', tint, clip: false, shot: false });
  b.box(-20, -1, -14, 20, 0, 14, { mat: 'rubber', tint: 0xc3ccd5 }); ring(b, 17, 10, 3.6, 'panel');
  line(-0.12, -10, 0.12, 10, 0xd8372a);
  two((sx) => {
    const t = sx < 0 ? 0xd8603a : 0x2f7fb0, k = (x: number, z: number, w: number, h: number, d: number, c = t) => b.block(sx * x, 0, z, w, h, d, { mat: 'panel', tint: c });
    line(sx * 14.2 - 0.06, -10, sx * 14.2 + 0.06, 10, t); b.box(sx < 0 ? -17.01 : 16.98, 1.1, -10, sx < 0 ? -16.98 : 17.01, 1.5, 10, { mat: 'panel', tint: t, clip: false, shot: false });
    k(11.6, 0, 0.7, 2.4, 3.6);
    for (const sz of [-1, 1]) { k(11.6, sz * 6.4, 1.6, 1.25, 1.6); k(7.6, sz * 3.6, 1.6, 1.6, 1.6); k(7.6, sz * 8.4, 1, 2.4, 1); k(3.8, sz * 6.2, 1.25, 1.25, 1.25, 0xf0c419); }
    k(4.4, 0, 0.7, 1.2, 2.6);
  });
  const s = duelSpawns(15.4);
  return {
    id: 'ringue', name: 'Ringue', place: 'Arena de treino', blurb: 'Linha vermelha no meio e caixas iguais dos dois lados: pura mira.', kind: 'duelo',
    theme: { ...DAY, sunDir: v3(-0.3, 0.85, 0.35), ground: 0xaab4bf, horizon: 0xe9eef2, fog: 0xe4eaee },
    solids: b.solids, ladders: b.ladders, props: b.props, spawns: s, bombSpawns: s, dmSpawns: [s[0][0], s[1][0], ...corners(15.6, 8.6)], sites: [], bounds: [-17, -10, 17, 10],
  };
}

/** Salão de treino: você fica no centro, com os painéis às costas e os alvos em até 240 graus. */
function treino(): GameMap {
  const b = new MapBuilder();
  b.box(-36, -1, -36, 36, 0, 36, { mat: 'rubber', tint: 0xcfd6dc });
  for (const [x0, z0, x1, z1] of [[-34, -34, 34, -33], [-34, 33, 34, 34], [-34, -33, -33, 33], [33, -33, 34, 33]]) { b.box(x0, -0.5, z0, x1, 7, z1, { mat: 'panel' }); b.box(x0, 1.2, z0 - 0.02, x1, 1.6, z1 + 0.02, { mat: 'panel', tint: 0xf0c419, clip: false, shot: false }); }
  // degraus largos: os alvos do fundo aparecem por cima dos da frente
  for (const [r, h] of [[16, 0.35], [22, 0.9], [28, 1.5]]) for (const [x0, z0, x1, z1] of [[-33, -33, 33, -r], [-33, -r, -r, 33], [r, -r, 33, 33]]) b.box(x0, -0.5, z0, x1, h, z1, { mat: 'rubber', tint: h > 1 ? 0x9fb0bd : h > 0.5 ? 0xb3c1cc : 0xc2cdd6 });
  // posto do jogador: mureta baixa; a barreira invisível impede sair, mas não segura bala
  for (const [x0, z0, x1, z1] of [[-5.8, -3, 5.8, -2.8], [-5.8, -3, -5.6, 4], [5.6, -3, 5.8, 4]]) { b.box(x0, 0, z0, x1, 0.75, z1, { mat: 'panel', tint: 0xf0c419 }); b.box(x0, 0.75, z0, x1, 6, z1, { visible: false, shot: false }); }
  b.box(-5.8, -0.5, 4, 5.8, 4, 4.5, { mat: 'panel', tint: 0x2b3238 });
  const s = [sp(0, 0, 0)], t = [sp(0, -12, Math.PI)];
  return {
    id: 'treino', name: 'Sala de treino', place: 'Treino de mira', blurb: 'Alvos sem parar e painéis para ajustar tudo sem sair do jogo.', kind: 'treino',
    theme: { ...DAY, sunDir: v3(-0.35, 0.85, 0.4), ground: 0xaab4bf, horizon: 0xe9eef2, fog: 0xe4eaee, clouds: 0.2 },
    solids: b.solids, ladders: b.ladders, props: b.props, spawns: [s, t], bombSpawns: [s, t], dmSpawns: s, sites: [], bounds: [-33, -33, 33, 33],
  };
}

const makers = { mirage: () => mirage(DAY), prison: () => prison(DAY), hangar: () => hangar(DAY), duna: () => duna(DAY), toscana: () => toscana(DAY), reator: () => reator(DAY), azulejo: () => azulejo(DAY), cais: () => cais(DAY), poeira, porto, jardim, ringue, medina: () => medina(DAY), usina: () => usina(DAY), orla: () => orla(DAY), ladeira: () => ladeira(DAY), treino };
export type MapId = keyof typeof makers;
export type MapKind = GameMap['kind'] | 'todos';
/** Mapas de cada tipo; o modo diz qual tipo usa. */
export const MAPS: Record<MapKind, MapId[]> = { duelo: ['poeira', 'porto', 'jardim', 'ringue'], grande: ['duna', 'toscana', 'reator', 'medina', 'usina', 'orla'], tdm: ['hangar', 'duna', 'toscana', 'reator', 'medina', 'usina', 'orla'], bomba: ['mirage', 'prison', 'duna', 'toscana', 'reator', 'azulejo', 'cais', 'ladeira', 'medina', 'usina', 'orla'], treino: ['treino'], todos: ['mirage', 'prison', 'hangar', 'duna', 'toscana', 'reator', 'azulejo', 'cais', 'ladeira', 'medina', 'usina', 'orla', 'poeira', 'porto', 'jardim', 'ringue'] };
export const MAP_IDS: MapId[] = [...new Set(Object.values(MAPS).flat())];
const cache = new Map<string, GameMap>();
export function getMap(id: string): GameMap {
  if (!Object.hasOwn(makers, id)) throw new Error(`mapa desconhecido: ${id}`);
  let m = cache.get(id);
  if (!m) cache.set(id, (m = makers[id as MapId]()));
  return m;
}
