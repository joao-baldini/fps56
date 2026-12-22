import test from 'node:test';
import assert from 'node:assert/strict';
import { readyMap } from './malha.ts';
import { World } from '../src/shared/world.ts';
import { initNav, navFor } from '../src/shared/nav.ts';
import { Match } from '../src/shared/match.ts';
import { Bot } from '../src/shared/bot.ts';
import { MODES, type ModeId } from '../src/shared/modes.ts';

await initNav();
/** Roda uma partida inteira só de bots e devolve quantas vezes cada evento aconteceu. */
export function play(mode: ModeId, id: string, o: { slots?: [number, number]; target?: number; seed?: number } = {}): { n: Record<string, number>; m: Match } {
  const map = readyMap(id), world = new World(map.solids, map.ladders, map.doors), nav = navFor(map, world), def = MODES[mode], m = new Match({ map, mode, world, seed: o.seed ?? 7, economy: def.bomb, slots: o.slots, target: o.target });
  const all = m.slots.flatMap((k, t) => Array.from({ length: k }, (_, i) => m.addPlayer(`b${t}${i}`, t, new Bot(nav, 'dificil', i * 2 + t + 1)))), n: Record<string, number> = {}; let sum = 0, ticks = 0;
  while (m.phase !== 'over' && m.time < 3000) { const t = performance.now(); m.tick(); sum += performance.now() - t; ticks++; for (const e of m.snapshot(all[0].p.id).ev) { if (e.k === 'throw') { const key = 'util:' + e.kind; n[key] = (n[key] ?? 0) + 1; } const k = e.k === 'round' ? `round:${e.reason}` : e.k; n[k] = (n[k] ?? 0) + 1; } for (const c of all) c.outbox = []; }
  const kills = all.reduce((s, c) => s + c.p.kills, 0);
  console.log(mode, id, m.slots.join('v'), Math.round(m.time) + 's', m.score.join('x'), 'mortes', kills, 'tick médio', (sum / ticks).toFixed(2), JSON.stringify(Object.fromEntries(Object.entries(n).filter(([k]) => /round|plant/.test(k)))));
  assert.equal(m.phase, 'over'); assert.ok(kills > 0, 'ninguém se encontrou'); assert.ok(sum / ticks < 4, 'tick caro demais');
  if (def.dm) { assert.ok(all.every((c) => c.p.kills + c.p.deaths > 0), 'alguém ficou de fora'); if (def.ffa) { const top = Math.max(...all.map((c) => c.p.kills)); assert.equal(m.score[0], top); assert.equal(m.clients.get(m.winner)?.p.kills, top); } else assert.equal(m.score[0] + m.score[1], kills); }
  return { n, m };
}
export const full = (mode: ModeId, id: string, o?: Parameters<typeof play>[2]): void => { test(`partida completa de bots: ${mode} em ${id}${o?.slots ? `, ${o.slots.join(' contra ')}` : ''}`, () => { play(mode, id, o); }); };
