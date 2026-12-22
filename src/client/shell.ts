import { fit } from '../shared/maps/shell.ts';
import { hasShell } from '../shared/world.ts';
import type { GameMap } from '../shared/maps/builder.ts';

let coming: Promise<ArrayBuffer> | undefined;
/** Malha da Santorini: a mesma que se vê é a que para a bala e o corpo. Baixa uma vez só. */
export const meshData = (): Promise<ArrayBuffer> => (coming ??= fetch(new URL('./render/mirage.bin', import.meta.url)).then((r) => { if (!r.ok) throw new Error('Mirage HTTP ' + r.status); return r.arrayBuffer(); }).catch((e: unknown) => { coming = undefined; throw e; }));

export const mapReady = (map: GameMap): boolean => !map.shell || hasShell(map.solids);
/** Mapas com malha própria só valem depois que ela chega: sem ela não haveria chão. */
export async function loadMap(map: GameMap): Promise<GameMap> { if (!mapReady(map)) fit(map, await meshData()); return map; }
