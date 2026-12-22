import test from 'node:test';
import assert from 'node:assert/strict';
import { getMap } from '../src/shared/maps/index.ts';
import { point } from '../src/shared/maps/mirage.ts';
import { initNav, navFor } from '../src/shared/nav.ts';
import { World } from '../src/shared/world.ts';
import { dist, dist2d, type Vec3 } from '../src/shared/math.ts';
import { Match } from '../src/shared/match.ts';
import { Bot } from '../src/shared/bot.ts';
import { Squad } from '../src/shared/squad.ts';
import { VillaPlan } from '../src/shared/villaPlan.ts';

await initNav();
const map=getMap('mirage'), play=map.play!, world=new World(map.solids), nav=navFor(map,world);
const [tr,ct]=map.bombSpawns;
const eye=(p:Vec3)=>({...p,y:p.y+1.55});

test('Mirage tem bases protegidas, lançamentos acessíveis e coberturas com visão',()=>{
  for(const a of tr) for(const b of ct) assert.ok(!world.clear(eye(a),eye(b)));
  for(const [k,c] of play.courts.entries()){
    const s=play.defense![k];
    for(const p of [...tr,...ct,...play.mid,c.through,c.via,c.plant,...c.line,...c.balcony,
      ...c.after,...c.recover,...c.hold,...c.clear,...s.long,...s.cross,s.spare,s.swing,s.ready,s.trail,s.follow]){
      const center={...p,y:p.y+0.934};
      assert.ok(!world.sweep(center,center,0.4064,0.9144,0.4064).startSolid,JSON.stringify(p));
      const dest=nav.path(tr[0],p)?.at(-1);
      assert.ok(dest && dist(dest,p)<0.66,JSON.stringify(p));
    }
    for(const p of [...s.long,...s.cross,s.spare,s.ready,s.trail])
      assert.ok([...s.lane,...s.link].some(q=>world.clear(eye(p),eye(q))),JSON.stringify(p));
    assert.equal(new Match({map,world,mode:'bomba'}).siteAt(c.plant),map.sites[k].name);
  }
  const [a,b]=play.courts;
  assert.ok(nav.length(nav.path(play.palace!.exit,a.plant))<22);
  assert.ok(nav.length(nav.path(b.entry,b.plant))<27);
  assert.ok(nav.length(nav.path(ct[0],play.mid[0]))<40);
  assert.ok(nav.length(nav.path(tr[0],b.through))<45);
});

test('Mirage alterna formação 2-1-2, reforço do meio e utilitárias',()=>{
  const m=new Match({map,world,mode:'bomba'}), team=Array.from({length:5},(_,i)=>m.addPlayer('ct'+i,1));
  m.addPlayer('tr',0);
  const plays=new Set<string>(), utility=new Set<string>();
  for(let seed=0;seed<40;seed++){
    const n=[0,0,0];
    new VillaPlan(1,seed,play).defend(m,team,new Map(),(_,o)=>{
      n[o.site??2]++;
      if(o.site===undefined && o.priority)utility.add(o.priority);
    });
    plays.add(n.join());
  }
  assert.deepEqual(plays,new Set(['2,2,1','1,2,2','2,1,2']));
  assert.deepEqual(utility,new Set(['inc','smoke','flash']));
});

test('CTs passam agachados para a janela e a incendiária explode perto da carroça',()=>{
  const m=new Match({map,world,mode:'bomba',seed:2,economy:false});
  const observer=m.addPlayer('tr',0);
  const defenders=Array.from({length:5},(_,i)=>m.addPlayer('ct'+i,1,new Bot(nav,'pro',i+1)));
  const team=Squad.of(nav,m,1);
  let crossed=false, fire=false;
  while(m.time<22 && !fire){
    m.tick();
    if(defenders.some(c=>team.orders.get(c.p.id)?.key.startsWith('guard-mid') && c.p.crouch>0.7 &&
      dist2d(c.p.pos,map.crawl![1])<1.9)) crossed=true;
    for(const e of m.snapshot(observer.p.id).ev)if(e.k==='boom' && e.kind==='inc' &&
      dist(e.pos,play.midUtility!.cart)<3.2)fire=true;
  }
  assert.ok(crossed);
  assert.ok(fire);
});

test('As vistas para o mar deixam passar o olhar, mas não o jogador',()=>{
  const p=point;
  for(const [from,to] of [[p(-1950,-1900,-270),p(-2300,-1900,-270)],[p(900,640,-215),p(900,900,-215)]]){
    const up=(q:Vec3,h:number)=>({...q,y:q.y+h}), a=from, b=to;
    assert.ok(world.clear(up(a,2.2),up(b,2.2)),JSON.stringify(a));
    const hit=world.sweep(up(a,0.95),up(b,0.95),0.4064,0.9144,0.4064);
    assert.ok(!hit.startSolid && hit.fraction<0.9,JSON.stringify(b));
  }
});
