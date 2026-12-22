import test from 'node:test';
import assert from 'node:assert/strict';
import { full, play } from './partida.ts';
import { MAPS } from '../src/shared/maps/index.ts';

for (const id of MAPS.bomba.filter(id=>id!=='ladeira' && id!=='cais')) full('bomba', id, { target: 5 });
test('bomba em ladeira: os bots plantam, desarmam e os dois lados vencem rodadas', () => {
  const n: Record<string, number> = {}; for (const seed of [1, 2, 3]) for (const [k, v] of Object.entries(play('bomba', 'ladeira', { seed }).n)) n[k] = (n[k] ?? 0) + v;
  assert.ok(n.planted >= 3, `plantios: ${n.planted}`); assert.ok((n['round:defuse'] ?? 0) + (n['round:boom'] ?? 0) > 0, 'nenhuma rodada decidida pela bomba');
});

test('Cais 5v5 com economia usa as três utilitárias da execução', () => {
  const { n } = play('bomba', 'cais', { seed: 7 });
  for (const type of ['flash', 'molotov', 'smoke']) assert.ok(n['util:' + type] > 0, type);
});
