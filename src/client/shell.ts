import { fit } from '../shared/maps/shell.ts';
import { hasShell } from '../shared/world.ts';
import type { GameMap } from '../shared/maps/builder.ts';

const FILES: Record<string, URL> = { mirage: new URL('./render/mirage.bin', import.meta.url), prison: new URL('./render/mapas/prison.bin', import.meta.url), hangar: new URL('./render/mapas/hangar.bin', import.meta.url) };
const coming = new Map<string, Promise<ArrayBuffer>>();
/** Malha de um mapa importado: a mesma que se vê é a que para a bala e o corpo. Baixa uma vez só. */
export function meshData(id: string): Promise<ArrayBuffer> {
  let p = coming.get(id); if (!p) coming.set(id, (p = fetch(FILES[id]).then((r) => { if (!r.ok) throw new Error(`${id} HTTP ${r.status}`); return r.arrayBuffer(); }).catch((e: unknown) => { coming.delete(id); throw e; }))); return p;
}

export const mapReady = (map: GameMap): boolean => !map.shell || hasShell(map.solids);
/** Mapas com malha própria só valem depois que ela chega: sem ela não haveria chão. */
export async function loadMap(map: GameMap): Promise<GameMap> { if (!mapReady(map)) fit(map, await meshData(map.id)); return map; }
