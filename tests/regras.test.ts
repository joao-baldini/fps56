import test from 'node:test';
import assert from 'node:assert/strict';
import { MAPS } from '../src/shared/maps/index.ts';
import { readyMap } from './malha.ts';
import { ECO, Match, type Client } from '../src/shared/match.ts';
import { v3 } from '../src/shared/math.ts';
import { Btn, DT } from '../src/shared/constants.ts';
import { WEAPONS, WEAPON_LIST, sells } from '../src/shared/weapons.ts';
import { patternAt } from '../src/shared/player.ts';
import type { GameEvent } from '../src/shared/protocol.ts';

const cmd = (c: Client, b = 0, sel = '', yaw = c.p.yaw, pitch = 0) => ({ seq: c.last.seq + 1, b, yaw, pitch, sel, rt: 1e9 });
const run = (m: Match, c: Client, n: number, b = 0, sel = '', yaw = c.p.yaw, pitch = 0): void => { for (let i = 0; i < n; i++) { m.pushCmds(c.p.id, [cmd(c, b, i ? '' : sel, yaw, pitch)]); m.tick(); } };
const kill = (m: Match, v: Client, a: Client, w = 'ak47'): void => m.hurt(v, a, 200, 0, w, { pos: v.p.pos, dir: v3(0, 0, -1) });
/** 2v2 com dinheiro: t e u são TR no primeiro lado. */
function bomb(): { m: Match; t: Client; u: Client; c: Client; d: Client } {
  const m = new Match({ map: readyMap('ladeira'), mode: 'bomba', economy: true, slots: [2, 2], seed: 4 }), t = m.addPlayer('t', 0), c = m.addPlayer('c', 1), u = m.addPlayer('u', 0), d = m.addPlayer('d', 1); return { m, t, u, c, d };
}
const live = (m: Match): void => { while (m.phase !== 'live') m.tick(); };

test('cada lado só compra as próprias armas', () => {
  const { m, t, c } = bomb(); t.p.money = c.p.money = 16000;
  assert.equal(t.p.guns[1]!.id, 'glock'); assert.equal(c.p.guns[1]!.id, 'usp');
  for (const w of ['m4a4', 'aug', 'inc', 'mp9', 'kit']) assert.ok(!m.buy(t, w), w); for (const w of ['ak47', 'molotov', 'mac10', 'g3sg1', 'tec9']) assert.ok(!m.buy(c, w), w);
  assert.ok(m.buy(t, 'ak47')); assert.ok(m.buy(c, 'm4a1s')); assert.ok(m.buy(c, 'kit')); assert.ok(m.buy(t, 'awp')); assert.equal(m.snapshot(t.p.id).shop.side, 0); assert.equal(m.snapshot(c.p.id).shop.side, 1);
  const f = new Match({ map: readyMap('poeira'), mode: 'duelo' }), x = f.addPlayer('x', 0); f.addPlayer('y', 1); assert.equal(f.snapshot(x.p.id).shop.side, -1); assert.ok(f.buy(x, 'm4a4') && f.buy(x, 'ak47'));
  assert.ok(sells(0, 'awp') && sells(1, 'awp'));
});

test('colete, capacete e kit: preços e devolução', () => {
  const { m, c } = bomb(); c.p.money = 3000;
  assert.ok(m.buy(c, 'vest')); assert.equal(c.p.money, 2350); assert.ok(m.buy(c, 'helmet')); assert.equal(c.p.money, 2000); assert.ok(m.buy(c, 'kit')); assert.equal(c.p.money, 1600);
  assert.ok(m.sell(c, 'kit')); assert.ok(!c.p.kit); assert.ok(m.sell(c, 'vest')); assert.equal(c.p.money, 3000); assert.equal(c.p.armor, 0); assert.ok(!c.p.helmet);
  c.p.armor = 40; c.p.helmet = true; assert.ok(m.buy(c, 'helmet')); assert.equal(c.p.money, 2350); m.sell(c, 'helmet'); assert.equal(c.p.armor, 40); assert.equal(c.p.money, 3000);
  assert.ok(m.buy(c, 'm4a4')); assert.equal(c.p.money, 100); c.p.guns[0]!.mag--; assert.ok(!m.sell(c, 'm4a4'), 'usada não volta');
});

test('economia do CS2: pistol perdido, sequência, CT por eliminação e recompensas', () => {
  const { m, t, u, c, d } = bomb(); live(m); assert.equal(t.p.money, 800);
  kill(m, t, c); assert.equal(c.p.money, 800 + 300 + 50); assert.equal(d.p.money, 850); kill(m, u, d, 'mp9');
  assert.equal(d.p.money, 850 + 600 + 50 + ECO.win); assert.equal(t.p.money, 800 + 1900); assert.deepEqual(m.lossStreak, [2, 0]);
  const pay = [2400, 2900, 3400, 3400]; for (const n of pay) { while (m.phase !== 'freeze') m.tick(); live(m); t.p.money = 0; kill(m, t, c); kill(m, u, c); if (m.round < 7) assert.equal(t.p.money, n); }
  assert.deepEqual(m.lossStreak, [4, 0]); while (m.phase !== 'freeze') m.tick(); live(m); c.p.money = 0; kill(m, c, t); kill(m, d, t); assert.deepEqual(m.lossStreak, [3, 1]); assert.equal(c.p.money, 1400);
  assert.deepEqual(['awp', 'xm1014', 'cz75', 'zeus', 'p90', 'mac10', 'nova', 'knife'].map((w) => WEAPONS[w].reward), [100, 600, 300, 100, 300, 600, 900, 1500]);
  assert.deepEqual(['m4a4', 'famas', 'mp7', 'mp5', 'bizon', 'inc'].map((w) => WEAPONS[w].price), [2900, 1950, 1400, 1400, 1300, 500]);
});

test('economia do CS2: bomba desarmada e tempo esgotado', () => {
  const a = bomb(); live(a.m); a.m.bomb = { ...a.m.bomb, state: 'planted', pos: { ...a.c.p.pos }, site: 'A', at: a.m.time, end: a.m.time + 40 }; a.t.p.bomb = a.u.p.bomb = false; a.c.p.kit = true; a.t.p.money = a.c.p.money = 0;
  run(a.m, a.c, 64 * 5.2, Btn.USE); assert.equal(a.m.bomb.state, 'defused'); assert.equal(a.c.p.money, 300 + 3500); assert.equal(a.t.p.money, 1900 + 600);
  const b = bomb(); live(b.m); kill(b.m, b.t, b.c); b.t.p.money = b.u.p.money = 0; while (b.m.phase === 'live') b.m.tick();
  assert.equal(b.t.p.money, 1900, 'morto recebe a derrota'); assert.equal(b.u.p.money, 0, 'vivo sem plantar não recebe');
});

test('tecla 4 passa pelas quatro granadas e volta à última escolhida', () => {
  const m = new Match({ map: readyMap('poeira'), mode: 'duelo' }), a = m.addPlayer('a', 0); m.addPlayer('b', 1); live(m); a.p.nades = { he: 1, flash: 1, smoke: 1, molotov: 1, inc: 0, decoy: 0 };
  const got: string[] = []; for (let i = 0; i < 5; i++) { run(m, a, 2, 0, '4'); got.push(a.p.nade); } assert.deepEqual(got, ['he', 'flash', 'smoke', 'molotov', 'he']);
  run(m, a, 2, 0, 'smoke'); run(m, a, 2, 0, '1'); run(m, a, 2, 0, '4'); assert.equal(a.p.nade, 'smoke');
});

test('luz de costas quase não cega', () => {
  const m = new Match({ map: readyMap('ringue'), mode: 'duelo' }), a = m.addPlayer('a', 0), b = m.addPlayer('b', 1); live(m); void b;
  const at = v3(a.p.pos.x, a.p.pos.y + 1.6, a.p.pos.z - 2), see = (yaw: number) => { a.p.yaw = yaw; a.p.pitch = 0; a.outbox = []; a.blindUntil = 0; (m as unknown as { flash(p: typeof at): void }).flash(at); return a.outbox.find((e): e is Extract<GameEvent, { k: 'flash' }> => e.k === 'flash')!; };
  const front = see(0); assert.ok(front.hold > 1.7 && front.hold + front.fade < 4.9 && front.power === 1); const back = see(Math.PI); assert.equal(back.hold, 0); assert.ok(back.fade < 1 && back.power <= 0.4); assert.equal(a.blindUntil, 0);
});

test('fuzis puxam 15% menos para os lados que a referência anterior', () => {
  const wide = (id: string) => { const x = WEAPONS[id].pattern.map((q) => q[0]); return Math.max(...x) - Math.min(...x); };
  // larguras medidas antes da mudança
  for (const [id, was] of Object.entries(BEFORE)) assert.ok(Math.abs(wide(id) / was - 0.85) < 1e-6, `${id} ${wide(id)}`);
});
const BEFORE: Record<string, number> = {galil: 2.949586729, famas: 2.84232903, ak47: 3.61994735, m4a4: 3.083658853, m4a1s: 2.681442481, sg553: 3.432246376, aug: 3.217730977};

test('practice: noclip, munição e granadas sem fim, compra em qualquer mapa', () => {
  for (const id of MAPS.todos) {
    const m = new Match({ map: readyMap(id), mode: 'practice', seed: 2 }), a = m.addPlayer('eu', 0); m.tick(); assert.equal(m.phase, 'live', id); assert.ok(a.p.alive && m.canBuy(a));
    assert.ok(m.buy(a, 'm4a4') && m.buy(a, 'ak47') && m.buy(a, 'he')); run(m, a, 80); const mag = a.p.guns[0]!.mag, s = a.p.shots; run(m, a, 200, Btn.FIRE); assert.ok(a.p.shots > s + 20); assert.equal(a.p.guns[0]!.mag, mag);
    for (let i = 0; i < 3; i++) { run(m, a, 60, 0, 'he'); run(m, a, 10, Btn.FIRE, '', a.p.yaw, 1); run(m, a, 12, 0, '', a.p.yaw, 1); assert.equal(a.p.nades.he, 1); assert.equal(a.p.slot, 4); }
    m.nades = []; const y = a.p.pos.y; run(m, a, 1, 0, 'noclip'); assert.ok(a.p.noclip); run(m, a, 128, Btn.JUMP); assert.ok(a.p.pos.y > y + 15, `${id}: sobe`); const z = { ...a.p.pos }; run(m, a, 64, 0); const h = a.p.pos.y; run(m, a, 64, 0); assert.ok(Math.abs(a.p.pos.y - h) < 0.02, 'para no ar');
    run(m, a, 64, Btn.FWD); assert.ok(Math.hypot(a.p.pos.x - z.x, a.p.pos.z - z.z) > 8); a.p.pos = { ...z, y: 5 }; a.p.pos.y = y + 0.2; run(m, a, 1, 0, 'noclip'); assert.ok(!a.p.noclip); run(m, a, 40); assert.ok(a.p.alive && m.phase === 'live');
  }
  const d = new Match({ map: readyMap('poeira'), mode: 'mata' }), x = d.addPlayer('x', 0); d.addPlayer('y', 1); run(d, x, Math.ceil(4 / DT), 0, 'noclip'); assert.ok(!x.p.noclip, 'só no practice');
});

test('pente sem fim: o recuo segue a tabela dentro do pente e nunca dá saltos depois', () => {
  for (const w of WEAPON_LIST) {
    if (w.pattern.length < 2 || w.mag < 2) continue;
    const at = (i: number) => patternAt(w, i, true), step = (i: number) => Math.hypot(at(i + 1)[0] - at(i)[0], at(i + 1)[1] - at(i)[1]);
    for (let i = 0; i < Math.min(w.mag, w.pattern.length); i++) { assert.deepEqual(at(i), w.pattern[i], w.id); assert.deepEqual(patternAt(w, i), w.pattern[i], w.id); }
    const inside = Math.max(...Array.from({ length: w.mag - 1 }, (_, i) => step(i)));
    for (let i = w.mag - 1; i < w.mag * 5; i++) assert.ok(step(i) <= inside + 1e-9, `${w.id}: salto de ${step(i).toFixed(2)} no tiro ${i + 1}`);
  }
});
