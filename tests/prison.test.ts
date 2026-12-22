import test from 'node:test';
import assert from 'node:assert/strict';
import { readyMap } from './malha.ts';
import { full } from './partida.ts';
import { World } from '../src/shared/world.ts';
import { initNav, navFor } from '../src/shared/nav.ts';
import { DIVISA } from '../src/shared/maps/prison.ts';
import { v3 } from '../src/shared/math.ts';
import { VillaPlan } from '../src/shared/villaPlan.ts';
import { Match } from '../src/shared/match.ts';
import { anglesTo, dist, type Vec3 } from '../src/shared/math.ts';
import { stepNade, throwNade } from '../src/shared/nades.ts';
import type { Order } from '../src/shared/squad.ts';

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

const play=map.play!, eye=(v:Vec3)=>({...v,y:v.y+1.6256});
function trajectory(from:Vec3,to:Vec3,kind:'fire'|'flash'|'smoke'){
  const start=eye(from), yaw=anglesTo(start,to).yaw;
  const goal=kind==='flash'?{...to,y:to.y+2.4}:to;
  for(let pitch=-30;pitch<=74;pitch+=3){
    const grenade=throwNade(world,start,yaw,pitch*Math.PI/180,v3(),1);
    for(let i=0;i<(kind==='smoke'?320:kind==='fire'?128:96);i++){
      const hit=stepNade(world,grenade,[]);
      if(grenade.rest || (kind==='fire' && hit.floor && hit.floor.y>=.866)) break;
    }
    if(dist(grenade.pos,goal)<3.2)return;
  }
  assert.fail(kind+' sem trajetória de '+JSON.stringify(from)+' para '+JSON.stringify(to));
}
for(const [k,s] of play.courts.entries()){
  test('Prison '+k+': postos alcançáveis, ângulos e lançamentos',()=>{
    const g=play.defense![k];
    for(const v of [...g.long,...g.cross,g.trail,g.ready,g.spare,...play.mid]){
      const end=nav.path(map.bombSpawns[1][0],v)?.at(-1);
      assert.ok(end && dist(v,end)<.8);
      const targets=play.mid.includes(v)?play.midLook:g.cross.includes(v)?g.link:g.lane;
      assert.ok(targets.some(q=>world.clear(eye(v),eye(q))));
    }
    for(const v of g.long) trajectory(v,g.choke,'fire');
    for(const v of g.cross) trajectory(v,g.connection,'smoke');
    trajectory(g.trail,g.flash,'flash');
    trajectory(s.line[0],s.smoke,'smoke');
    trajectory(s.line[1],s.fire,'fire');
    trajectory(s.line[2],s.flash,'flash');
    trajectory(s.line[3],s.cut,'smoke');
    trajectory(s.balcony[0],s.splitFire!,'fire');
    trajectory(s.balcony[1],s.splitCut!,'smoke');
    trajectory(s.balcony[2],s.splitSmoke!,'smoke');
    trajectory(s.flank!.stage,s.flank!.fire,'fire');
  });

  test('Prison '+k+': oito chamadas distintas e C4 protegida até a entrada',()=>{
    const m=new Match({map,world,mode:'bomba',slots:[5,1]});
    const team=Array.from({length:5},(_,i)=>m.addPlayer('tr'+i,0));
    m.addPlayer('ct',1);
    m.phase='live';m.round=1;m.liveAt=1;m.phaseEnd=116;
    const calls=new Set<string>();
    for(let seed=0;seed<8;seed++){
      const plan=new VillaPlan(1,seed,play), orders=new Map<number,Order>();
      const step=()=>plan.attack(m,team,team[4],k,(c,o)=>orders.set(c.p.id,o),msg=>calls.add(msg));
      team.forEach((c,i)=>c.p.pos={...map.bombSpawns[0][i]});
      m.tickN=2*64;step();
      m.tickN=14*64;step();
      for(const c of team)c.p.pos={...orders.get(c.p.id)!.to};
      step();
      assert.equal(orders.get(team[4].p.id)?.kind,'juntar');
      m.tickN=21*64;step();
      assert.equal(orders.get(team[4].p.id)?.kind,'plantar');
      assert.equal(new Set([...orders.values()].map(o=>o.to)).size,5);
    }
    assert.equal(calls.size,8);
  });
}
