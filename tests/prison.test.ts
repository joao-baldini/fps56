import test from 'node:test';
import assert from 'node:assert/strict';
import { readyMap } from './malha.ts';
import { full } from './partida.ts';
import { World } from '../src/shared/world.ts';
import { initNav, navFor } from '../src/shared/nav.ts';
import { DIVISA } from '../src/shared/maps/prison.ts';
import { v3 } from '../src/shared/math.ts';

await initNav();
const map = readyMap('prison'), world = new World(map.solids, map.ladders), nav = navFor(map, world);
/** Distância para fora do contorno; zero do lado de dentro. */
const out = (x: number, z: number): number => {
  let inside = false, best = 1e9;
  DIVISA.forEach(([a, b], i) => { const [c, d] = DIVISA[(i + 1) % DIVISA.length]; if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) inside = !inside; const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2))); best = Math.min(best, Math.hypot(x - a - t * (c - a), z - b - t * (d - b))); });
  return inside ? 0 : best;
};

test('Prison: ninguém passa da divisa, nem pulando', () => {
  assert.ok(nav.nodes.length > 400); let n = 0;
  for (const { pos } of nav.nodes) {
    assert.ok(out(pos.x, pos.z) < 0.1, `${pos.x},${pos.z}`);
    for (let k = 0; k < 8; k++) for (const h of [0.75, 1.6, 2.6]) {
      const a = v3(pos.x, pos.y + h, pos.z), t = k * Math.PI / 4; if (world.sweep(a, a, 0.4064, 0.6858, 0.4064).startSolid) continue;
      const e = world.sweep(a, v3(a.x + Math.cos(t) * 9, a.y, a.z + Math.sin(t) * 9), 0.4064, 0.6858, 0.4064).pos; n++; assert.ok(out(e.x, e.z) < 0.1, `saiu em ${e.x.toFixed(1)},${e.y.toFixed(1)},${e.z.toFixed(1)}`);
    }
  }
  assert.ok(n > 5000);
});
test('Prison: a divisa segura o corpo, e a bala e o olhar passam por cima da cerca', () => {
  const a = v3(5, 2.6, -30), b = v3(5, 2.6, -38); assert.ok(world.clear(a, b)); assert.equal(world.ray(a, v3(0, 0, -1), 8).length, 0); assert.ok(world.sweep(a, b, 0.4, 0.68, 0.4).fraction < 1);
  const wall = world.ray(v3(-3, 1.6, -26), v3(0, 0, 1), 12)[0]; assert.ok(wall, 'fachada sem parede'); assert.ok(!world.clear(v3(-3, 1.6, -26), v3(-3, 1.6, 0)));
});
full('bomba', 'prison', { target: 4 });
