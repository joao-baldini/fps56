import test from 'node:test';
import assert from 'node:assert/strict';
import { getMap, MAP_IDS } from '../src/shared/maps/index.ts';
import { World } from '../src/shared/world.ts';
import { Nav } from '../src/shared/nav.ts';
import { Match } from '../src/shared/match.ts';
import { Bot } from '../src/shared/bot.ts';
import { makeGun, newPlayer, stepPlayer, type Cmd, type PlayerState, type StepCtx } from '../src/shared/player.ts';
import { Btn, DT, HULL, STAND_H, U } from '../src/shared/constants.ts';
import { len2d, v3 } from '../src/shared/math.ts';
import { armorSplit, traceBullet, bulletDamage, joints } from '../src/shared/combat.ts';
import { RECOIL_X, RECOIL_Y, WEAPONS, WEAPON_LIST } from '../src/shared/weapons.ts';
import { SPRAY, SPRAY_DEG } from '../src/shared/spray/data.ts';
import { stepNade, throwNade } from '../src/shared/nades.ts';
import type { ModeId } from '../src/shared/modes.ts';

const cmd = (seq: number, b: number): Cmd => ({ seq, b, yaw: 0, pitch: 0, sel: '', rt: 0 });
const flat = () => new World([]);

for (const id of MAP_IDS) test(`mapa ${id}: nascimentos livres, sem visão direta, tudo alcançável`, () => {
  const m = getMap(id), w = new World(m.solids, m.ladders), nav = new Nav(w, m);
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

const arena = () => new World([{ ...getMap('ringue').solids[0], verts: getMap('ringue').solids[0].verts.map((v) => v3(v.x * 9, v.y, v.z * 9)) }]);
const dude = (id = 'knife') => {
  const p = newPlayer(1, 'x', 0); p.alive = true; p.pos = v3(0, 0.001, 0);
  if (id !== 'knife') { const w = WEAPONS[id]; p.guns[w.slot - 1] = makeGun(id); p.slot = w.slot; }
  return p;
};
/** Roda `n` ticks com os botões dados. */
const run = (p: PlayerState, w: World, n: number, b: number | ((i: number) => number), yaw: (i: number) => number = () => 0, ctx: StepCtx = {}) => {
  for (let i = 0; i < n; i++) stepPlayer(p, { ...cmd(i + 1, typeof b === 'number' ? b : b(i)), yaw: yaw(i) }, w, DT, ctx);
};
const ups = (p: PlayerState) => len2d(p.vel) / U;

test('movimento: velocidades e altura do pulo iguais às do CS:GO', () => {
  const w = arena(), p = dude();
  run(p, w, 90, Btn.FWD); assert.ok(Math.abs(ups(p) - 250) < 1, `faca ${ups(p)}`);
  run(p, w, 90, Btn.FWD | Btn.WALK); assert.ok(Math.abs(ups(p) - 130) < 2, `andando ${ups(p)}`);
  run(p, w, 90, Btn.FWD | Btn.CROUCH); assert.ok(Math.abs(ups(p) - 85) < 2, `agachado ${ups(p)}`);
  const ak = dude('ak47'); run(ak, w, 90, Btn.FWD); assert.ok(Math.abs(ups(ak) - 215) < 1, `AK ${ups(ak)}`);
  const j = dude(); run(j, w, 5, 0); const y0 = j.pos.y; let top = 0;
  for (let k = 0; k < 60; k++) { run(j, w, 1, k ? 0 : Btn.JUMP); top = Math.max(top, j.pos.y - y0); }
  assert.ok(Math.abs(top / U - 55.8) < 1.5, `pulo ${top / U}`);
});

test('movimento: contra-strafe para bem antes de soltar a tecla', () => {
  const stop = (b: number) => { const w = arena(), p = dude('ak47'); run(p, w, 90, Btn.RIGHT); let n = 0; while (p.vel.x > 0.34 * 215 * U && n < 60) { run(p, w, 1, b); n++; } return n; };
  const counter = stop(Btn.LEFT), loose = stop(0);
  assert.ok(counter < loose * 0.7, `contra ${counter} ticks, soltando ${loose}`);
});

test('movimento: air strafe ganha velocidade e o chão devolve a 1,1x', () => {
  const w = arena(), p = dude(); run(p, w, 64, Btn.FWD);
  run(p, w, 40, (i) => (i === 0 ? Btn.JUMP | Btn.FWD : Btn.RIGHT), (i) => -i * 0.035);
  assert.ok(ups(p) > 262, `no ar ${ups(p)}`);
  const h = dude(); run(h, w, 64, Btn.FWD); run(h, w, 200, Btn.FWD | Btn.JUMP);
  assert.ok(h.onGround, 'segurar pulo não pode pular sozinho');
});

test('movimento: pular seguido cansa (stamina) e apertar agachar várias vezes também', () => {
  const w = arena(), p = dude(); run(p, w, 5, 0);
  const apex = () => { const y0 = p.pos.y; let top = 0; run(p, w, 1, Btn.JUMP); while (!p.onGround) { run(p, w, 1, 0); top = Math.max(top, p.pos.y - y0); } return top; };
  const a = apex(), b = apex(); assert.ok(b < a * 0.85, `primeiro ${a}, segundo ${b}`);
  const time = (spam: number) => { const q = dude(); run(q, w, 5, 0); for (let i = 0; i < spam; i++) { run(q, w, 2, Btn.CROUCH); run(q, w, 2, 0); } let n = 0; while (q.crouch < 1 && n < 400) { run(q, w, 1, Btn.CROUCH); n++; } return n; };
  assert.ok(time(0) >= 9 && time(0) <= 13, `agachar ${time(0)} ticks`); assert.ok(time(4) > time(0) * 1.8, `cansado ${time(4)} ticks`);
});

test('escada: sobe olhando para cima', () => {
  const m = getMap('porto'), w = new World(m.solids, m.ladders), l = m.ladders[0], p = dude();
  p.pos = v3(l.min.x + l.facing.x * 0.45, 0.01, (l.min.z + l.max.z) / 2);
  run(p, w, 110, Btn.FWD, () => (l.facing.x < 0 ? -Math.PI / 2 : Math.PI / 2)); // pitch 0: reto
  assert.ok(p.pos.y > 2.5, `altura ${p.pos.y}`);
});

test('jogadores são sólidos', () => {
  const w = arena(), p = dude(); run(p, w, 90, Btn.FWD, () => 0, { others: [{ pos: v3(0, 0, -3), crouch: 0 }] });
  assert.ok(p.pos.z > -3 + HULL * 2 - 0.01, `atravessou: ${p.pos.z}`);
});

test('granadas: força do arremesso, impulso da corrida e quique', () => {
  const w = arena(), fly = (str: number, vel = v3()) => { const n = throwNade(w, v3(0, 1.6, 0), 0, 0, vel, str); let i = 0; while (!stepNade(w, n).floor && i++ < 400); return -n.pos.z; };
  const far = fly(1), mid = fly(0.5), near = fly(0), boost = fly(1, v3(0, 0, -6.35));
  assert.ok(far > mid && mid > near && near > 1, `${far} ${mid} ${near}`); assert.ok(boost > far * 1.3, `correndo ${boost}`);
  const n = throwNade(w, v3(0, 1.6, 0), 0, 0, v3(), 1); let t = 0; while (!n.rest && t < 640) { stepNade(w, n); t++; }
  assert.ok(n.rest && n.pos.y < 0.1, `não parou em ${t} ticks`);
});

test('recuo: a M4A1-S segue a tabela do spray.training com o ajuste de 80% / 85%', () => {
  const w = arena(), p = dude('m4a1s'), t = SPRAY.m4a1s!.spray; run(p, w, 70, 0);
  let n = 0, up = 0, side = 0; run(p, w, 200, Btn.FIRE, () => 0, { onShot: () => { n++; if (n === 19) { up = p.py; side = p.px; } } });
  assert.equal(n, 20); assert.ok(Math.abs(up - t[19][1] * SPRAY_DEG * RECOIL_Y) < 0.05, `subiu ${up}`); assert.ok(Math.abs(side - t[19][0] * SPRAY_DEG * RECOIL_X) < 0.05, `foi ${side} para o lado`);
});

test('recuo dos fuzis: a M4A1-S é a mais leve e os outros ficam até 35% acima, em ordem', () => {
  const top = (id: string) => Math.max(...WEAPONS[id].pattern.map((q) => q[1])), wide = (id: string) => { const x = WEAPONS[id].pattern.map((q) => q[0]); return Math.max(...x) - Math.min(...x); };
  const ids = ['m4a1s', 'famas', 'galil', 'm4a4', 'aug', 'sg553', 'ak47'];
  for (let i = 1; i < ids.length; i++) { assert.ok(top(ids[i]) > top(ids[i - 1]), `${ids[i]} sobe ${top(ids[i])}`); assert.ok(wide(ids[i]) > wide(ids[i - 1])); }
  assert.ok(top('ak47') < top('m4a1s') * 1.36); assert.equal(WEAPONS.ak47.pattern.length, 30);
});

test('AWP e SSG: a mira fica no mesmo lugar depois do tiro', () => {
  for (const id of ['awp', 'ssg08']) {
    const w = arena(), p = dude(id); run(p, w, 90, 0); let n = 0;
    run(p, w, 300, (i) => (i === 0 ? Btn.ALT : i > 30 && i % 4 ? Btn.FIRE : 0), () => 0, { onShot: () => { n++; } });
    assert.ok(n >= 2); assert.equal(p.px, 0); assert.equal(p.py, 0);
  }
});

test('rajada, revólver e Zeus', () => {
  const w = arena(), shots = (id: string, b: (i: number) => number, n: number) => { const p = dude(id); if (id === 'zeus') { p.zeus = true; p.slot = 5; } run(p, w, 90, 0); let k = 0; run(p, w, n, b, () => 0, { onShot: () => { k++; } }); return k; };
  assert.equal(shots('famas', (i) => (i === 0 ? Btn.ALT : i > 20 ? Btn.FIRE : 0), 60), 3);
  assert.equal(shots('glock', (i) => (i === 0 ? Btn.ALT : i > 20 ? Btn.FIRE : 0), 60), 3);
  assert.equal(shots('r8', () => Btn.FIRE, 11), 0); assert.equal(shots('r8', () => Btn.FIRE, 16), 1); assert.equal(shots('r8', () => Btn.ALT, 2), 1);
  assert.equal(shots('zeus', (i) => (i % 2 ? Btn.FIRE : 0), 60), 1);
});

test('duelo grátis: colete, capacete e qualquer arma sem gastar', () => {
  const map = getMap('ringue'), m = new Match({ map, mode: 'duelo' }), a = m.addPlayer('a', 0), b = m.addPlayer('b', 1);
  for (const c of [a, b]) { assert.equal(c.p.armor, 100); assert.ok(c.p.helmet); }
  for (const w of WEAPON_LIST) if (!['knife', 'nade'].includes(w.cls)) { assert.ok(m.buy(a, w.id), w.id); assert.equal(a.p.money, 800); }
  const eco = new Match({ map, mode: 'duelo', economy: true }), c = eco.addPlayer('c', 0); eco.addPlayer('d', 1);
  assert.equal(c.p.armor, 0); assert.ok(!eco.buy(c, 'awp'));
});

test('dano: AK mata com um tiro na cabeça; M4A1-S contra capacete não', () => {
  const t = [{ id: 2, pose: { pos: v3(0, 0, -10), yaw: Math.PI, crouch: 0 } }];
  const shot = (id: string) => {
    const w = WEAPONS[id], r = traceBullet(flat(), v3(0, joints(0).head, 0), v3(0, 0, -1), w, t);
    assert.equal(r.hit?.part, 'head');
    return armorSplit(bulletDamage(w, r.hit!), w.armorPen, 'head', 100, true)[0];
  };
  assert.ok(shot('ak47') >= 100); assert.ok(shot('awp') >= 100); assert.ok(shot('m4a1s') < 100); assert.ok(shot('m4a4') < 100);
});

for (const mode of ['duelo', 'bomba', 'mata', 'corrida'] as ModeId[]) for (const id of MAP_IDS) test(`partida completa de bots: ${mode} em ${id}`, () => {
  const map = getMap(id), world = new World(map.solids, map.ladders), nav = new Nav(world, map), m = new Match({ map, mode, world, seed: 7, economy: mode === 'bomba' });
  const a = m.addPlayer('a', 0, new Bot(nav, 'dificil', 1)), b = m.addPlayer('b', 1, new Bot(nav, 'dificil', 2));
  const n: Record<string, number> = {};
  while (m.phase !== 'over' && m.time < 2400) { m.tick(); for (const e of m.snapshot(a.p.id).ev) { const k = e.k === 'round' ? `round:${e.reason}` : e.k; n[k] = (n[k] ?? 0) + 1; } b.outbox = []; }
  console.log(mode, id, Math.round(m.time) + 's', m.score.join('x'), 'kills', a.p.kills + b.p.kills, 'tiros', n.shot, JSON.stringify(Object.fromEntries(Object.entries(n).filter(([k]) => /round|plant|defus/.test(k)))));
  assert.equal(m.phase, 'over');
  assert.ok(a.p.kills + b.p.kills > 0, 'ninguém se encontrou');
});
