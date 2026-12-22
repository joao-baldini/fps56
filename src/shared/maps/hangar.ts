import { v3 } from '../math.ts';
import { MapBuilder, type GameMap, type Spawn, type Theme } from './builder.ts';
import { planta, teto } from './importado.ts';
import { piso } from './hangarPiso.ts';

/** Galpão de carga, 98 por 42 m, com contêineres empilhados. As duas metades são quase iguais, giradas meia volta. */
const at = (x: number, z: number): Spawn => ({ x, y: 0.03, z, yaw: Math.atan2(x, z) });
/** Pontas do galpão, atrás da divisória: uma equipe de cada lado. */
const T = [[-36, -10], [-34, -8], [-38, -8], [-36, -6], [-38, -4], [-38, -14], [-36, -16], [-36, -2]].map(([x, z]): Spawn => ({ x, y: 0.03, z, yaw: -Math.PI / 2 }));
const C = [[36, 8], [38, 10], [38, 6], [36, 12], [38, 14], [36, 16], [38, 2], [38, 12]].map(([x, z]): Spawn => ({ x, y: 0.03, z, yaw: Math.PI / 2 }));
/** Pontos soltos do mata-mata, com folga em volta. */
const MEIO = [[-8, 0], [26, 4], [8, -14], [22, -12], [-2, 12], [-16, -10], [-26, -4], [-28, 8], [-28, -16], [8, 0], [-18, 16], [28, 16], [-4, -10], [18, 16], [-20, 0], [20, -2], [8, 16]];

export function hangar(day: Theme): GameMap {
  // a luz de dentro já vem gravada na malha: sol alto pelas claraboias e bastante ambiente
  const theme: Theme = { ...day, sunDir: v3(-0.35, 0.8, 0.45), sun: 0xfff0d8, sunI: 2.6, sky: 0xe4ebf2, ground: 0xd9d2c8, ambI: 2.2, zenith: 0x4f86c0, horizon: 0xe3e6e4, haze: 0xf6ead2, fog: 0xdcdcd6, fogNear: 60, fogFar: 220, clouds: 0.35 };
  // de pé em cima de um contêiner cabe, com pulo; o segundo andar de contêineres e as vigas ficam fora do alcance
  const b = new MapBuilder(), box = [-49, -21, 49, 21]; teto(b, box, 6.4, []);
  return {
    id: 'hangar', name: 'Hangar', kind: 'tdm', place: 'Galpão de carga', blurb: 'Contêineres empilhados, pranchas ligando os tetos e uma ponta para cada equipe.', theme,
    solids: b.solids, props: b.props, ladders: b.ladders, shell: true, painted: true, bounds: [-49, -21, 49, 21], plan: { floors: planta(piso), from: b.solids.length },
    spawns: [T, C], bombSpawns: [T, C], dmSpawns: [...T, ...C, ...MEIO.map(([x, z]) => at(x, z))], sites: [],
    places: [
      { name: 'Doca oeste', x0: -49, x1: -31, z0: -21, z1: 21 }, { name: 'Doca leste', x0: 31, x1: 49, z0: -21, z1: 21 }, { name: 'Pátio central', x0: -14, x1: 14, z0: -6, z1: 6 },
      { name: 'Corredor norte', x0: -31, x1: 31, z0: -21, z1: -6 }, { name: 'Corredor sul', x0: -31, x1: 31, z0: 6, z1: 21 }, { name: 'Contêineres oeste', x0: -31, x1: -14, z0: -6, z1: 6 }, { name: 'Contêineres leste', x0: 14, x1: 31, z0: -6, z1: 6 },
    ],
  };
}
