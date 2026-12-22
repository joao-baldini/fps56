import test from 'node:test';
import assert from 'node:assert/strict';
import { getMap } from '../src/shared/maps/index.ts';
import { initNav, navFor } from '../src/shared/nav.ts';
import { WEAPONS } from '../src/shared/weapons.ts';
import type { Shot } from '../src/shared/player.ts';
import { Match } from '../src/shared/match.ts';
import { Bot } from '../src/shared/bot.ts';
import { v3, dist } from '../src/shared/math.ts';
import { slim, unslim } from '../src/shared/protocol.ts';
import { DT } from '../src/shared/constants.ts';
import { VillaPlan } from '../src/shared/villaPlan.ts';
import type { Order } from '../src/shared/squad.ts';

await initNav();
const map = getMap('azulejo');
function duel() {
  const m = new Match({ map, mode: 'bomba', economy: false, seed: 1 });
  const brain = new Bot(navFor(map, m.world), 'pro', 1);
  const tr = m.addPlayer('tr', 0), ct = m.addPlayer('ct', 1, brain);
  m.phase = 'live'; m.phaseEnd = 120;
  tr.p.pos = v3(31, 0, -6);
  ct.p.pos = v3(31, 0, -19); ct.p.yaw = Math.PI;
  brain.onRound(m, ct);
  assert.ok(m.world.clear(v3(31, 1.6, -19), v3(31, 1.6, -6)));
  return { m, tr, ct };
}

test('flash frontal interrompe a mira, sinaliza pela rede e provoca fuga', () => {
  const { m, tr, ct } = duel();
  m.nades.push({ id: 500, owner: tr.p.id, kind: 'flash', born: -2, next: 0, rest: true, vel: v3(), pos: v3(31, 1.6, -13) });
  m.tick();
  const blinded = () => unslim(slim(m.snapshot(tr.p.id).players))?.find(p => p.id === ct.p.id)?.blinded;
  assert.ok(ct.blindUntil > m.time + 2);
  assert.equal(blinded(), true);
  const start = { ...ct.p.pos };
  for (let i = 0; i < 30; i++) m.tick();
  assert.ok(dist(start, ct.p.pos) > 0.5);
  assert.equal(tr.p.hp, 100);
  while (m.time < ct.blindUntil) m.tick();
  assert.equal(blinded(), false);
});

test('smoke entre jogadores bloqueia visão do profissional', () => {
  const { m, tr, ct } = duel();
  m.smokes.push({ id: 501, kind: 'smoke', pos: v3(31, 1.4, -12), start: 0, end: 10, r: 3.65 });
  for (let i = 0; i < 60; i++) {
    assert.ok(m.smoked(ct.p.pos, tr.p.pos));
    m.tick();
    assert.equal(ct.p.shots, 0);
  }
  assert.equal(tr.p.hp, 100);
});

test('split 3+2 nos dois pontos e cobertura CT distribuída sem informação', () => {
  const m = new Match({ map, mode: 'bomba', seed: 1 });
  const team = Array.from({ length: 5 }, (_, i) => m.addPlayer(String(i), 0));
  m.addPlayer('defesa', 1);
  for (const site of [0, 1]) {
    const orders: Order[] = [];
    new VillaPlan(1, 0).attack(m, team, team[4], site, (_, o) => orders.push(o), () => {});
    assert.equal(orders.filter(o => Math.abs(o.to.x) < 10).length, 2);
    assert.equal(orders.filter(o => Math.abs(o.to.x) > 20).length, 3);
  }
  for (let seed = 0; seed < 5; seed++) {
    const posts: Order[] = [];
    new VillaPlan(1, seed).defend(m, team, new Map(), (_, o) => posts.push(o));
    for (const site of [0, 1, undefined]) {
      const n = posts.filter(o => o.site === site).length;
      assert.ok(n >= 1 && n <= 2);
    }
  }
});

test('rajada agendada antes da smoke só causa dano com passagem livre', () => {
  const { m, tr, ct } = duel();
  const shot = { weapon: WEAPONS.ak47, origin: v3(31, 1.3, -19), dirs: [v3(0, 0, 1)], seed: 1 };
  const server = m as unknown as { fire(player: typeof ct, s: Shot, t: number): void };
  tr.protUntil = 0;
  m.smokes.push({ id: 502, kind: 'smoke', pos: v3(31, 1.4, -12), start: m.time, end: m.time + 10, r: 3.65 });
  server.fire(ct, shot, m.time);
  assert.equal(tr.p.hp, 100);
  m.smokes.length = 0;
  server.fire(ct, shot, m.time);
  assert.ok(tr.p.hp < 100);
});

test('defesa varia postos com visão livre e só abre em dupla após a flash', () => {
  const m = new Match({ map, mode: 'bomba', seed: 1 });
  const team = Array.from({ length: 5 }, (_, i) => m.addPlayer(String(i), 1));
  m.addPlayer('tr', 0);
  m.phase = 'live';
  const positions = new Set<string>(), jobs = new Set<string>();
  for (let seed = 0; seed < 50; seed++) {
    m.tickN = Math.round((m.liveAt + 6)/DT);
    const plan = new VillaPlan(1, seed);
    const orders = new Map<number,Order>();
    const update = () => plan.defend(m,team,new Map(),(c,o)=>orders.set(c.p.id,o));
    update();
    for (const c of team) {
      const o = orders.get(c.p.id)!;
      const eye = { ...o.to, y: 1.57 }, center = { ...o.to, y: 0.94 };
      assert.ok(!m.world.sweep(center,center,0.42,0.9,0.42).startSolid, JSON.stringify(o.to));
      assert.ok(o.look?.some(p=>m.world.clear(eye,{...p,y:p.y+1.5})), o.key);
      positions.add(JSON.stringify(o.to));
      if (o.priority) jobs.add(o.priority);
      c.p.pos = { ...o.to };
    }
    update();
    const support = team.find(c=>orders.get(c.p.id)?.priority==='flash');
    if (!support) continue;
    assert.ok(orders.get(support.p.id)?.flash);
    assert.ok(![...orders.values()].some(o=>o.key.endsWith('-pair')));
    m.nades = [{ id: 901, owner: support.p.id, kind: 'flash', born: m.time, next: 0, rest: false, vel: v3(), pos: v3() }];
    plan.listen(m,1);
    m.nades = [];
    m.tickN += Math.round(2.4/DT);
    update();
    assert.equal([...orders.values()].filter(o=>o.key.endsWith('-pair')).length,2);
  }
  assert.ok(positions.size >= 18);
  assert.deepEqual(jobs,new Set(['inc','smoke','flash','he']));
});
