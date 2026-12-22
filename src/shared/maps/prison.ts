import type { Door } from '../doors.ts';
import { v3 } from '../math.ts';
import { divisa, planta, prisma, teto } from './importado.ts';
import { piso } from './prisonPiso.ts';
import { telhados } from './prisonTelhados.ts';
import { MapBuilder, type GameMap, type Play, type Theme } from './builder.ts';

/** Contorno jogável: cercas, muros e fachadas de fora. */
export const DIVISA: [number, number][] = [
  [-7.8, -27], [-0.7, -33.5], [12.3, -33.5], [17.3, -28], [21.6, -28], [24, -23.9], [32.9, -21.8], [32.9, -7], [35.3, -7], [36.9, -0.4], [36.8, 18.5], [38.8, 19], [38.8, 24.4], [25.9, 24.4], [25.9, 29.4], [12.8, 29.4],
  [10, 33], [3.6, 35.2], [-1.4, 34], [-1.4, 31], [-20.5, 31], [-23.8, 27.4], [-26.5, 27], [-33, 20.4], [-33, 15.2], [-36.6, 15.2], [-36.6, 8.9], [-32.8, 8.9], [-32.8, 0], [-36.6, 0], [-36.6, -6.4], [-32.6, -6.4], [-32.6, -11.8], [-28.4, -13.2], [-28.4, -27.3], [-21.7, -32], [-16.4, -32], [-11, -30],
];

const p = (x: number, z: number, y = 0) => v3(x, y, z);
/** Jogadas: A pelo pátio das cercas ou pela lavanderia, B pela rotunda ou pela passagem do meio. */
const play: Play = {
  courts: [
    {
      through: p(22, -20), via: p(6, -7.5, 0.45), entry: p(30, -3, 0.97), short: p(26.8, -1, 0.97), third: p(18.4, 16, 0.97),
      line: [p(30, -12, 0.39), p(28, -13.4, 0.09), p(31, -14), p(28.5, -15.5), p(30.5, -16)], balcony: [p(22, -2, 0.97), p(27, -1, 1), p(27, -2.6, 1)],
      plant: p(33.6, 14, 0.97), smoke: p(24.5, 14, 0.97), cut: p(31.4, 19.5, 0.97), fire: p(34.6, 11, 0.97), flash: p(30.5, 10.5, 0.97),
      // Da lavanderia, o muro impede a granada direta no fundo. Isole a quina da cerca.
      splitFire:p(34,0,1), splitSmoke:p(27,16,1), splitCut:p(31.4,19.5,1),
      flank:{via:p(5,4,1),stage:p(17,13,1),fire:p(34.6,11,1)},
      clear: [p(35, 16.5, 0.97), p(26.8, 10.6, 0.99), p(35, 11, 0.97), p(27.5, 16.5, 0.97)],
      hold: [p(35, 17, 0.97), p(27.4, 16.8, 0.97), p(35.3, 11, 0.97), p(24.5, 16, 0.97), p(20, 13, 0.97), p(31.4, 20.5, 0.97)],
      after: [p(35, 16.5, 0.97), p(26.8, 10.6, 0.99), p(20.5, 12.5, 0.97), p(31.4, 20.5, 0.97), p(31, 4, 0.97)], recover: [p(24.5, 14, 0.97), p(31.4, 20, 0.97), p(20, 13, 0.97), p(27.4, 16.8, 0.97)],
    }, {
      through: p(-9, -22.6), via: p(5, 2, 0.96), entry: p(-29.5, 5), short: p(-12.5, 13), third: p(-20.5, 25),
      line: [p(-26, -3), p(-24, -3.5), p(-28, -3), p(-21.2, -2.4), p(-19.5, -4)], balcony: [p(-5, 13.4), p(-4, 11.2), p(-4.4, 16)],
      plant: p(-27.6, 20.4), smoke: p(-20.4, 23), cut: p(-15.6, 17), fire: p(-31, 13.6), flash: p(-28.5, 11.5),
      splitFire:p(-15,11), splitSmoke:p(-26.4,24), splitCut:p(-22,20.6),
      flank:{via:p(-4,13),stage:p(-20,25),fire:p(-31,13.6)},
      clear: [p(-31.5, 14), p(-26.4, 24), p(-31.8, 19.6), p(-18, 18.5)],
      hold: [p(-31.6, 19.8), p(-22, 20.6), p(-31.8, 13.6), p(-17, 16.6), p(-26.6, 25), p(-24.4, 21.6)],
      after: [p(-31.6, 19.8), p(-26.4, 25), p(-31.8, 13.6), p(-17, 17), p(-22, 20.6)], recover: [p(-20.6, 24.6), p(-15.6, 14), p(-22, 21), p(-18, 18.5)],
    },
  ],
  // Pares de posições de tiro cruzado. O apoio avança só depois da detonação.
  defense:[
    {
      long:[p(31,9,1),p(31,12.2,1),p(35,17,1),p(33,15,1)],
      cross:[p(35,7,1),p(36,11,1),p(35,9,1),p(36,12.4,1)],
      lane:[p(30,-3,1),p(31,3,1)],link:[p(26.8,-1,1),p(30,2.4,1)],
      choke:p(30,-3,1),connection:p(26.8,-1,1),spare:p(34.8,19.8,1),
      ready:p(31,7,1),trail:p(35,11,1),flash:p(30,-3,1),swing:p(30,-1,1),follow:p(31,5,1)
    },{
      long:[p(-32.1,17.1),p(-29,15),p(-31.4,19.4),p(-32.6,14.6)],
      cross:[p(-25,19),p(-20.6,16.2,.3),p(-19,15),p(-19,16)],
      lane:[p(-29.5,5),p(-29,11)],link:[p(-12.5,13),p(-15,15)],
      choke:p(-29.5,5),connection:p(-12.5,13),spare:p(-25.6,17.6),
      ready:p(-27,7),trail:p(-25,11),flash:p(-29.5,5),swing:p(-29.5,5),follow:p(-29,11)
    }
  ],
  midUtility:{cart:p(5,-6.5,.45),flash:p(5,-6.5,.45),smoke:p(6,-7.5,.45),
    peek:[p(5,3,1),p(7,1,1),p(3,5,1),p(7,5,1)]},
  mid: [p(3,5,1),p(8.8,3,1),p(3,8.8,1),p(9,7,1)], midLook: [p(6, -18), p(5, -6.5, 0.45), p(14.6, -9, 0.45)],
};

/** Do bomb A para a Lavanderia, com um corredor curto no meio (tools/glb-mapa.mjs). */
const PORTAS: Door[] = [{ x0: 17.65, x1: 21.01, y0: 1.73, y1: 4.05, z: 5.505, to: -1 }, { x0: 17.65, x1: 21.01, y0: 1.73, y1: 4.05, z: 2.03, to: 1 }];

const SOLTOS = [p(-18, -12), p(-24, -20), p(-12, -20), p(-30, -2), p(-29, 8), p(-31, 20), p(-16, 20), p(6, -5, 0.6), p(15, -9, 0.47), p(16, -5, 0.99), p(29, -18), p(31, -1, 0.99), p(34, 16, 0.99), p(26.8, 10.6, 0.99), p(20, 13, 0.99), p(-4, 14), p(-10, 28.5, -2.52), p(30, 21, 0.99)].map((q) => ({ ...q, yaw: Math.atan2(q.x, q.z) }));

export function prison(day: Theme): GameMap {
  const theme: Theme = { ...day, sunDir: v3(-0.55, 0.52, 0.5), sun: 0xffe9cf, sunI: 3.9, sky: 0xd6e3f0, ground: 0xe6e8ea, ambI: 2.05, zenith: 0x5c8fc4, horizon: 0xdbe6ee, haze: 0xffe6c8, fog: 0xd6e2ec, fogNear: 50, fogFar: 190, clouds: 0.45 };
  const b = new MapBuilder(); divisa(b, DIVISA, -4, 14); teto(b, [-50, -36, 44, 40], 14, []);
  // telhados, marquises e topos de muro: ninguém fica em cima; o céu dos pátios é livre
  for (const [x0, z0, x1, z1, y] of [...telhados, [15, 8.3, 25.8, 8.5, 4.45], [9.4, 28.6, 12, 32.6, 2.5]]) prisma(b, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y, 14);
  prisma(b, [[12, -22.3], [18, -22.1], [20.2, -16.9], [20.2, -15.1], [12, -15.1]], -1, 14);
  const plan = { floors: planta(piso), from: b.solids.length }, T = ([[6, -28], [8.4, -27.6], [3.6, -28.4], [10.4, -29], [5, -30.6], [7.6, -30.6], [2.2, -30.4], [11.6, -27]] as const).map(([x, z]) => ({ ...p(x, z), yaw: Math.PI })), C = ([[8, 25], [10.4, 25.6], [5.6, 25.6], [12.4, 24], [7, 27.4], [9.4, 27.8], [4, 27.4], [12, 27]] as const).map(([x, z]) => ({ ...p(x, z), yaw: 0 }));
  const places = ([['A', 25.4, 9.4, 37.5, 18.6], ['B', -33.5, 12, -22, 23.6], ['Rotunda', -28.4, -32, -8.6, -10.4], ['Entrada da rotunda', -10.6, -26, -5.8, -20.6], ['Pátio norte', -8, -34, 20, -21.2], ['Pátio central', 0.6, -21.2, 11, 9.4], ['Beco da neve', 11, -15.4, 20, -7.4], ['Lavanderia', 11, -7.4, 25.6, 2], ['Pátio das cercas', 25, -7, 37.5, 9.4], ['Lago', 20, -28, 33.2, -7], ['Refeitório', -6.8, 0.4, 3.2, 9.8], ['Passagem', -13.4, 10.6, -6.4, 16.4], ['Guarita', 15.2, 5, 25.4, 20], ['Muralha', 21.8, 18.6, 39, 24.6], ['Cozinha', 2.4, 9.4, 15.2, 18.8], ['Túnel', -20, 23.4, -1.2, 31.2], ['Caldeira', -26, -7, -10, 1], ['Pátio oeste', -36.8, -12.4, -10.4, 12], ['Pátio B', -34, 10, -12, 27.6], ['Base CT', -7, 18.8, 26, 35.4]] as const).map(([name, x0, z0, x1, z1]) => ({ name, x0, z0, x1, z1 }));
  return { id: 'prison', name: 'Prison', kind: 'bomba', place: 'Prisão na neve', blurb: 'Atravesse a rotunda até o B ou contorne o lago gelado para tomar o A.', theme, solids: b.solids, props: b.props, ladders: b.ladders, shell: true, plan, play, places, doors: PORTAS, bounds: [-48, -36, 42, 38], spawns: [T, C], bombSpawns: [T, C], dmSpawns: [...T, ...C, ...SOLTOS], sites: [{ name: 'A', x0: 25.8, x1: 36.7, z0: 9.7, z1: 18.1, y: 1 }, { name: 'B', x0: -33, x1: -22.8, z0: 12.9, z1: 22.8, y: 0 }], painted: true };
}
