import { v3 } from '../math.ts';
import type { GameMap, Theme } from './builder.ts';
import { Town } from './town.ts';

/**
 * Cidade no deserto. A planta segue a lógica do clássico de areia: quatro caminhos saindo da base do ataque
 * (fundo, meio, passarela e túneis), a defesa embaixo e perto dos dois pontos, e o meio com portas que decide a rodada.
 * Alturas: ataque e passarela em 2 m, defesa em 0, ponto A em 3, ponto B em 1.
 */
export function duna(day: Theme): GameMap {
  const trim = 0xdfc6a0, wood = 0x7b4f2e, teal = 0x3b7f86;
  const t = new Town([-54, -50, 58, 52], {
    a: { mat: 'stucco', tint: 0xfff0d6, h: 6.6, trim, roof: 'sandstone', roofTint: 0xf0d9b0, win: teal, door: wood, awn: 0xc4553a },
    b: { mat: 'sandbrick', tint: 0xfff6e6, h: 5.8, trim, roof: 'sandstone', roofTint: 0xe6cb9d, win: wood, door: teal },
    c: { mat: 'stucco', tint: 0xf7dab4, h: 7.4, trim: 0xcfae84, roof: 'sandstone', roofTint: 0xdcb988, win: 0x5a6f4a, door: wood, awn: 0x2f7f8c },
    d: { mat: 'sandstone', tint: 0xfff0d6, h: 8.2, trim, roof: 'sandstone', roofTint: 0xe6cb9d, win: teal, door: wood },
    t: { mat: 'sandbrick', tint: 0xf6e4c6, h: 7.2, ceil: 'wood', trim, roof: 'sandstone', roofTint: 0xdcb988 },
  }, ['a', 'b', 'c', 'a', 'd'], [12, 10]);
  const sand = { mat: 'sand' } as const, pave = { mat: 'tiles', tint: 0xf3dfb9 } as const, stone = { mat: 'sandstone' } as const, brick = { mat: 'sandbrick' } as const, tr = { mat: 'sandstone', tint: trim } as const;

  // --- ataque
  t.open('Base TR', [-22, 34, 8, 46], 2, sand);
  t.open('Beco TR', [-38, 30, -22, 40], 2, sand);
  t.open('Saída do fundo', [8, 32, 28, 42], 2, sand);
  // --- fundo
  t.open('Portas do fundo', [18, 18, 24, 32], 1, { ...pave, y1: 2, dir: 'z+', roof: 3, over: 't' });
  t.open('Azul', [14, 8, 40, 18], 1, sand);
  t.open('Fundo', [40, -26, 52, 18], 1, pave);
  t.open('Fosso', [42, 18, 52, 23], 0, { ...sand, y1: 1, dir: 'z-' }); t.open('Fosso', [42, 23, 52, 30], 0, sand);
  t.open('Rampa A', [42, -36, 50, -26], 1, { ...pave, y1: 3, dir: 'z-' });
  t.open('Ponto A', [18, -44, 42, -28], 3, pave); t.open('Ganso', [42, -44, 52, -36], 3, pave);
  // --- meio
  t.open('Topo do meio', [-12, 22, 10, 34], 2, sand);
  t.open('Meio', [-8, 6, 4, 22], 0, { ...sand, y1: 2, dir: 'z+' }); t.open('Meio', [-8, -8, 4, 6], 0, sand);
  t.open('Passarela', [4, -14, 10, 22], 2, pave); t.open('Curta', [10, -17, 24, -10], 2, pave);
  t.open('Escada da curta', [18, -20, 24, -17], 2, { ...stone, y1: 3, dir: 'z-', stairs: true });
  t.open('Meio CT', [-8, -28, 4, -8], 0, pave);
  // --- defesa
  t.open('Base CT', [-8, -44, 12, -28], 0, pave);
  t.open('Cruzamento', [4, -28, 40, -20], 0, pave);
  t.open('Escada CT', [12, -41, 18, -35], 0, { ...stone, y1: 3, dir: 'x+', stairs: true });
  t.open('Porta B', [-14, -36, -8, -24], 0, pave); t.open('Porta B', [-24, -34, -14, -24], 0, { ...pave, y1: 1, dir: 'x-' });
  // --- túneis e B
  t.open('Fora do túnel', [-46, 14, -28, 30], 2, sand);
  t.open('Túnel', [-44, -8, -34, 14], 2, { ...pave, roof: 3.2, over: 't' });
  t.open('Boca do túnel', [-40, -20, -34, -8], 1, { ...pave, y1: 2, dir: 'z+', roof: 3, over: 't' });
  t.open('Túnel de baixo', [-34, 0, -24, 6], 0, { ...stone, y1: 2, dir: 'x-', stairs: true, roof: 3, over: 't' }); t.open('Túnel de baixo', [-24, 0, -8, 6], 0, { ...pave, roof: 3, over: 't' });
  t.open('Ponto B', [-48, -44, -24, -20], 1, pave);
  // o cruzamento sobe até o fundo por uma rampa curta
  t.open('Subida do cruzamento', [32, -26, 40, -20], 0, { ...pave, y1: 1, dir: 'x+', label: 'Cruzamento' }); t.house([32, -28, 40, -26], 'd', 2.99);

  t.house([14, -50, 58, -44], 'd', 9.4); t.house([52, -44, 58, -20], 'a', 7.6); t.house([-54, -50, -20, -44], 'a', 8.4); t.house([-54, -44, -48, -18], 'd', 7); t.house([-24, 46, 12, 52], 'c', 8);
  t.raise();
  for (const q of [[-18, 34, -8, 36], [40, -26, 41.2, 8], [-8, -26, -6.4, -9], [18, -29.4, 26, -28], [-48, -36, -46.6, -20], [-34, -21.6, -24, -20], [-8, -44, 2, -43], [14, -17, 24, -16.2]] as const) t.patch([...q], 'sand');

  // --- fundo: duas portas desencontradas, contêiner azul na saída e a cabine de quina
  const d1 = { a: 18.7, b: 21.4, h: 2.7, arch: true }, d2 = { a: 20.6, b: 23.3, h: 2.9, arch: true };
  t.wall('x', 18, 24, 31.4, 1.95, 5, [d1], { ...brick, trim: tr }); t.wall('x', 18, 24, 18.6, 1, 5, [d2], { ...brick, trim: tr });
  for (const [x, z, y, r] of [[18.55, 30.4, 1.84, 1.45], [23.5, 17.55, 1, -1.35]]) t.block(x, y, z, 1.3, 2.3, 0.1, { mat: 'wood', tint: 0x8fb0a8, rot: r });
  t.container(30.6, 1, 16.6, 'x', 0x2f6fa8); t.stack(16, 9.4, 0.08); t.box1(17.9, 9.2, 1.3, 0.3);
  t.low(39.2, 9.4, 1.4, 1.35, 2.4, { mat: 'metal', tint: 0x4d7a52 }); t.block(39.2, 2.35, 9.4, 1.5, 0.08, 2.5, { mat: 'metal', tint: 0x3a5f3f });
  t.car(50.7, 3.4, 'z', 0xb8452f); t.box1(41.1, -8.6, 1.7, 0.06); t.box1(41, -10.3, 1.2, 0.3); t.stack(51, -17.6, 0.1); t.drum(41, 1, 0x3b7f86); t.drum(41.5, 1.7, 0x8a5a34);
  t.box1(43.2, 28.6, 1.45, 0.2); t.low(47, 23.4, 3.2, 0.95, 0.7, stone);
  // --- ponto A: caixas no centro, mureta sobre o cruzamento e o canto do ganso
  t.crate(33.2, 3, -36.4, 1.9); t.crate(33.2, 4.9, -36.4, 1.4, -0.2); t.crate(34.9, 3, -36.2, 1.3); t.box1(28, -31.4, 1.45, 0.12); t.box1(26.4, -31.1, 1.1, -0.2);
  t.box(26, 3, -28.35, 34, 3.95, -28, stone); t.box(25.9, 3.95, -28.42, 34.1, 4.05, -27.93, { ...tr, clip: false, shot: false });
  t.stack(41, -42.8, 0.05); t.stack(50.8, -42.7, -0.08, [-1.6, 0.3]); t.low(44, -39.6, 0.8, 1.15, 3, stone); t.drum(20, -43, 0xb8452f); t.drum(20.8, -43.2, 0x3b7f86); t.column(24.6, -40.6, 5.4, stone); t.column(24.6, -34, 5.4, stone); t.box(23.9, 8.4, -44, 25.3, 9, -33.4, { ...stone, clip: false });
  // ponte da curta, por cima do caminho da defesa
  t.box(18, 2.68, -28, 24, 3, -20, pave); for (const x of [18, 23.7]) t.box(x, 3, -28, x + 0.3, 3.85, -20, stone); t.floors.push({ x0: 18, z0: -28, x1: 24, z1: -20, y: 3 }); t.places.push({ name: 'Varanda', x0: 18, z0: -28, x1: 24, z1: -20.2 });
  for (const x of [18.4, 23.6]) t.box(x - 0.4, 0, -20.6, x + 0.4, 2.7, -20, stone); t.box(18, 0, -28, 18.8, 2.7, -23.9, brick); t.box(23.2, 0, -23.6, 24, 2.7, -20, brick);
  t.box1(22.9, -11.2, 1.45, 0.1); t.low(12.6, -16.4, 2.6, 1.05, 0.7, stone); t.box1(9.1, -9.4, 1.3, 0.12);
  // --- meio: caixa que sobe para a passarela, portas entreabertas
  t.box1(3, 1.2, 1.75, 0); t.box1(3.1, 3, 1.1, 0.2); t.box1(-7, 13.6, 1.5, 0.08); t.stack(-6.9, -6.4, 0.06); t.stack(-10.8, 24, 0.1); t.box1(-9, 23.5, 1.25, 0.3); t.box1(8.9, 32.8, 1.6, 0.1); t.wall('x', -12, 3.4, 30.8, 2, 4.9, [], { ...brick, trim: tr }); t.low(-1.6, 26, 3.4, 1.05, 0.8, stone);
  for (const [x, c, k] of [[-9.6, 0xb8452f, 0xe8c26a], [-7.6, 0x2f6f7c, 0xe8d6b0], [-5.6, 0xc98a3a, 0x7a3326]]) for (const s of [1, -1]) { const z = 30.8 + s * 0.43; t.block(x, 2.7, z, 1.5, 1.85, 0.05, { mat: 'plaster', tint: c, clip: false, shot: false }); t.block(x, 2.95, z + s * 0.03, 1.1, 1.35, 0.03, { mat: 'plaster', tint: k, clip: false, shot: false }); t.block(x, 3.2, z + s * 0.05, 0.7, 0.85, 0.03, { mat: 'plaster', tint: c, clip: false, shot: false }); }
  t.stall(-1.4, 32.4, 'x', 0xc4553a); for (const s of [1, -1]) t.prop('sign', 2.1, 3.7, 30.8 + s * 0.41, s > 0 ? 0 : Math.PI, 1.1, { text: 'A', color: s });
  t.wall('x', -8, 4, -8, 0, 5.4, [{ a: -3.8, b: -0.4, h: 3.5, arch: true }], { ...brick, trim: tr });
  t.block(-4.05, 0, -9.05, 0.1, 2.6, 1.55, { mat: 'wood', tint: 0x7fa39b, rot: 0.25 }); t.block(-0.05, 0, -9.05, 0.1, 2.6, 1.55, { mat: 'wood', tint: 0x7fa39b, rot: -0.5 });
  t.stack(2.9, -12.4, 0.1); t.box1(-7, -19, 1.45, 0.2); t.wall('x', -0.5, 4, -19.2, 0, 2.9, [], { ...brick, trim: tr }); t.box1(-6.8, -23.6, 1.3, 0.1);
  // --- defesa
  t.car(-4.6, -42.4, 'x', 0xe4dcc6, true); t.stack(10.9, -29.4, 0.1); t.box1(27.4, -21.2, 1.45, 0.1); t.box1(30, -27, 1.3, 0.2); t.drum(5.2, -20.7, 0x8a5a34); t.low(13.6, -24.3, 0.8, 1.2, 2.8, stone);
  // --- B: porta e janela da defesa, plataforma do fundo e as duas pilhas
  t.wall('z', -34, -24, -24, 1, 5.6, [{ a: -32.8, b: -30, h: 2.9, arch: true }, { a: -28.2, b: -26, h: 1.4, sill: 1.15 }], { ...brick, trim: tr });
  t.block(-24.9, 1, -33.05, 1.4, 2.3, 0.1, { mat: 'wood', tint: 0x7fa39b, rot: 0.2 }); t.box1(-21.4, -27.1, 1.1, 0.1); t.box1(-25.4, -26.6, 1.2, -0.1);
  t.box(-48, 1, -44, -43, 2.1, -37, stone); t.stairs(-48, -37, -45.4, -34.8, 1, 2.1, 'z-', stone); t.box1(-44, -38.2, 0.01);
  t.crate(-35.6, 1, -37.2, 1.9, 0.05); t.crate(-35.6, 2.9, -37.2, 1.4, 0.25); t.crate(-37.5, 1, -37, 1.35, -0.12); t.stack(-31.2, -30.8, 0.1); t.box1(-29.6, -30.4, 1.2, 0.25); t.car(-28.6, -42.6, 'x', 0x5f8fa8); t.low(-41.6, -28.4, 3, 1.15, 0.8, stone); t.stack(-47, -22, 0.06); t.box1(-26, -21.4, 1.6, 0.08); t.drum(-32.6, -21, 0xb8452f);
  t.wall('x', -40, -34, -19.6, 1, 4.6, [{ a: -39.2, b: -36, h: 2.8, arch: true }], { ...brick, trim: tr }); t.wall('x', -40, -36.6, -8.2, 2, 5.2, [], { ...brick, trim: tr });
  // --- túneis
  t.wall('x', -44, -34, 13.6, 2, 6, [{ a: -41, b: -37.4, h: 3, arch: true }], { ...brick, trim: tr }); t.box1(-43, 4.6, 1.6, 0.05); t.box1(-38.6, -6.9, 1.35, 0.2); t.box1(-43, -7, 1.3, 0.1); t.wall('z', 0, 6, -8.4, 0, 3.4, [{ a: 1.5, b: 4.5, h: 2.7, arch: true }], { ...brick, trim: tr });
  for (const [x, z, r] of [[-44, 0, Math.PI / 2], [-34, -4, -Math.PI / 2], [-16, 0, 0], [-40, -14, Math.PI / 2]]) t.prop('walllamp', x, t.at(x + Math.sin(r) * 0.4, z + Math.cos(r) * 0.4) + 2.3, z, r);
  t.stack(-44.8, 28.6, 0.08); t.stall(-30.2, 21, 'z', 0xc4553a); t.stall(-20.6, 38.4, 'z', 0x2f7f8c); t.stall(26.6, 37, 'z', 0xd9a126); t.stall(-14.2, -31, 'z', 0xc4553a); t.car(-31.4, 27.8, 'x', 0xc9a24a); t.box1(-29.2, 15.4, 1.5, 0.1); t.box1(-36.8, 38.8, 1.6, 0.05);
  // --- bases e enfeite
  t.stack(-20.8, 44.6, 0.1); t.stack(6.6, 44.7, -0.05); t.box1(4.8, 44.9, 1.25, 0.2); t.car(24.6, 40.6, 'x', 0x8a9a78, true); t.box1(9.4, 33.2, 1.45, 0.1);
  for (const [x, z] of [[-14.5, 35.4], [26.8, 33.2], [-45, 15.4], [15.4, 17], [51, 14.6], [-7, -27.2], [10.8, -43], [-47, -29.6]]) { t.cyl(x, t.at(x, z), z, 0.85, 0.5, { ...stone, sides: 10 }); t.tree(x, z, 'palm'); }
  t.prop('minaret', 47, 9, -52, 0, 1); t.prop('dome', -36, 8.2, -50, 0, 1.5); t.prop('dome', 60, 6, 22, 0, 1.2);
  for (const [x, z, h] of [[-14, 49, 8], [30, -48, 9.4], [-52, -30, 7], [13, 26, 6.6]]) t.prop('antenna', x, h, z, 0.4);
  for (const [x0, y, z0, x1, z1, c] of [[-22, 6.4, 38, -12, 36, 0xc4553a], [8, 6.2, 36, 18, 33, 0x2f7f8c], [4, 5.6, -16, -8, -18, 0xd9a126], [40, 5.8, -4, 52, -6, 0xc4553a], [40, 5.8, 0, 52, 0, 0xe8d6b0], [-28, 6.2, 22, -38, 18, 0x2f7f8c], [14, 5.6, 14, 14, 8, 0xd9a126]]) t.prop('cloth', x0, y, z0, 0, 1, { to: v3(x1, y + 0.2, z1), color: c });
  for (const [x0, y, z0, x1, z1] of [[-8, 6, 16, 4, 12], [18, 7.4, -30, 42, -26], [-48, 6.6, -26, -24, -30], [40, 6, 10, 52, 13], [-8, 6, -32, 12, -36], [-22, 6.6, 41, 8, 39]]) t.prop('wire', x0, y, z0, 0, 1, { to: v3(x1, y, z1) });
  // placas de estêncil dos pontos
  for (const [x, y, z, r, text, seta, k] of [[8.02, 4.4, 44.4, -Math.PI / 2, 'A', 0, 1.2], [-22, 4.4, 43, Math.PI / 2, 'B', -1, 1.1], [16, 4.4, 32, 0, 'A', 1, 1.1], [31, 4, 18, Math.PI, 'A', -1, 1.1], [52, 4, -12, -Math.PI / 2, 'A', -1, 1.2], [10, 4.4, 6, -Math.PI / 2, 'A', 0, 1.1], [42, 5.6, -44, 0, 'A', 0, 2.1], [-41, 4, -44, 0, 'B', 0, 2.1], [-34, 4.2, 3, -Math.PI / 2, 'B', -1, 0.9], [-28, 4.6, 20, -Math.PI / 2, 'B', -1, 1.1], [-8, 2.6, -30, Math.PI / 2, 'B', -1, 1], [2, 2.6, -44, 0, 'A', 1, 1.1], [8, 2.6, -20, Math.PI, 'A', -1, 1.1]] as const) t.prop('sign', x, y, z, r, k, { text, color: seta });

  const play = {
    courts: [t.court({
      through: [21, 25], via: [7, 16], entry: [46, -19], short: [21, -21, 3], line: [[37, 12.4], [34, 10.5], [34.5, 13.6], [31, 12], [28, 11.4]], balcony: [[12, -12.4], [14.4, -13.6], [8, -4]],
      plant: [30, -35], smoke: [19.4, -38], cut: [36, -23], fire: [49, -40.6], flash: [39, -34], clear: [[49, -40], [36, -32], [28, -40], [22, -32]],
      hold: [[49, -41], [27, -38], [40, -40], [37.4, -41], [40.4, -32], [20.4, -36]], after: [[49, -40], [27, -38], [39.6, -40], [22, -33.4], [46, -30]], recover: [[20.6, -38], [30, -41], [24, -30.6], [38, -38.4]],
    }), t.court({
      through: [-39, 18], via: [-2, 16], entry: [-37, -18], short: [-25, -31], line: [[-42, -4], [-42, -1], [-42, 2], [-40.6, 6.4], [-39.6, 9.4]], balcony: [[-6, -3], [-6, 1], [1.4, -5.6]],
      plant: [-33.6, -34.4], smoke: [-22.6, -31.4], cut: [-26.6, -27.2], fire: [-45.4, -41, 2.1], flash: [-37, -28], clear: [[-45.6, -40.6, 2.1], [-28, -39.6], [-33, -26], [-44, -26]],
      hold: [[-45.6, -41, 2.1], [-27, -38.4], [-37.6, -41.4], [-44, -31.4], [-31, -39.6], [-26.6, -29.4]], after: [[-45.6, -40.6, 2.1], [-29.4, -27], [-44, -26.6], [-28, -39.6], [-37.4, -41.4]], recover: [[-27, -31.4], [-38, -31.6], [-32, -40], [-29.6, -26]],
    })], mid: t.spots([[-5.8, -15], [1, -15.4], [-1.4, -26]]), midLook: t.spots([[-2, -6], [7, -6], [-2, 4]]),
  };
  const T = t.spawns(-9, 41, 0), C = t.spawns(6.6, -37, Math.PI);
  return {
    id: 'duna', name: 'Duna', place: 'Cidade no deserto', kind: 'bomba', blurb: 'Fundo aberto e curta para o A, túneis para o B, e as portas do meio que valem a rodada.',
    theme: { ...day, sunDir: v3(-0.52, 0.72, 0.44), sun: 0xffedc6, sunI: 3.1, zenith: 0x3f88cf, horizon: 0xf1e3c4, haze: 0xffe9bf, fog: 0xeadbbb, fogNear: 70, fogFar: 230, ground: 0xc6a878 },
    ...t.finish(), play, spawns: [T, C], bombSpawns: [T, C], bounds: [-50, -46, 54, 48],
    sites: [{ name: 'A', x0: 26, x1: 41, z0: -42, z1: -30, y: 3 }, { name: 'B', x0: -42, x1: -30, z0: -41, z1: -29, y: 1 }],
  };
}
