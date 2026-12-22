import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanAction, cleanCmds, cleanName, newCode, pack, readCode, unpack, NET_VERSION, type ToGuest, type ToHost } from '../src/shared/net.ts';
import { GuestSession, LocalSession, loadBots } from '../src/client/session.ts';
import type { Wire } from '../src/client/net.ts';
import { readyMap } from './malha.ts';
import { slim, unslim } from '../src/shared/protocol.ts';
import { Btn, DT } from '../src/shared/constants.ts';
import type { Cmd } from '../src/shared/player.ts';
import { Match } from '../src/shared/match.ts';

await loadBots();
test('código da sala: aceita minúsculas, traço, espaço e link', () => {
  for (let i = 0; i < 200; i++) { const c = newCode(); assert.equal(readCode(c), c); assert.equal(readCode(` ${c.slice(0, 2).toLowerCase()}-${c.slice(2)} `), c); assert.equal(readCode(`https://x.dev/fps56/?sala=${c}#a`), c); }
  for (const bad of ['', 'ABC', 'ABCDEFG', 'AB1OI']) assert.equal(readCode(bad), '');
});
test('mensagens de fora não trazem HTML, protótipo nem números inválidos', () => {
  const m = unpack<ToHost>('{"t":"hi","v":3,"name":"<img src=x onerror=1>","__proto__":{"x":1}}')!;
  assert.ok(m.t === 'hi' && !/[<>]/.test(m.name)); assert.equal((m as unknown as { x?: number }).x, undefined);
  for (const s of ['', 'null', '[]', '{', '3', 7]) assert.equal(unpack(s), null);
  assert.equal(cleanCmds([{ seq: 1, b: 0, yaw: NaN, pitch: 0, rt: 0 }, null, 'x', { seq: 2, b: 1, yaw: 0, pitch: 0, rt: 0, sel: 9 }]).length, 1);
  assert.equal(cleanCmds(Array(999).fill({ seq: 1, b: 0, yaw: 0, pitch: 0, rt: 0 })).length, 32);
  assert.equal(cleanAction({ a: 'buy', item: 'toString' }), null); assert.equal(cleanAction({ a: 'explode' }), null); assert.deepEqual(cleanAction({ a: 'buy', item: 'awp', z: 1 }), { a: 'buy', item: 'awp' });
  assert.equal(cleanName('<b>Zé</b>'), 'bZé/b'); assert.equal(cleanName(null), 'Jogador');
});

test('faca: o convidado escolhe a aparência, o anfitrião mostra e valor inválido vira a padrão', () => {
  assert.deepEqual(cleanAction({ a: 'knife', item: 'karambit' }), { a: 'knife', item: 'karambit' }); assert.deepEqual(cleanAction({ a: 'knife', item: 'constructor' }), { a: 'knife', item: 'padrao' });
  const h = new LocalSession(readyMap('ringue'), 'duelo', { name: 'A', economy: false }); h.act({ a: 'knife', item: 'butterfly' }); h.step({ seq: 1, b: 0, yaw: 0, pitch: 0, sel: '', rt: 0 });
  assert.equal(h.snap.players.find((p) => p.id === h.me.id)!.knife, 'butterfly');
});

/** Fio de mentira com atraso em ticks e perda no canal rápido. */
function link(delay: number, loss: number): { a: Wire; b: Wire; tick(): void } {
  let n = 0, seed = 7; const q: { at: number; to: Wire; s: string }[] = [], rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const mk = (): Wire => ({ rel: () => {}, fast: () => {}, onmsg: () => {}, onclose: () => {}, close: () => {} }), a = mk(), b = mk();
  for (const [x, y] of [[a, b], [b, a]]) { x.rel = (s) => { q.push({ at: n + delay, to: y, s }); }; x.fast = (s) => { if (rand() >= loss) q.push({ at: n + delay, to: y, s }); }; x.close = () => y.onclose(); }
  return { a, b, tick() { n++; for (let i = 0; i < q.length;) if (q[i].at <= n) { const [m] = q.splice(i, 1); m.to.onmsg(m.s); } else i++; } };
}
test('sala: convidado com 125 ms de ida e volta e 10 % de perda anda, atira e acerta igual ao anfitrião', () => {
  const l = link(4, 0.1), map = readyMap('ringue'); let go: Extract<ToGuest, { t: 'go' }> | null = null;
  l.b.onmsg = (s) => { const m = unpack<ToGuest>(s); if (m?.t === 'go') go = m; };
  const h = new LocalSession(map, 'duelo', { name: 'A', economy: false, guest: { name: 'B', wire: l.a } }); for (let i = 0; i < 5; i++) l.tick();
  assert.ok(go); const f = go as Extract<ToGuest, { t: 'go' }>; assert.equal(f.v, NET_VERSION); const g = new GuestSession(map, 'duelo', f.snap, l.b); assert.equal(g.me.id, 2);
  let seq = 0, worst = 0; const turn = (b: number, yaw = g.me.yaw, pitch = 0): void => { const c = (x: number, y: number, p: number, rt: number): Cmd => ({ seq, b: x, yaw: y, pitch: p, sel: '', rt }); seq++; h.step(c(0, h.me.yaw, 0, h.rt)); l.tick(); g.step(c(b, yaw, pitch, g.rt)); g.advance(DT, 1); };
  assert.ok(g.snap.m.free); g.act({ a: 'buy', item: 'awp' }); for (let i = 0; i < 30; i++) turn(0); assert.equal(g.me.guns[0]?.id, 'awp'); assert.ok(g.me.helmet && g.me.armor === 100);
  h.match.phaseEnd = 0; for (let i = 0; i < 80; i++) turn(0); assert.equal(g.snap.m.phase, 'live');
  // andar: a previsão do convidado tem de coincidir com o anfitrião (correção perto de zero)
  const x0 = { ...g.me.pos }; for (let i = 0; i < 64; i++) { turn(Btn.LEFT, g.me.yaw); worst = Math.max(worst, Math.hypot(g.off.x, g.off.z)); }
  assert.ok(Math.hypot(g.me.pos.x - x0.x, g.me.pos.z - x0.z) > 2); assert.ok(worst < 0.15, `correção de ${worst} m`);
  for (let i = 0; i < 40; i++) turn(0); const s = h.match.clients.get(2)!.p; assert.ok(Math.hypot(s.pos.x - g.me.pos.x, s.pos.z - g.me.pos.z) < 0.01);
  // AWP com luneta no anfitrião parado a 5 m
  const v = h.match.clients.get(1)!.p; let ok = false;
  for (let a = 0; a < 6.28 && !ok; a += 0.2) { const d = { x: -Math.sin(a), y: 0, z: -Math.cos(a) }; if ((h.world.ray({ x: s.pos.x, y: 1.2, z: s.pos.z }, d, 7)[0]?.enter ?? 9) > 6.5) { v.pos = { x: s.pos.x + d.x * 5, y: s.pos.y, z: s.pos.z + d.z * 5 }; ok = true; } } assert.ok(ok);
  const aim = Math.atan2(-(v.pos.x - s.pos.x), -(v.pos.z - s.pos.z)), pitch = Math.atan2(1.2 - 1.6256, 5);
  turn(Btn.ALT, aim, pitch); for (let i = 0; i < 40; i++) turn(0, aim, pitch); assert.equal(g.me.zoom, 1);
  turn(Btn.FIRE, aim, pitch); for (let i = 0; i < 30; i++) turn(0, aim, pitch);
  assert.equal(h.match.clients.get(1)!.p.alive, false); assert.equal(g.snap.m.score[1], 1); assert.ok(g.drain().some((e) => e.k === 'kill'));
  h.leave(); assert.equal(g.closed, 'caiu');
});
test('tamanho dos pacotes: um estado cabe em poucos kB', () => {
  const size = (map: 'poeira' | 'medina', mode: 'duelo' | 'mata') => { const { players, ...s } = new LocalSession(readyMap(map), mode, { name: 'A', economy: false }).snap; assert.deepEqual(unslim(JSON.parse(JSON.stringify(slim(players)))), JSON.parse(JSON.stringify(players))); return pack({ t: 's', s, pl: slim(players) }).length; };
  const a = size('poeira', 'duelo'), b = size('medina', 'mata'); console.log('estado:', a, 'bytes com 2,', b, 'bytes com 12'); assert.ok(a < 3000 && b < 5000);
  for (const bad of [null, {}, [1], [[1, 2]], Array(17).fill([])]) assert.equal(unslim(bad), null);
});
test('mata-mata em sala: gente entra no lugar de bots, o total fica em 12 e a saída devolve o bot', () => {
  const map = readyMap('usina'), h = new LocalSession(map, 'mata', { name: 'Ana', economy: false, room: true }), list = () => [...h.match.clients.values()], count = () => list().length, humans = (t: number) => list().filter((c) => !c.brain && c.p.team === t).length;
  let seq = 0; const gs: GuestSession[] = [], ls: ReturnType<typeof link>[] = [], turn = () => { seq++; h.step({ seq, b: 0, yaw: 0, pitch: 0, sel: '', rt: h.rt }); for (const l of ls) l.tick(); for (const g of gs) { g.step({ seq, b: Btn.FWD, yaw: g.me.yaw, pitch: 0, sel: '', rt: g.rt }); g.advance(DT, 1); } };
  assert.equal(count(), 12); assert.equal(new Set(list().map((c) => c.p.name)).size, 12);
  const enter = (name: string) => { const l = link(3, 0.05); let go: Extract<ToGuest, { t: 'go' }> | null = null; l.b.onmsg = (s) => { const m = unpack<ToGuest>(s); if (m?.t === 'go') go = m; }; h.join(name, l.a); for (let i = 0; i < 4; i++) l.tick(); assert.ok(go); gs.push(new GuestSession(map, 'mata', (go as Extract<ToGuest, { t: 'go' }>).snap, l.b)); ls.push(l); };
  for (let i = 0; i < 300; i++) turn(); enter('Bia'); assert.deepEqual([count(), humans(0), humans(1)], [12, 1, 1]); enter('Caio'); enter('Duda'); assert.deepEqual([count(), humans(0), humans(1)], [12, 2, 2]);
  for (let i = 0; i < 400; i++) turn(); for (const g of gs) { assert.equal(g.closed, ''); assert.equal(g.snap.players.length, 12); assert.ok(h.match.tickN - g.snap.tick < 30, 'atrasado'); }
  gs[0].leave(); gs.shift(); ls.shift(); for (let i = 0; i < 20; i++) turn(); assert.equal(count(), 12); assert.equal(h.closed, ''); assert.equal(humans(0) + humans(1), 3);
  for (let i = gs.length; !h.full; i++) enter(`P${i}`); assert.equal(count(), 12); assert.equal(humans(0) + humans(1), 12); h.leave(); assert.ok(gs.every((g) => g.closed === 'caiu'));
});
test('sala 2 contra 5: amigos ficam na sua equipe, só o anfitrião mexe nos bots e qualquer um troca de equipe', () => {
  const map = readyMap('poeira'), h = new LocalSession(map, 'duelo', { name: 'Ana', economy: false, room: true, slots: [2, 5], target: 5 }), side = (t: number) => [...h.match.clients.values()].filter((c) => c.p.team === t), l = link(1, 0);
  assert.deepEqual([side(0).length, side(1).length], [2, 5]); assert.equal(h.snap.m.target, 5); let go: Extract<ToGuest, { t: 'go' }> | null = null; l.b.onmsg = (s) => { const m = unpack<ToGuest>(s); if (m?.t === 'go') go = m; };
  h.join('Bia', l.a); for (let i = 0; i < 3; i++) l.tick(); const g = new GuestSession(map, 'duelo', (go as unknown as Extract<ToGuest, { t: 'go' }>).snap, l.b); assert.equal(g.me.team, 0); assert.ok(side(0).every((c) => !c.brain)); assert.ok(!h.full);
  const turn = () => { for (let i = 0; i < 4; i++) { l.tick(); h.step({ seq: h.match.tickN + 1, b: 0, yaw: 0, pitch: 0, sel: '', rt: h.rt }); } };
  g.act({ a: 'bot', team: 1, n: 1 }); g.act({ a: 'restart' }); turn(); assert.equal(side(1).length, 5, 'convidado não manda nos bots');
  h.act({ a: 'bot', team: 0, n: 1 }); assert.deepEqual([side(0).length, side(1).length], [3, 5]); h.act({ a: 'bot', team: 1, n: -1 }); h.act({ a: 'bot', team: 1, n: -1 }); assert.deepEqual([side(0).length, side(1).length], [3, 3]);
  g.act({ a: 'team' }); turn(); assert.equal(h.match.clients.get(g.me.id)!.p.team, 1); assert.deepEqual([side(0).length, side(1).length], [3, 3]);
  h.match.score = [3, 1]; h.act({ a: 'restart' }); assert.deepEqual(h.match.score, [0, 0]); assert.equal(h.match.round, 1);
  g.leave(); turn(); assert.deepEqual([side(0).length, side(1).length], [3, 3]); assert.equal(h.closed, ''); for (let i = 0; i < 20; i++) h.act({ a: 'bot', team: 0, n: 1 }); assert.equal(side(0).length, 8);
});

test('Bomba 5v5 mantém o convidado com o anfitrião, preserva o quinteto e entrega o chat', () => {
  const map = readyMap('cais'), h = new LocalSession(map,'bomba',{ name:'Ana',economy:true,room:true,slots:[5,5] });
  const l = link(1,0), m = h.match;
  const enemy = () => [...m.clients.values()].filter(c=>c.p.team!==h.me.team).map(c=>c.p.name);
  const lineup = enemy();
  assert.equal(new Set(lineup).size,5);
  assert.ok(['apEX','Aleksib','frozen','FalleN'].includes(lineup[0]));
  h.join('Bia',l.a);
  const guest = [...m.clients.values()].find(c=>c.p.name==='Bia')!;
  assert.equal(guest.p.team,h.me.team);
  assert.deepEqual(enemy(),lineup);
  assert.equal(m.clients.size,10);
  l.b.rel(pack({t:'a',a:{a:'chat',text:' vamos B '}}));
  for(let i=0;i<4;i++) l.tick();
  assert.ok(m.snapshot(h.me.id).ev.some(e=>e.k==='chat' && e.text==='vamos B' && e.p===guest.p.id));
  h.leave();
});

test('quem assiste recebe vida e munição dos companheiros, nunca dos adversários', () => {
  const m = new Match({ map: readyMap('poeira'), mode: 'duelo', seed: 3, slots: [2, 2] }), a = m.addPlayer('A', 0), b = m.addPlayer('B', 0), c = m.addPlayer('C', 1);
  for (let i = 0; i < 20; i++) m.tick(); b.p.hp = 61; c.p.hp = 42; const s = unslim(slim(m.snapshot(a.p.id).players))!, by = (id: number) => s.find((p) => p.id === id)!;
  assert.equal(by(b.p.id).hp, 61); assert.equal(by(c.p.id).hp, 0); assert.equal(by(c.p.id).mag, 0);
});
