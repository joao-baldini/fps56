import test from 'node:test';
import assert from 'node:assert/strict';
import { readyMap } from './malha.ts';
import { full } from './partida.ts';
import { Match } from '../src/shared/match.ts';
import { MODES, rival } from '../src/shared/modes.ts';
import { World } from '../src/shared/world.ts';
import { initNav, navFor } from '../src/shared/nav.ts';
import { dist2d, v3 } from '../src/shared/math.ts';

await initNav();
const live = (m: Match): void => { while (m.phase !== 'live') m.tick(); };
const kill = (m: Match, v: number, a: number): void => { (m as unknown as { kill(...x: unknown[]): void }).kill(m.clients.get(v), m.clients.get(a), 'ak47', { pos: v3(), dir: v3(0, 0, 1) }); };

test('TDM tem aliados; no mata-mata todos são inimigos', () => {
  const a = { id: 1, team: 0 }, b = { id: 2, team: 0 }, c = { id: 3, team: 1 };
  assert.deepEqual([rival(MODES.tdm, a, b), rival(MODES.tdm, a, c), rival(MODES.mata, a, b), rival(MODES.mata, a, c), rival(MODES.mata, a, a)], [false, true, true, true, false]);
  for (const mode of ['tdm', 'mata'] as const) {
    const m = new Match({ map: readyMap('usina'), mode }), p = [m.addPlayer('a', 0), m.addPlayer('b', 0), m.addPlayer('c', 1)].map((x) => x.p); live(m);
    const other = m.snapshot(p[0].id).players.find((x) => x.id === p[1].id)!; assert.equal(other.hp, mode === 'tdm' ? 100 : 0, 'vida só aparece para aliado');
  }
});
test('mata-mata: cada um soma o seu e vence quem chega primeiro; não há equipe para trocar', () => {
  const m = new Match({ map: readyMap('usina'), mode: 'mata', target: 3 }), [a, b, c] = [m.addPlayer('a', 0), m.addPlayer('b', 0), m.addPlayer('c', 1)].map((x) => x.p.id); live(m);
  assert.equal(m.switchTeam(a), false); for (const [v, k] of [[b, a], [c, b], [a, c], [b, a]]) { kill(m, v, k); while (!m.clients.get(v)!.p.alive) m.tick(); }
  assert.deepEqual([m.score[0], m.phase], [2, 'live']); kill(m, c, a); assert.deepEqual([m.phase, m.winner], ['over', a]);
});
test('mata-mata: sair não encerra enquanto houver dois jogadores', () => {
  const m = new Match({ map: readyMap('usina'), mode: 'mata' }), [a, b, c] = [m.addPlayer('a', 0), m.addPlayer('b', 0), m.addPlayer('c', 1)].map((x) => x.p.id); live(m);
  m.removePlayer(c); assert.equal(m.phase, 'live'); m.removePlayer(b); assert.deepEqual([m.phase, m.winner], ['over', a]);
});
test('TDM: nasce na ponta do próprio time e troca de ponta na metade do placar', () => {
  const map = readyMap('hangar'), m = new Match({ map, mode: 'tdm', target: 4 }), a = m.addPlayer('a', 0), b = m.addPlayer('b', 1), home = (t: number, p: { x: number; z: number }) => Math.min(...map.spawns[t].map((s) => dist2d({ ...s }, { ...p, y: 0 }))); live(m);
  assert.ok(home(0, a.p.pos) < 1 && home(1, b.p.pos) < 1); kill(m, b.p.id, a.p.id); while (!b.p.alive) m.tick(); assert.ok(home(1, b.p.pos) < 1); assert.deepEqual(m.sides, [0, 1]);
  kill(m, b.p.id, a.p.id); assert.deepEqual(m.sides, [1, 0]);
});
test('Hangar: todo nascimento está livre, no chão e ligado aos outros', () => {
  const map = readyMap('hangar'), w = new World(map.solids, map.ladders), nav = navFor(map, w); assert.ok(map.dmSpawns.length >= 24);
  for (const s of map.dmSpawns) {
    const c = v3(s.x, s.y + 0.95, s.z); assert.ok(!w.sweep(c, c, 0.4064, 0.9144, 0.4064).startSolid, `preso em ${s.x},${s.z}`); assert.ok(w.sweep(c, v3(c.x, c.y - 1, c.z), 0.4064, 0.9144, 0.4064).fraction < 0.2, `no ar em ${s.x},${s.z}`);
    const end = nav.path(v3(-36, 0, -10), v3(s.x, s.y, s.z))?.at(-1); assert.ok(end && dist2d(end, v3(s.x, 0, s.z)) < 1, `sem caminho até ${s.x},${s.z}`);
  }
  for (const n of nav.nodes) assert.ok(n.pos.y < 5.2, `alto demais: ${n.pos.x},${n.pos.y},${n.pos.z}`);
});
full('tdm', 'hangar', { target: 100 });
full('tdm', 'toscana', { target: 100 });
