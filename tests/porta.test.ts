import test from 'node:test';
import assert from 'node:assert/strict';
import { readyMap } from './malha.ts';
import { Btn, STAND_H } from '../src/shared/constants.ts';
import { v3 } from '../src/shared/math.ts';
import { telhados } from '../src/shared/maps/prisonTelhados.ts';
import { World } from '../src/shared/world.ts';
import { Match } from '../src/shared/match.ts';
import { Bot } from '../src/shared/bot.ts';
import { initNav, navFor } from '../src/shared/nav.ts';

await initNav();
const map = readyMap('prison'), X = 19.33, mk = (mode: 'practice' | 'bomba') => new Match({ map, mode, world: new World(map.solids, map.ladders, map.doors), seed: 3, economy: false, slots: [1, 1] });
const cmd = (seq: number, b: number, yaw: number, pitch = 0) => ({ seq, b, yaw, pitch, sel: '', rt: 0 }) as never;

test("porta do A: fechada barra corpo, bala e visão; E abre, E fecha, e não fecha em cima de ninguém", () => {
  const m = mk('practice'), c = m.addPlayer('eu', 0), p = c.p; for (let i = 0; i < 8; i++) m.tick(); let s = 1;
  const press = (yaw: number, pitch = 0) => { m.pushCmds(p.id, [cmd(s++, 0, yaw, pitch)]); m.tick(); m.pushCmds(p.id, [cmd(s++, Btn.USE, yaw, pitch)]); m.tick(); for (let i = 0; i < 64; i++) { m.pushCmds(p.id, [cmd(s++, 0, yaw, pitch)]); m.tick(); } };
  const eye = v3(X, 3.2, 7), far = v3(X, 3.2, 3.8), put = (z: number, y = 1.76) => { p.pos = v3(X, y, z); p.vel = v3(); };
  assert.equal(m.world.clear(eye, far), false); put(7.2);
  for (let i = 0; i < 100; i++) { m.pushCmds(p.id, [cmd(s++, Btn.FWD, 0)]); m.tick(); } assert.ok(p.pos.z > 5.8, `atravessou a porta fechada: ${p.pos.z}`);
  press(Math.PI); assert.equal(m.doors, 0, 'abriu de costas'); press(0); assert.equal(m.doors, 1); assert.equal(m.world.clear(eye, far), true);
  // atravessa, abre a de dentro e desce até a Lavanderia sem pular
  put(3.6); press(0); assert.equal(m.doors, 3); put(7.2); for (let i = 0; i < 190; i++) { m.pushCmds(p.id, [cmd(s++, Btn.FWD, 0)]); m.tick(); } assert.ok(p.pos.z < 0 && p.pos.y < 1.05, `parou em ${p.pos.z.toFixed(2)}, ${p.pos.y.toFixed(2)}`);
  for (let i = 0; i < 260; i++) { m.pushCmds(p.id, [cmd(s++, Btn.FWD, Math.PI)]); m.tick(); } assert.ok(p.pos.z > 6, `não subiu de volta: ${p.pos.z.toFixed(2)}`);
  // parado no vão: a folha espera
  put(5.48); press(Math.PI / 2); put(5.1); press(1.9); const kept = m.doors & 1; assert.equal(kept, 1, 'fechou em cima do jogador');
  put(6); press(1); assert.equal(m.doors & 1, 0, 'mirando na folha aberta, E fecha');
});

test('bot abre as duas portas no caminho do A para a Lavanderia', () => {
  const m = mk('bomba'), nav = navFor(map, m.world), a = v3(X, 1.75, 8), b = v3(X, 0.99, -3), way = nav.path(a, b)!; assert.ok(way && nav.length(way) < 14, 'caminho não passa pela porta');
  const bot = new Bot(nav, 'dificil', 1), c = m.addPlayer('b', 0, bot); m.addPlayer('eu', 1); while (m.phase !== 'live') m.tick();
  const B = bot as unknown as { m: Match; c: typeof c; p: typeof c.p; go(q: typeof b, k: string): void; follow(): number; b: number; t: number }; c.p.pos = a; let seq = 1; bot.think(m, c); B.go(b, 'teste');
  for (let i = 0; i < 64 * 8 && c.p.pos.z > -1; i++) { B.b = 0; const k = B.follow() | B.b; c.p.prevB = c.last.b; (m as unknown as { stepClient(c: unknown, q: unknown): void }).stepClient(c, cmd(seq++, k, c.p.yaw)); (m as unknown as { tickN: number }).tickN++; }
  assert.equal(m.doors, 3); assert.ok(c.p.pos.z < 0, `parou em ${c.p.pos.z.toFixed(2)}`);
});

test('Prison: pulo livre em toda escada e pátio, sem telhado para ficar em cima', () => {
  const w = new World(map.solids, map.ladders), up = (x: number, y: number, z: number) => w.sweep(v3(x, y + STAND_H / 2 + 0.05, z), v3(x, y + STAND_H / 2 + 1.6, z), 0.4, STAND_H / 2, 0.4).fraction;
  // escada da plataforma do A, pátio do A, neve do meio
  for (const [x, y, z] of [[20, 1.75, 9.05], [17, 1.42, 9.62], [31, 0.99, 15], [6, 0.7, -9], [-28, 0.1, -3]]) assert.ok(up(x, y, z) > 0.75, `teto baixo em ${x}, ${z}`);
  // em cima de telhado, marquise e topo de muro o corpo não cabe
  for (const [x0, z0, x1, z1, y] of telhados) { const a = v3((x0 + x1) / 2, y + STAND_H / 2 + 0.05, (z0 + z1) / 2); assert.ok(w.sweep(a, a, 0.4, STAND_H / 2, 0.4).startSolid, `dá para ficar em ${a.x}, ${a.z}`); }
});
