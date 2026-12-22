import { v3 } from '../math.ts';
import type { GameMap, Theme } from './builder.ts';
import { Town } from './town.ts';

/**
 * Usina abandonada. Segue a lógica do clássico industrial de rotação curta: três caminhos quase paralelos, galpão e
 * porta de serviço para o A, garagem e estrada pelo meio, estufa e galpão para o B, e um duto que liga o meio ao B.
 * A defesa tem um mezanino sobre o B; o A fica um metro acima do pátio.
 */
export function reator(day: Theme): GameMap {
  const trim = 0xaab0b0, dark = 0x59636a, sea = 0x4f8f86, tm = { trimMat: 'concrete', trim } as const;
  const t = new Town([-58, -48, 60, 48], {
    a: { mat: 'concrete', tint: 0xf4f3ec, h: 7, ...tm, roof: 'metal', roofTint: 0x8d979c, win: 0x7d8a90, door: 0xb8743a, shutter: true },
    b: { mat: 'brick', tint: 0xf6ddd0, h: 8, ...tm, roof: 'concrete', roofTint: 0xd9d9d2, win: 0x6d7f86, door: dark },
    c: { mat: 'container', tint: 0x9fc2b6, h: 7.6, ceil: 'concrete', ...tm, roof: 'metal', roofTint: sea },
    d: { mat: 'concrete', tint: 0xdfe4de, h: 9.6, ...tm, roof: 'metal', roofTint: dark, win: 0x7d8a90, door: sea, shutter: true },
    e: { mat: 'brick', tint: 0xffefe4, h: 6.8, ceil: 'concrete', ...tm, roof: 'metal', roofTint: 0x8d979c, win: 0x7d8a90, door: 0x3f6f9a, shutter: true },
    g: { mat: 'container', tint: 0xd8dcda, h: 6.4, ...tm, roof: 'metal', roofTint: 0x8d979c },
  }, ['a', 'b', 'c', 'e', 'd'], [13, 11]);
  const asf = { mat: 'asphalt' } as const, con = { mat: 'concrete' } as const, yel = { mat: 'metal', tint: 0xe0a92e } as const, steel = { mat: 'metal', tint: 0x7d878d } as const, br = { mat: 'brick', tint: 0xf6ddd0 } as const, tr = { mat: 'concrete', tint: trim } as const;

  // --- ataque
  t.open('Base TR', [40, -8, 54, 12], 0, asf); t.open('Portão', [42, -14, 52, -8], 0, asf);
  t.open('Pátio norte', [20, -38, 50, -14], 0, asf); t.open('Pátio sul', [16, 12, 46, 28], 0, asf);
  // --- A
  t.open('Galpão A', [12, -38, 20, -30], 0, { ...con, roof: 4.4, over: 'g' }); t.open('Galpão A', [2, -38, 12, -30], 0, { ...con, y1: 1, dir: 'x-', roof: 3.4, over: 'g' });
  t.open('Porta de serviço', [8, -23, 20, -17], 0, { ...con, roof: 3.2, over: 'e' }); t.open('Porta de serviço', [2, -23, 8, -17], 0, { ...con, y1: 1, dir: 'x-', roof: 2.6, over: 'e' });
  t.open('Ponto A', [-30, -42, 2, -16], 1, con);
  // --- meio
  t.open('Acesso', [30, -3, 40, 5], 0, asf); t.open('Garagem', [16, -5, 30, 5], 0, { ...con, roof: 4.6, over: 'g' }); t.open('Passagem', [22, 5, 28, 12], 0, con);
  t.open('Meio', [-20, -5, 16, 7], 0, asf); t.open('Estrada', [-16, -16, -8, -5], 0, { ...asf, y1: 1, dir: 'z-' });
  t.open('Duto', [-13, 7, -8, 14], 0, { ...con, roof: 2.7, over: 'e' });
  // --- B
  t.open('Estufa', [6, 14, 16, 22], 0, con); t.open('Galpão B', [21, 28, 28, 38], 0, { ...con, roof: 4.2, over: 'g' }); t.open('Galpão B', [6, 31, 21, 38], 0, { ...con, roof: 4.2, over: 'g' });
  t.open('Ponto B', [-26, 14, 6, 42], 0, con);
  // --- defesa
  t.open('Base CT', [-54, -8, -38, 10], 0, asf); t.open('Centro CT', [-38, -5, -20, 5], 0, asf);
  t.open('Doca', [-48, -16, -38, -8], 0, asf); t.open('Doca', [-48, -26, -38, -16], 0, { ...asf, y1: 1, dir: 'z-' }); t.open('Caminhão', [-48, -36, -30, -26], 1, asf);
  t.open('Rua do B', [-48, 10, -38, 22], 0, asf); t.open('Rua do B', [-48, 22, -26, 30], 0, asf);
  t.open('Escada do mezanino', [-48, 30, -43, 38], 0, { ...steel, y1: 2.8, dir: 'z+', stairs: true }); t.open('Mezanino', [-48, 38, -26, 43], 2.8, { mat: 'metal', tint: 0x9aa4a8 });

  t.house([-34, -48, 4, -42], 'b', 9); t.house([-30, 42, 8, 48], 'd', 9.4); t.house([2, -30, 20, -23], 'c', 7.4); t.house([-8, 7, 16, 14], 'b', 7.2); t.house([-8, -16, 2, -5], 'a', 7); t.house([2, -17, 16, -5], 'a', 7); t.house([-38, 5, -13, 14], 'e', 7); t.house([-38, -26, -16, -5], 'c', 7.6); t.house([54, -48, 60, 48], 'c', 6); t.house([6, 22, 21, 31], 'a', 6.6); t.house([-43, 30, -26, 38], 'e', 7);
  t.raise();
  for (const [x0, z0, x1, z1, m] of [[20, -17, 31, -14, 'grass'], [-30, -19, -20, -16, 'grass'], [-26, 14, -22, 24, 'grass'], [16, 25, 30, 28, 'grass'], [40, 9, 47, 12, 'dirt'], [-54, 6, -47, 10, 'grass'], [-20, 4, -9, 7, 'dirt'], [-48, 26, -40, 30, 'dirt'], [2, 4, 16, 7, 'grass'], [46, -26, 50, -14, 'dirt'], [-48, -36, -43, -30, 'dirt'], [-6, 38, 6, 42, 'grass']] as const) t.patch([x0, z0, x1, z1], m);
  for (const [x0, z0, x1, z1] of [[34, -24, 34.16, -16], [40, -24, 40.16, -16], [46, -24, 46.16, -16], [-52, -0.08, -40, 0.08], [-18, 0.9, 14, 1.06], [22, 19.9, 40, 20.06]] as const) t.patch([x0, z0, x1, z1], 'plaster', 0xf6f4ea, 0.012);

  // --- pátio norte
  t.container(29, 0, -21, 'z', 0x3f7f9a); t.container(35.4, 0, -33.6, 'x', 0xc05a34); t.container(35.4, 2.6, -33.6, 'x', 0x5a8f6a); t.stack(21.4, -28.4, 0.08); t.box1(46.8, -36.4, 1.6, 0.1); t.car(47.8, -30, 'z', 0x5f7f5a, true); t.drum(23, -15.2, 0xe0a92e); t.drum(23.8, -15, 0x3f6f9a); t.box1(24.6, -36.6, 1.5, 0.05); t.block(40, 0, -25.6, 3.4, 1.05, 0.7, con);
  // galpão e porta de serviço: os dois acessos do A aparecem do mesmo lugar
  t.wall('z', -38, -30, 19.4, 0, 4.4, [{ a: -36.6, b: -32, h: 3.6 }], { ...br, trim: tr }); t.wall('z', -38, -30, 2.5, 1, 5, [{ a: -34.8, b: -31.2, h: 3.2 }], { ...br, trim: tr }); t.stack(17.8, -30.9, 0); t.box1(10.6, -37, 1.4, 0.06); t.box1(13.8, -37.1, 1.5, 0.02);
  t.wall('z', -23, -17, 19.5, 0, 3.4, [{ a: -21.6, b: -19, h: 2.5 }], { ...br, trim: tr }); t.wall('z', -23, -17, 2.4, 1, 4, [{ a: -20.6, b: -18.2, h: 2.4 }], { ...br, trim: yel }); t.block(1.35, 1, -18, 1.5, 2.2, 0.09, { mat: 'metal', tint: 0xb8743a, rot: 0.3 }); t.box1(9, -22.1, 1.3, 0.1); t.box1(16, -17.9, 1.3, 0.05);
  // --- A: caixas, empilhadeira, doca e contêiner
  t.crate(-12.4, 1, -31.4, 1.9, 0.05); t.crate(-12.4, 2.9, -31.4, 1.4, -0.2); t.crate(-10.4, 1, -31.1, 1.4, 0.15); t.crate(-12.8, 1, -33.3, 1.35, 0.3); t.container(-23.4, 1, -24.4, 'z', 0x3f7f9a); t.box(-30, 1, -42, -20, 2.1, -37.6, con); t.box(-30, 2.1, -37.75, -20, 2.14, -37.6, { ...yel, clip: false, shot: false }); t.stairs(-20, -42, -17.4, -39.6, 1, 2.1, 'x-', con); t.crate(-28.8, 2.1, -40.8, 1.5, 0.1); t.box(-27.6, 2.1, -38.4, -25.4, 3.15, -37.7, con); t.box1(0.8, -40.8, 1.6, 0.05); t.stack(-1.6, -41, 0.08); t.car(-4.2, -20.4, 'x', 0xd8cfa8, true); t.box1(0.8, -28.4, 1.5, 0.1); t.sandbags(-7.4, -24.6, 'z', 2.6); t.stack(-18.4, -17.4, 0.1); t.drum(-15.4, -41.2, 0xc05a34); t.low(-19.4, -29.4, 0.8, 1.15, 3, con);
  // --- meio
  t.wall('z', -5, 5, 16.4, 0, 5, [{ a: -4, b: -0.2, h: 3.8 }], { ...br, trim: yel }); t.wall('z', -5, 5, 29.4, 0, 5, [{ a: 0.6, b: 4.4, h: 3.8 }], { ...br, trim: yel }); t.stack(27.8, -3.8, 0.05); t.box1(17.9, 1.4, 1.5, 0.08); t.car(24.2, -3.8, 'x', 0x8a4a3a); t.drum(17.8, 4.2, 0x3f6f9a);
  t.container(4.6, 0, -2.6, 'x', 0xe4e2d8); t.stack(-3.2, 5.6, 0.06); t.box1(-1.4, 5.9, 1.2, 0.2); t.box1(-14.4, -3.4, 0.01); t.sandbags(-18.2, 3.4, 'z', 2.8); t.stack(-18.8, -3.9, 0.08); t.box1(12.4, 5.6, 1.5, 0.1); t.box1(-7.2, -4, 1.45, 0.1); t.box1(-14.8, -9.4, 1.3, 0.1); t.drum(-8.7, -13.6, 0xc05a34);
  t.wall('x', -13, -8, 7.5, 0, 2.9, [{ a: -11.7, b: -9.3, h: 2.3 }], { mat: 'metal', tint: 0x9aa4a8, trim: yel }); t.wall('x', -13, -8, 13.5, 0, 2.9, [{ a: -11.7, b: -9.3, h: 2.3 }], { mat: 'metal', tint: 0x9aa4a8, trim: yel });
  // --- pátio sul e estufa
  t.container(30, 0, 17.6, 'x', 0x5a8f6a); t.container(38.6, 0, 25.4, 'z', 0xe0a92e, 5); t.stack(17.6, 26.6, 0.08); t.box1(24, 23, 1.6, 0.1); t.box1(25.7, 23.3, 1.2, 0.3); t.stack(44.8, 14.6, 0.05); t.car(20.2, 14, 'x', 0x5f7f9a);
  t.wall('z', 14, 22, 15.5, 0, 5.4, [{ a: 14.6, b: 16.4, h: 1.5, sill: 1.2 }, { a: 18, b: 20.6, h: 2.8 }], { ...br, trim: tr }); t.wall('z', 14, 22, 6.4, 0, 5.4, [{ a: 15, b: 17.6, h: 2.8 }, { a: 19.2, b: 21.2, h: 1.5, sill: 1.2 }], { ...br, trim: tr }); for (let x = 6.4; x < 16; x += 1.8) t.box(x, 5.4, 14, x + 0.14, 5.6, 22, { ...steel, clip: false, shot: false }); t.box1(9.2, 21, 1.35, 0.1); t.low(11, 14.7, 3, 1, 0.8, con); for (const x of [10.2, 11, 11.8]) t.put('bush', x, 14.7, 0, 0.6, { y: 0.95 });
  t.wall('x', 21, 28, 28.5, 0, 4.4, [{ a: 22.4, b: 26.4, h: 3.4 }], { ...br, trim: tr }); t.wall('z', 31, 38, 6.4, 0, 4.4, [{ a: 31.4, b: 34.8, h: 3.2 }], { ...br, trim: yel }); t.stack(27, 36.9, 0.05); t.box1(14.6, 32, 1.45, 0.08); t.box1(11, 37, 1.35, 0.05); t.drum(20, 37.3, 0xe0a92e);
  // --- B: pilha dupla, contêiner, colunas e mezanino
  t.crate(-9.6, 0, 27, 1.9, 0.05); t.crate(-9.6, 1.9, 27, 1.4, 0.2); t.crate(-7.7, 0, 27.4, 1.35, -0.1); t.crate(-9.2, 0, 29, 1.35, 0.25); t.container(-18.6, 0, 18, 'x', 0xc05a34); t.container(-2.4, 0, 38.6, 'x', 0x3f7f9a); t.stack(4.6, 24.6, 0.06); t.box1(4.4, 26.4, 1.3, 0.2); t.sandbags(-16.8, 31.6, 'x', 2.8); t.sandbags(-21.6, 34.6, 'z', 2.4); t.box1(-19.8, 40.4, 1.6, 0.08); t.box1(-24.6, 32.6, 1.5, 0.05); t.low(-3, 20.4, 3, 1.1, 0.8, con); t.drum(-25, 15.4, 0x3f6f9a); t.drum(-24.2, 15.2, 0xe0a92e);
  for (const x of [-20.4, 0.4]) t.column(x, 24.4, 7.6, con, 0.8); t.box(-21, 7.6, 24, 1, 8.3, 24.8, { mat: 'metal', tint: 0xe0a92e, clip: false }); t.box(-12, 6.9, 24.1, -10.4, 7.6, 24.7, { ...steel, clip: false });
  t.box(-26.2, 2.8, 38, -26, 3.75, 40.4, steel); t.box(-26.3, 3.75, 38, -25.9, 3.82, 43, { ...yel, clip: false, shot: false }); t.box(-43, 2.8, 38, -42.8, 3.7, 38.1, steel); t.box1(-33, 38.9, 1.3, 0.1); t.box1(-47, 42, 1.3, 0.05);
  // --- defesa
  t.car(-51.8, -4.6, 'z', 0x6d8f5a, true); t.stack(-39.4, 8.6, 0.05); t.box1(-52.6, 8.6, 1.5, 0.1); t.container(-34, 1, -34.4, 'x', 0x5a8f6a); t.box1(-46.8, -27.2, 1.6, 0.05); t.box1(-47, -14.6, 1.45, 0.1); t.wall('z', -5, 5, -37.4, 0, 5.4, [{ a: 0.4, b: 4.2, h: 3.6 }], { ...br, trim: tr }); t.stack(-28.8, 3.9, 0.06); t.box1(-25, -4, 1.45, 0.1); t.box1(-46.8, 20.4, 1.5, 0.1); t.stack(-30.4, 23.2, 0.05); t.low(-42.6, 26.4, 0.8, 1.1, 3, con);
  t.stack(52.6, 10.6, 0.05); t.car(52.4, 3, 'z', 0x3f6f9a, true); t.box1(41.2, -6.8, 1.5, 0.1); t.box1(39, 4, 1.4, 0.06);

  for (const [x, z, s] of [[-50, -110, 1.9], [4, -118, 2.1]]) t.prop('cooling', x, 0, z, 0, s); t.prop('chimney', -30, 0, 66, 0, 1.3); t.prop('chimney', 30, 0, 76, 0, 1); t.prop('crane', 86, 0, -10, Math.PI / 2, 1);
  for (const [x, z, k] of [[22, -16, 'tree'], [30, -15.4, 'tree'], [-27.6, -17.6, 'tree'], [-24.4, 21.4, 'tree'], [18.4, 27, 'bush'], [-53, 7.6, 'tree'], [14.6, 6, 'bush'], [4, 41, 'tree'], [48.8, -15.6, 'tree'], [-18, 6, 'bush'], [28.6, 27.2, 'bush'], [-44, 29, 'bush']] as const) if (k === 'bush') t.put('bush', x, z, 0, 1.2); else t.tree(x, z, k);
  for (const [x, y, z, r, s] of [[2, 6.2, -26, -Math.PI / 2, 1.3], [-30, 6.6, -21, Math.PI / 2, 1.4], [-26, 6, 18, Math.PI / 2, 1.3], [30, 5.8, 12, 0, 1.2], [8, 6.2, 7, Math.PI, 1.3], [54, 5.2, -4, -Math.PI / 2, 1.3], [-54, 6, 3, Math.PI / 2, 1.2], [38, 6, -38, 0, 1.4]]) t.prop('vines', x, y, z, r, s);
  // tubulação elevada cruzando os pátios e fiação
  const line = (x0: number, z0: number, x1: number, z1: number, y: number, c: number) => { const X = Math.abs(x1 - x0) > Math.abs(z1 - z0); for (const k of [0, 0.45]) t.box(X ? x0 : x0 + k - 0.14, y, X ? z0 + k - 0.14 : z0, X ? x1 : x0 + k + 0.14, y + 0.28, X ? z0 + k + 0.14 : z1, { mat: 'metal', tint: k ? 0x9aa4a8 : c, clip: false }); };
  line(20, -25.6, 50, -25.6, 5.4, 0xc05a34); line(-30, -28, 2, -28, 6.4, sea); line(-2, -5, -2, 7, 5.6, 0xe0a92e); line(-26, 22, 6, 22, 6.2, 0xc05a34); line(33, 12, 33, 28, 5.2, sea); line(-48, 16, -38, 16, 5.2, 0xc05a34);
  for (const [x0, y, z0, x1, z1] of [[40, 5.6, -6, 54, -3], [-54, 6, -6, -38, -2], [-20, 6.4, -4, 16, 5], [16, 5.6, 26, 46, 14]]) t.prop('wire', x0, y, z0, 0, 1, { to: v3(x1, y, z1) });
  for (const [x, z, r] of [[8, -30, Math.PI], [14, -23, 0], [24, 5, Math.PI], [12, 31, 0], [28, 33, -Math.PI / 2], [-13, 10.5, Math.PI / 2]]) t.prop('walllamp', x, t.at(x + Math.sin(r) * 0.4, z + Math.cos(r) * 0.4) + 2.2, z, r);
  for (const [x, z] of [[41, 11], [-39, -7], [21.4, 13], [44.6, -37]]) t.put('lamp', x, z);
  for (const [x, y, z, r, text, seta, k] of [[42, 3, -11, Math.PI / 2, 'A', 1, 1.1], [54, 3.2, 8, -Math.PI / 2, 'B', 1, 1.2], [20, 3.4, -26.6, Math.PI / 2, 'A', 0, 1.6], [16, 3.2, 24, Math.PI / 2, 'B', -1, 1.2], [-8, 5, -42, 0, 'A', 0, 2.2], [-10, 5.4, 42, Math.PI, 'B', 0, 2.2], [-8, 3.2, -10, -Math.PI / 2, 'A', 1, 1.1], [-4, 3.2, 7, Math.PI, 'B', 1, 1], [-54, 3, -1, Math.PI / 2, 'A', 1, 1.1], [-54, 3, 3, Math.PI / 2, 'B', -1, 1.1], [34, 3.2, 5, Math.PI, 'B', -1, 1]] as const) t.prop('sign', x, y, z, r, k, { text, color: seta });

  const play = {
    courts: [t.court({
      through: [23.4, -33.6], via: [21.6, -20.2], entry: [3.4, -33], short: [3.6, -19.4], line: [[8.6, -35.8], [12.6, -35.4], [15.4, -35.8], [17.4, -36.2], [16.4, -34.4]], balcony: [[13.6, -18.6], [17, -20.6], [11, -20]],
      plant: [-11, -34.8], smoke: [-29.4, -30], cut: [-12, -17.4], fire: [-14.6, -28], flash: [-4, -30], clear: [[-26, -36.6], [-17.6, -21], [-2, -38.4], [-21, -28]],
      hold: [[-26.6, -39.6, 2.1], [-15.6, -24.4], [-24, -36], [-20.6, -20.4], [-21, -30.6], [-27.6, -31]], after: [[-26, -39.4, 2.1], [-21, -30.6], [-1.4, -37.6], [-15.4, -20.4], [-1, -26]], recover: [[-20.6, -32.4], [-10, -21.4], [-24, -36], [-8, -38.6]],
    }), t.court({
      through: [28, 24.6], via: [20, 20], entry: [7.4, 33], short: [7.4, 16.2], line: [[8.8, 36], [13, 36], [15.4, 36.4], [17.2, 35.6], [18.6, 36.4]], balcony: [[8, 18.4], [11, 18.6], [13.6, 18]],
      plant: [-6.6, 30.6], smoke: [-25, 26], cut: [-10.5, 16], fire: [-14, 36.4], flash: [-4, 30], clear: [[-22, 35], [-22, 21], [1, 35.6], [-14, 24]],
      hold: [[-22.6, 35.6], [-22, 24], [-14.6, 34.6], [-13.4, 19.8], [-28, 41, 2.8], [-23.6, 28]], after: [[-22, 35.6], [-14, 20], [2, 22], [-0.6, 35.8], [-22.6, 21]], recover: [[-20.6, 27.4], [-14, 23], [-17.6, 37], [-3.6, 24]],
    })], mid: t.spots([[-17.4, 0.8], [-16.4, -3.4], [-27, 1.6]]), midLook: t.spots([[13.4, -2], [3, 4], [-10.5, 6]]),
  };
  const T = t.spawns(47.5, 2, Math.PI / 2), C = t.spawns(-43.6, 1, -Math.PI / 2);
  return {
    id: 'reator', name: 'Reator', place: 'Usina abandonada', kind: 'bomba', blurb: 'Rotação curta: galpão ou porta de serviço no A, estufa ou galpão no B, e o duto pelo meio.',
    theme: { ...day, sunDir: v3(0.46, 0.7, 0.5), sun: 0xfff2dc, sunI: 2.9, zenith: 0x5f9ac6, horizon: 0xe2eae6, haze: 0xf2f0e2, fog: 0xd5dfdc, fogNear: 75, fogFar: 260, ground: 0x8a9080, clouds: 0.5 },
    ...t.finish(), play, spawns: [T, C], bombSpawns: [T, C], bounds: [-56, -44, 56, 45],
    sites: [{ name: 'A', x0: -20, x1: -5, z0: -37, z1: -24, y: 1 }, { name: 'B', x0: -17, x1: -2, z0: 21, z1: 34, y: 0 }],
  };
}
