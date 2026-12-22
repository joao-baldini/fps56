import test from 'node:test';
import assert from 'node:assert/strict';
import { full } from './partida.ts';
import { getMap, MAPS } from '../src/shared/maps/index.ts';
import { Match } from '../src/shared/match.ts';

for (const id of MAPS.duelo) { full('duelo', id); full('corrida', id); }
for (const id of MAPS.grande) full('mata', id);
full('duelo', 'poeira', { slots: [2, 5], target: 5 }); full('duelo', 'medina', { slots: [8, 8], target: 3 });

test('equipes de tamanho livre: trocar, sair e entrar no meio não quebra a partida', () => {
  const m = new Match({ map: getMap('poeira'), mode: 'duelo', slots: [2, 3] }), a = m.addPlayer('a', 0), b = m.addPlayer('b', 1), c = m.addPlayer('c', 1);
  assert.equal(m.phase, 'freeze'); const pos = [a, b, c].map((x) => x.p.pos); assert.ok(pos.every((p, i) => pos.every((q, j) => i === j || Math.hypot(p.x - q.x, p.z - q.z) > 0.8)), 'nasceram juntos');
  assert.equal(m.switchTeam(a.p.id), false, 'não pode esvaziar a equipe'); m.action(c.p.id, { a: 'team' }); assert.equal(c.p.team, 0); assert.ok(c.p.alive);
  m.phaseEnd = 0; m.tick(); assert.equal(m.phase, 'live'); const d = m.addPlayer('d', 1); assert.equal(d.p.alive, false, 'quem entra no meio espera a próxima rodada');
  m.removePlayer(b.p.id); assert.equal(m.phase, 'post'); m.phaseEnd = 0; m.tick(); assert.equal(m.round, 2); assert.ok(d.p.alive);
  m.hold = true; m.removePlayer(d.p.id); assert.equal(m.phase, 'wait'); m.addPlayer('e', 1); assert.equal(m.phase, 'freeze'); assert.deepEqual(m.score, [0, 0]);
});
test('muita gente numa base pequena: ninguém nasce preso ou em cima do outro', () => {
  for (const id of [...MAPS.duelo, ...MAPS.bomba]) {
    const m = new Match({ map: getMap(id), mode: 'duelo', slots: [8, 8] }); for (let i = 0; i < 16; i++) m.addPlayer(`p${i}`, i % 2); m.begin(); const l = [...m.clients.values()].map((c) => c.p);
    for (const p of l) for (const q of l) if (p !== q) assert.ok(Math.hypot(p.pos.x - q.pos.x, p.pos.z - q.pos.z) > 0.8, `${id}: ${p.name} e ${q.name}`);
  }
});
