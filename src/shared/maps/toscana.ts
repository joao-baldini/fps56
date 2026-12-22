import { v3 } from '../math.ts';
import type { GameMap, Theme } from './builder.ts';
import { Town } from './town.ts';

/**
 * Vila de colina. Segue a lógica do clássico italiano: uma ladeira em curva que sobe até o B, o meio que se abre em
 * longa e curta para o A, e o cortiço no andar de cima que cai na beira do fosso. Os pontos ficam longe um do outro,
 * então rodar custa caro. O ataque sai de baixo (0 m) e os dois pontos ficam em cima (2 m).
 */
export function toscana(day: Theme): GameMap {
  const trim = 0xe9dfc8, tile = 0xc8663f, green = 0x47664a, brown = 0x86543a, roof = { roof: 'roof', roofTint: tile, hip: true } as const;
  const t = new Town([-62, -52, 64, 48], {
    a: { mat: 'stucco', tint: 0xffe2a4, h: 6.6, trim, win: green, door: brown, awn: 0xb8452f, ...roof },
    b: { mat: 'stucco', tint: 0xf7bd96, h: 7.4, ceil: 'wood', trim, win: brown, door: green, awn: 0x4f7a56, ...roof },
    c: { mat: 'stucco', tint: 0xfff6e2, h: 6.2, trim, win: green, door: brown, awn: 0xd9a126, ...roof },
    d: { mat: 'brick', tint: 0xffe9da, h: 7, trim, win: 0xd8d0bd, door: brown, ...roof },
    e: { mat: 'stucco', tint: 0xf8cf7c, h: 7.8, trim, win: 0x6f8f8a, door: green, ...roof },
    m: { mat: 'sandstone', tint: 0xf6ead2, h: 6, trim, ...roof }, i: { mat: 'stucco', tint: 0xfffaf0, h: 10, trim, ...roof },
  }, ['a', 'b', 'c', 'e', 'd'], [10, 9]);
  const cob = { mat: 'cobble' } as const, pav = { mat: 'tiles', tint: 0xf4e6cd } as const, stone = { mat: 'sandstone', tint: 0xf6ead2 } as const, tr = { mat: 'sandstone', tint: trim } as const, plank = { mat: 'wood', tint: 0xd9b48c } as const, brick = { mat: 'brick', tint: 0xffe9da } as const;

  // --- ataque e meio
  t.open('Base TR', [-58, 6, -42, 28], 0, cob); t.open('Rua de baixo', [-42, 12, -28, 22], 0, { ...cob, y1: 1, dir: 'x+' });
  t.open('Esquina', [-28, 6, -14, 28], 1, cob);
  t.open('Meio', [-14, 8, 0, 16], 1, cob); t.open('Meio', [0, 8, 10, 16], 1, { ...cob, y1: 2, dir: 'x+' });
  t.open('Beco do meio', [-14, 21, 0, 26], 1, cob); t.open('Beco do meio', [0, 21, 10, 26], 1, { ...cob, y1: 2, dir: 'x+' });
  t.open('Topo do meio', [10, 4, 24, 26], 2, cob);
  // --- cortiço: andar de cima, só para quem ataca
  t.open('Pátio do cortiço', [-28, 28, -20, 38], 1, pav);
  t.open('Escada do cortiço', [-20, 31, -11, 37], 1, { ...plank, y1: 4, dir: 'x+', stairs: true, roof: 2.8, over: 'b' });
  t.open('Cortiço', [-11, 30, 26, 37], 4, { ...plank, roof: 2.8, over: 'b' });
  // --- A
  t.open('Longa', [24, 6, 30, 12], 2, cob); t.open('Curta', [24, 19, 30, 25], 2, cob);
  t.open('Ponto A', [30, 6, 52, 32], 2, pav); t.open('Beira do fosso', [31, 32, 38, 42], 2, pav);
  t.open('Fosso', [38, 32, 43, 42], 0.8, { ...cob, y1: 2, dir: 'x-' }); t.open('Fosso', [43, 32, 55, 42], 0.8, cob);
  t.open('Cemitério', [52, 10, 58, 24], 2, { mat: 'grass' });
  t.open('Sacada', [26, 30, 31, 37], 4, plank);
  // --- defesa
  t.open('Base CT', [42, -32, 58, -10], 2, cob); t.open('Biblioteca', [38, -10, 48, 6], 2, pav);
  t.open('Rua da defesa', [16, -22, 42, -12], 2, cob); t.open('Arco', [12, -14, 20, 4], 2, cob);
  t.open('Rua da igreja', [22, -38, 30, -22], 2, cob); t.open('Rua da igreja', [10, -38, 22, -31], 2, cob);
  // --- ladeira do B
  t.open('Ladeira', [-28, -8, -19, 6], 1, cob); t.open('Ladeira', [-25, -20, -15, -8], 1, { ...cob, y1: 2, dir: 'z-' }); t.open('Topo da ladeira', [-22, -27, -10, -20], 2, cob);
  t.open('Ponto B', [-20, -46, 10, -26], 2, pav);

  t.house([-16, -52, 8, -46], 'i', 9.6); t.house([24, 12, 30, 19], 'd', 7.2); t.house([-14, 16, 10, 21], 'a', 6.4); t.house([-14, 26, 26, 30], 'c', 7.6); t.house([-20, 37, 31, 44], 'e', 7.6); t.house([52, 24, 64, 32], 'm', 5); t.house([58, 4, 64, 24], 'm', 3.6); t.house([-10, -26, 14, -14], 'e', 7.4); t.house([52, -8, 64, 10], 'a', 7);
  t.raise();

  // --- passagens em arco
  const arch = (axis: 'x' | 'z', a0: number, a1: number, at: number, y: number, top: number, a: number, b: number, h = 3.4) => t.wall(axis, a0, a1, at, y, top, [{ a, b, h, arch: true }], { ...stone, thick: 1.1, trim: tr });
  arch('z', 12, 22, -28.4, 0.95, 6.4, 13.2, 20.8, 4); arch('x', 12, 20, -5, 2, 6.8, 13.6, 18.4, 3.8); arch('x', 38, 48, 5.2, 2, 6.4, 40.6, 45.4, 3.6); arch('z', -22, -12, 41.4, 2, 6.8, -19.2, -14.8, 3.6); arch('z', -38, -31, 10.4, 2, 6.2, -36.6, -32.8, 3.4); arch('z', 6, 12, 24.6, 2, 6, 7.2, 10.8, 3.2);
  // --- meio
  t.stack(-15.2, 7.4, 0.08); t.box1(-7.4, 14.9, 1.4, 0.1); t.low(3.4, 8.7, 2.8, 1.05, 0.9, stone); t.put('bush', 2.7, 8.7, 0, 0.7, { y: 2.3 }); t.put('bush', 4.1, 8.7, 0, 0.7, { y: 2.3 });
  t.cyl(17, 2, 11.6, 1.25, 0.95, { ...stone, sides: 14 }); t.put('well', 17, 11.6); t.box1(11.2, 24.8, 1.5, 0.08); t.wall('z', 7.4, 11.8, 20.8, 2, 4.7, [], { ...stone, thick: 0.7, trim: tr }); t.box1(22.1, 12.6, 1.35, 0.2); t.car(-5.6, 24.8, 'x', 0xd8d2c2); t.box1(8.8, 22, 1.4, 0.15); t.stack(11.2, 5.2, 0.1);
  // --- ladeira: carro na curva, lenha e sacos no alto
  t.car(-20.2, -1.6, 'z', 0x4f7f9a); t.sandbags(-13.2, -22.4, 'z', 2.8); t.stack(-20.9, -25.6, 0.06); t.box1(-27, 4.6, 1.5, 0.1); t.box1(-24, -17.4, 1.45, 0.05); t.low(-16.1, -12.6, 1, 1.1, 2.6, { mat: 'wood' }); t.drum(-27.3, -6.9, 0x7a5a3a);
  // --- B: chafariz no centro, sacos na saída, caixas nos cantos, pérgola da defesa
  t.cyl(-3.6, 2, -35.6, 2.1, 0.8, { mat: 'marble', sides: 16 }); t.cyl(-3.6, 2.8, -35.6, 0.5, 1.5, { mat: 'marble', sides: 10 }); t.prop('fountain', -3.6, 2.8, -35.6);
  t.stack(-10.8, -31.6, 0.08, [1.5, 0.2]); t.stack(-18.6, -44.4, 0.05); t.box1(-16.8, -44.8, 1.35, 0.2); t.box1(-18.8, -42.6, 1.45, -0.1); t.stack(2.6, -40.6, 0.12); t.box1(4.2, -40.2, 1.2, 0.3); t.box1(-1, -27.2, 1.6, 0.06); t.stack(0.8, -27.4, 0.1); t.low(-9.6, -41.6, 3, 1.1, 0.8, stone); t.sandbags(-15.7, -39.8, 'x', 2.4); t.low(3, -32.6, 0.8, 1.1, 2.6, stone); t.car(5.4, -28.2, 'x', 0xb8452f, true);
  for (const z of [-44.4, -39.6]) for (const x of [5.4, 9]) t.column(x, z, 3.1, stone, 0.6); t.box(4.8, 5.1, -45, 9.6, 5.25, -39, { mat: 'wood', shot: false, clip: false }); for (let z = -44.6; z < -39; z += 0.8) t.box(4.4, 5.25, z, 10, 5.4, z + 0.12, { mat: 'wood', clip: false, shot: false }); t.prop('vines', 7, 5.6, -39, 0, 1.4);
  // --- A: tonéis e caixas no centro, carroça, canteiro da biblioteca
  t.crate(41, 2, 17.4, 1.9, 0.05); t.crate(41, 3.9, 17.4, 1.4, 0.25); t.crate(39, 2, 17.8, 1.35, -0.1); t.cask(36, 22.8, 0.1); t.cask(37.2, 22.9, 0.02); t.cask(36.6, 22.85, 0.06, 3.08); t.cask(48.6, 13.2, Math.PI / 2); t.cask(48.6, 14.4, Math.PI / 2); t.box1(31.4, 14.4, 1.6, 0.05); t.stack(31.3, 16.4, 0.1); t.car(49.6, 24.6, 'z', 0x6d8f5a, true); t.low(44.4, 26.6, 3.2, 1.05, 0.9, stone); t.put('bush', 43.6, 26.6, 0, 0.7, { y: 3.05 }); t.put('bush', 45.2, 26.6, 0, 0.7, { y: 3.05 }); t.low(36.8, 8.6, 0.9, 1.15, 2.8, stone); t.box1(33.4, 30.6, 1.45, 0.12); t.stack(50.8, 30.6, 0.06);
  t.box1(32.2, 40.6, 1.5, 0.05); t.stack(53.6, 33.4, 0.1); t.low(47, 37.6, 0.8, 1.1, 3, stone); t.cask(53.8, 40.6, 0.1); t.cask(52.5, 40.7, 0);
  // mureta da sacada, com o vão por onde se pula
  t.box(26, 4, 36.7, 31, 5, 37, plank); t.box(30.75, 4, 33.4, 31, 5, 37, plank); t.box(26, 4, 30, 30, 5, 30.3, plank);
  for (const [x, z] of [[54, 12.6], [56.4, 12.8], [54.2, 16], [56.6, 16.4], [54, 20], [56.4, 20.4]]) { t.low(x, z, 0.75, 0.95, 0.22, { mat: 'marble' }); t.block(x, 2.95, z, 0.45, 0.2, 0.2, { mat: 'marble' }); } t.box(51.7, 2, 10, 52, 2.75, 14, stone); t.box(51.7, 2, 19.6, 52, 2.75, 24, stone);
  // --- cortiço: quartos com portas desencontradas
  t.wall('z', 30, 37, 0, 4, 6.8, [{ a: 31, b: 33.2, h: 2.4 }], { mat: 'plaster', tint: 0xf3dfba, thick: 0.4, trim: { mat: 'wood', tint: 0xb98a5c } }); t.wall('z', 30, 37, 12, 4, 6.8, [{ a: 33.6, b: 35.8, h: 2.4 }], { mat: 'plaster', tint: 0xf3dfba, thick: 0.4, trim: { mat: 'wood', tint: 0xb98a5c } }); t.wall('z', 30, 37, 25.8, 4, 6.8, [{ a: 31.6, b: 34.4, h: 2.4 }], { mat: 'plaster', tint: 0xf3dfba, thick: 0.5, trim: { mat: 'wood', tint: 0xb98a5c } });
  t.box1(-9.8, 36, 1.2, 0.1); t.box1(10.6, 31, 1.3, 0.05); t.low(6, 36.4, 2, 0.95, 0.9, { mat: 'wood', tint: 0xc09468 }); t.box1(20, 36.1, 1.35, 0.1); t.low(17, 30.6, 2.4, 1.9, 0.6, { mat: 'wood', tint: 0xa87b50 });
  for (const [x, z, r] of [[-6, 30, 0], [5, 30, 0], [18, 37, Math.PI], [-16, 31, 0]]) t.prop('walllamp', x, t.at(x, z + (r ? -0.4 : 0.4)) + 2.1, z, r);
  // --- defesa e bases
  t.car(55.8, -28.6, 'z', 0xd9a126, true); t.stack(43.4, -30.6, 0.1); t.box1(56.8, -11.4, 1.5, 0.05); t.stack(17.4, -20.8, 0.1); t.low(28.4, -13, 3, 1.05, 0.9, stone); t.box1(29, -36.8, 1.5, 0.06); t.box1(23, -24, 1.35, 0.15); t.box1(39.4, -2.6, 1.5, 0.1); t.low(46.9, -6, 0.9, 1.1, 3, stone);
  t.stack(-56.6, 26.6, 0.08); t.stack(-56.6, 7.4, 0.1); t.car(-45, 26.6, 'x', 0xb8452f); t.cask(-43.4, 7.4, 0.1); t.cask(-44.7, 7.4, 0.04); t.box1(-26.8, 36.6, 1.6, 0.1); t.box1(-15.2, 27, 1.4, 0.08); t.stall(-26.9, 23, 'z', 0xb8452f); t.stall(20, 5.2, 'x', 0x4f7a56); t.stall(50, -11.1, 'x', 0xd9a126); t.stall(-57, 17, 'z', 0x4f7a56);
  // --- igreja atrás do B, torre do relógio atrás do A
  t.box(-10, 9.6, -52, 2, 11.2, -46.1, { mat: 'stucco', tint: 0xfffaf0 }); t.prism([[-11, 11.2], [3, 11.2], [-4, 14.4]], 'x', -52, -46, { mat: 'stucco', tint: 0xfffaf0 }); t.box(4, 9, -52, 9.4, 19, -46.4, brick); t.box(3.6, 19, -52.4, 9.8, 19.5, -46, { ...tr }); for (const [x, z] of [[4.3, -51.7], [8.5, -51.7], [4.3, -47.3], [8.5, -47.3]]) t.box(x, 19.5, z, x + 0.7, 22, z + 0.7, brick); t.box(3.6, 22, -52.4, 9.8, 24.8, -46, { mat: 'roof', tint: tile, taper: 2.9 });
  t.box(-6, 2, -46.3, -2, 6.8, -45.9, { ...tr, clip: false, shot: false }); t.box(-5.4, 2, -45.95, -2.6, 6.2, -45.8, { mat: 'wood', tint: 0x9a6a48, clip: false, shot: false }); for (const [q, d, m, c] of [[1.35, 0.1, 'sandstone', trim], [1.05, 0.16, 'metal', 0x2f5f78], [0.35, 0.2, 'sandstone', trim]] as const) t.prism(Array.from({ length: 12 }, (_, i): [number, number] => [-4 + Math.sin(i * Math.PI / 6) * q, 8 + Math.cos(i * Math.PI / 6) * q]), 'x', -46, -46 + d, { mat: m, tint: c, clip: false, shot: false });
  t.box(58, 3, 26, 63, 15, 31, brick); t.box(57.6, 15, 25.6, 63.4, 15.5, 31.4, tr); t.box(57.6, 15.5, 25.6, 63.4, 18, 31.4, { mat: 'roof', tint: tile, taper: 2.7 }); t.box(57.9, 11, 27.2, 58, 13.6, 29.8, { mat: 'marble', clip: false, shot: false }); t.box(57.84, 12.2, 28.45, 57.9, 13.4, 28.55, { mat: 'metal', tint: 0x2b3238, clip: false, shot: false }); t.box(57.84, 12.2, 28.5, 57.9, 12.3, 29.3, { mat: 'metal', tint: 0x2b3238, clip: false, shot: false });
  for (const [x, z, k] of [[-51, 27.2, 'cypress'], [-41, 23, 'cypress'], [56.8, 23, 'cypress'], [53, 23.2, 'cypress'], [50.8, 7.2, 'tree'], [-26.9, 29.4, 'tree'], [9, -27.4, 'cypress'], [-19, -28.6, 'cypress'], [56.6, -30.6, 'tree'], [21.4, -12.8, 'cypress'], [11.4, 21.6, 'cypress'], [57, -17, 'cypress']] as const) { if (t.at(x, z)) t.cyl(x, t.at(x, z), z, 0.7, 0.45, { ...stone, sides: 10 }); t.tree(x, z, k); }
  for (const [x, z, s, c] of [[-70, -80, 1.5, 0x7f9a58], [10, -110, 2.2, 0x8aa362], [95, -70, 1.7, 0x76925a], [110, 40, 1.8, 0x86a05e], [40, 100, 2, 0x7f9a58], [-40, 95, 1.7, 0x8aa362], [-115, 20, 2, 0x76925a]]) t.prop('hill', x, 0, z, 0, s, { color: c });
  for (const [x, y, z, r, s] of [[-28, 6, 26, Math.PI / 2, 1.2], [-14, 5.4, 18.5, -Math.PI / 2, 1], [30, 6, 15.5, Math.PI / 2, 1.3], [52, 6, 28, -Math.PI / 2, 1.2], [-8, 6.2, -26, Math.PI, 1.3], [42, 6, -24, Math.PI / 2, 1.1], [20, 6.2, -16.6, 0, 0.9]]) t.prop('vines', x, y, z, r, s);
  for (const [x, y, z, r] of [[-10, 4.9, 16, Math.PI], [16, 5.6, 26, Math.PI], [27, 5.4, -12, Math.PI], [46, 5.6, 6, 0], [-50, 4.6, 6, 0]]) t.prop('flowerbox', x, y, z, r);
  for (const [x0, y, z0, x1, z1] of [[-42, 6, 10, -58, 14], [-28, 6.4, 8, -14, 12], [10, 6.8, 6, 24, 13], [30, 6.6, 22, 52, 26], [42, 6.8, -14, 58, -18], [-20, 7, -30, 10, -33]]) t.prop('cable', x0, y, z0, 0, 1, { to: v3(x1, y + 0.1, z1) });
  for (const [x0, y, z0, x1, z1] of [[-28, 6, 0, -19, -3], [16, 6.6, -12, 20, -22], [-14, 5.8, 24, -14, 8], [22, 6.6, -28, 30, -30]]) t.prop('wire', x0, y, z0, 0, 1, { to: v3(x1, y, z1) });
  for (const [x, y, z, r, text, seta, k] of [[-24, 3.4, 28, Math.PI, 'A', 1, 1], [-14, 3.4, 18.6, -Math.PI / 2, 'A', 0, 1.1], [-28, 3.6, 8.6, Math.PI / 2, 'B', 1, 1.1], [24, 4.4, 15.4, -Math.PI / 2, 'A', 0, 1.2], [52, 4.6, 8, -Math.PI / 2, 'A', 0, 1.8], [-13, 5, -46, 0, 'B', 0, 1.9], [-19, 3.4, 4, -Math.PI / 2, 'B', 1, 1], [58, 4.4, -20, -Math.PI / 2, 'A', -1, 1.1], [42, 4.4, -26, Math.PI / 2, 'B', -1, 1.1], [30, 4.4, -28, -Math.PI / 2, 'B', -1, 1]] as const) t.prop('sign', x, y, z, r, k, { text, color: seta });

  const play = {
    courts: [t.court({
      through: [-9, 12], via: [-23.6, 33], entry: [27, 9], short: [29, 32, 4], third: [27, 22], line: [[6, 10.6], [4, 14.6], [1, 11], [8, 23.6], [4, 24.2]], balcony: [[17, 34], [20, 32.4], [9, 34.6]],
      plant: [38.8, 14.4], smoke: [43, 4], cut: [53.4, 17.6], fire: [39.6, 29], flash: [35, 20], clear: [[46, 29], [49, 9.6], [34, 28.4], [53, 18]],
      hold: [[49.6, 9.6], [49.4, 28.6], [42, 29], [46, 36], [46.6, 21.4], [55, 18]], after: [[49.6, 9.6], [46, 36], [55, 18], [33.8, 28.4], [41, 21]], recover: [[43, 9], [37.6, 11.4], [48, 19.6], [36, 27.6]],
    }), t.court({
      through: [-24, 3], via: [15, 1], entry: [-16.4, -21.6], short: [12, -34.6], line: [[-21.6, -10.6], [-18.4, -13], [-22.4, -6.4], [-24.6, -4], [-25.6, 0]], balcony: [[16, -9.4], [18, -7.4], [14, -7.4]],
      plant: [-7.4, -33], smoke: [9, -34.6], cut: [2, -43.6], fire: [-9.4, -30.4], flash: [-13.4, -30], clear: [[-16.8, -41.6], [-0.6, -42.4], [5, -35.6], [-8, -43.4]],
      hold: [[-16, -40.9], [2.4, -36.8], [-3, -43], [4.4, -33], [0.4, -43], [4.2, -31.4]], after: [[-16.8, -41], [0.6, -43], [-17.6, -30.6], [4.6, -36], [-12.4, -43.4]], recover: [[4.4, -34], [-1.4, -31], [-1.4, -42.6], [-12, -40.4]],
    })], mid: t.spots([[14, -8], [18.4, -9.6], [21, -15]]), midLook: t.spots([[16, 3], [15, 9], [17, 20]]),
  };
  const T = t.spawns(-52, 17, -Math.PI / 2), C = t.spawns(47, -19.6, Math.PI);
  return {
    id: 'toscana', name: 'Toscana', place: 'Vila de colina', kind: 'bomba', blurb: 'Brigue pela ladeira do B ou abra o A pela longa, pela curta e pela sacada do cortiço.',
    theme: { ...day, sunDir: v3(-0.5, 0.7, 0.5), sun: 0xffe6bd, sunI: 3.1, zenith: 0x4a8fd0, horizon: 0xf3e6cc, haze: 0xffe3b0, fog: 0xe9dfc6, fogNear: 75, fogFar: 260, ground: 0xb99f78 },
    ...t.finish(), play, spawns: [T, C], bombSpawns: [T, C], bounds: [-60, -48, 60, 44],
    sites: [{ name: 'A', x0: 34, x1: 47, z0: 12, z1: 25, y: 2 }, { name: 'B', x0: -12, x1: 3, z0: -43, z1: -30, y: 2 }],
  };
}
