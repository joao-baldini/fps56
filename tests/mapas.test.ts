import test from 'node:test';
import assert from 'node:assert/strict';
import { type MapId } from '../src/shared/maps/index.ts';
import { readyMap } from './malha.ts';
import { World } from '../src/shared/world.ts';
import { initNav, navFor } from '../src/shared/nav.ts';
import { RUN_SPEED, STAND_H } from '../src/shared/constants.ts';
import { v3, dist2d, type Vec3 } from '../src/shared/math.ts';

await initNav();
for (const id of ['duna', 'toscana', 'reator', 'prison'] as MapId[]) {
  const map = readyMap(id), world = new World(map.solids, map.ladders), nav = navFor(map, world), [T, C] = map.bombSpawns;
  const free = (p: Vec3, r = 0.45) => { const c = v3(p.x, p.y + 0.03 + STAND_H / 2, p.z); return !world.sweep(c, c, r, STAND_H / 2, r).startSolid; };
  const seconds = (a: Vec3, b: Vec3) => nav.length(nav.path(a, b)) / RUN_SPEED;

  test(`${id}: nascimentos livres, no chão, e uma base não vê a outra`, () => {
    for (const s of [...T, ...C]) { assert.ok(free(s), `${s.x},${s.z}`); assert.ok(world.sweep(v3(s.x, s.y + 1.2, s.z), v3(s.x, s.y + 0.4, s.z), 0.4, 0.5, 0.4).fraction < 1, 'sem piso'); }
    for (const a of T) for (const b of C) assert.ok(!world.clear(v3(a.x, a.y + 1.6, a.z), v3(b.x, b.y + 1.6, b.z)), 'base vê base');
  });

  test(`${id}: a defesa chega antes nos dois pontos e a rodada tem ritmo de mapa clássico`, () => {
    // Prison é mais compacto que os clássicos: a rodada começa um pouco antes
    const at = map.sites.map((s) => v3((s.x0 + s.x1) / 2, s.y, (s.z0 + s.z1) / 2));
    for (const p of at) { const t = seconds(T[0], p), c = seconds(C[0], p); assert.ok(t > (id === 'prison' ? 8.5 : 10) && t < 20, `ataque ${t}`); assert.ok(c > 3 && c < t - 2, `defesa ${c}, ataque ${t}`); }
    const r = seconds(at[0], at[1]); assert.ok(r > 8 && r < 17, `rotação ${r}`);
  });

  test(`${id}: todo lugar marcado para os bots existe e se alcança`, () => {
    for (const c of map.play!.courts) for (const p of [c.plant, c.through, c.via, ...c.line, ...c.balcony, ...c.clear, ...c.hold, ...c.after, ...c.recover]) { const e = nav.path(T[0], p)?.at(-1); assert.ok(e && dist2d(e, p) < 0.75, `${p.x},${p.z}`); }
    map.play!.courts.forEach((c, i) => { const s = map.sites[i]; assert.ok(c.plant.x > s.x0 && c.plant.x < s.x1 && c.plant.z > s.z0 && c.plant.z < s.z1, 'plante fora do ponto'); });
    assert.ok(map.dmSpawns.length >= 24); for (const s of map.dmSpawns) assert.ok(seconds(T[0], s) < 60, `mata-mata isolado em ${s.x},${s.z}`);
  });
}

test('Duna separa os pontos e oferece ângulos reais para os defensores',()=>{
  const map=readyMap('duna'), world=new World(map.solids), nav=navFor(map,world);
  const samples=map.sites.map(s=>{
    const points:Vec3[]=[];
    for(let x=s.x0+.1;x<s.x1;x++) for(let z=s.z0+.1;z<s.z1;z++) points.push(v3(x,s.y+1.62,z));
    return points;
  });
  for(const a of samples[0]) for(const b of samples[1]) assert.ok(!world.clear(a,b));
  const eye=(p:Vec3)=>v3(p.x,p.y+1.62,p.z);
  for(const post of map.play!.defense!) {
    for(const p of [...post.long,...post.cross,post.ready,post.spare,post.trail]){
      assert.ok([...post.lane,...post.link].some(q=>world.clear(eye(p),eye(q))));
      assert.ok(dist2d(nav.path(map.bombSpawns[1][0],p)!.at(-1)!,p)<.8);
    }
  }
});
