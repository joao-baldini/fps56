import { full } from './partida.ts';
import { MAPS } from '../src/shared/maps/index.ts';

for (const id of MAPS.grande.filter((_, i) => i % 2 === 0)) full('mata', id);
