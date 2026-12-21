import test from 'node:test';
import assert from 'node:assert/strict';
import { getMap, MAP_IDS } from '../src/shared/maps/index.ts';
import { World } from '../src/shared/world.ts';
import { Nav } from '../src/shared/nav.ts';
import { Match } from '../src/shared/match.ts';
import { Bot } from '../src/shared/bot.ts';
import { newPlayer, stepPlayer, type Cmd } from '../src/shared/player.ts';
import { Btn, DT, HULL, STAND_H } from '../src/shared/constants.ts';
import { len2d, v3 } from '../src/shared/math.ts';
import { armorSplit, traceBullet, bulletDamage, joints } from '../src/shared/combat.ts';
import { WEAPONS } from '../src/shared/weapons.ts';
import type { ModeId } from '../src/shared/modes.ts';

const cmd = (seq: number, b: number): Cmd => ({ seq, b, yaw: 0, pitch: 0, sel: '', rt: 0 });
const flat = () => new World([]);

for (const id of MAP_IDS) test(`mapa ${id}: nascimentos livres, sem visão direta, tudo alcançável`, () => {
  const m = getMap(id), w = new World(m.solids), nav = new Nav(w, m);
  const all = [...m.spawns.flat(), ...m.bombSpawns.flat(), ...m.dmSpawns];
  for (const s of all) {
    const c = v3(s.x, s.y + 0.02 + STAND_H / 2, s.z);
    assert.ok(!w.sweep(c, c, HULL, STAND_H / 2, HULL).startSolid, `nascimento preso em ${s.x},${s.z}`);
    assert.ok(nav.path(all[0], s), `sem caminho até ${s.x},${s.z}`);
  }
  for (const pair of [m.spawns, m.bombSpawns]) for (const a of pair[0]) for (const b of pair[1]) {
    assert.ok(!w.clear(v3(a.x, 1.6, a.z), v3(b.x, 1.6, b.z)), `visão direta ${a.x},${a.z} -> ${b.x},${b.z}`);
  }
  for (const s of m.sites) assert.ok(nav.path(all[0], v3((s.x0 + s.x1) / 2, s.y, (s.z0 + s.z1) / 2)), `ponto ${s.name}`);
});

test('movimento: velocidade máxima e altura do pulo iguais às do CS', () => {
  const m = getMap('ringue'), w = new World([{ ...m.solids[0] }]), p = newPlayer(1, 'x', 0);
  p.alive = true; p.pos = v3(0, 0.001, 9);
  let i = 1;
  for (; i < 90; i++) stepPlayer(p, cmd(i, Btn.FWD), w, DT, {});
  assert.ok(Math.abs(len2d(p.vel) - 6.35) < 0.1, `velocidade ${len2d(p.vel)}`);
  p.vel = v3(); const y0 = p.pos.y; let top = 0;
  for (let k = 0; k < 60; k++) { stepPlayer(p, cmd(i++, k ? 0 : Btn.JUMP), w, DT, {}); top = Math.max(top, p.pos.y - y0); }
  assert.ok(Math.abs(top - 1.447) < 0.05, `pulo ${top}`);
});

test('dano: AK mata com um tiro na cabeça; M4A1-S contra capacete não', () => {
  const t = [{ id: 2, pose: { pos: v3(0, 0, -10), yaw: Math.PI, crouch: 0 } }];
  const shot = (id: string) => {
    const w = WEAPONS[id], r = traceBullet(flat(), v3(0, joints(0).head, 0), v3(0, 0, -1), w, t);
    assert.equal(r.hit?.part, 'head');
    return armorSplit(bulletDamage(w, r.hit!), w.armorPen, 'head', 100, true)[0];
  };
  assert.ok(shot('ak47') >= 100); assert.ok(shot('algoz') >= 100); assert.ok(shot('m4') < 100);
});

for (const mode of ['duelo', 'bomba', 'mata', 'corrida'] as ModeId[]) for (const id of MAP_IDS) test(`partida completa de bots: ${mode} em ${id}`, () => {
  const map = getMap(id), world = new World(map.solids), nav = new Nav(world, map), m = new Match({ map, mode, world, seed: 7 });
  const a = m.addPlayer('a', 0, new Bot(nav, 'dificil', 1)), b = m.addPlayer('b', 1, new Bot(nav, 'dificil', 2));
  const n: Record<string, number> = {};
  while (m.phase !== 'over' && m.time < 2400) { m.tick(); for (const e of m.snapshot(a.p.id).ev) { const k = e.k === 'round' ? `round:${e.reason}` : e.k; n[k] = (n[k] ?? 0) + 1; } b.outbox = []; }
  console.log(mode, id, Math.round(m.time) + 's', m.score.join('x'), 'kills', a.p.kills + b.p.kills, 'tiros', n.shot, JSON.stringify(Object.fromEntries(Object.entries(n).filter(([k]) => /round|plant|defus/.test(k)))));
  assert.equal(m.phase, 'over');
  assert.ok(a.p.kills + b.p.kills > 0, 'ninguém se encontrou');
});
