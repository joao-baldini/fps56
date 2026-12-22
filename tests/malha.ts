import { readFileSync } from 'node:fs';
import { getMap } from '../src/shared/maps/index.ts';
import { fit } from '../src/shared/maps/shell.ts';
import type { GameMap } from '../src/shared/maps/builder.ts';

/** Mapa pronto para a física; os importados leem a malha do disco. */
export function readyMap(id: string): GameMap {
  const map = getMap(id); if (map.shell) { const d = readFileSync(new URL(`../src/client/render/${id === 'mirage' ? id : 'mapas/' + id}.bin`, import.meta.url)); fit(map, d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) as ArrayBuffer); } return map;
}
