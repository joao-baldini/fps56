import { dist } from '../src/shared/math.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, type Client } from '../src/shared/match.ts';
import { Bot } from '../src/shared/bot.ts';
import { initNav, navFor } from '../src/shared/nav.ts';
import { World } from '../src/shared/world.ts';
import { readyMap } from './malha.ts';
import { VillaPlan } from '../src/shared/villaPlan.ts';
import type { Order } from '../src/shared/squad.ts';

await initNav();
for (const id of ['duna','mirage','prison']) {
  const map=readyMap(id), world=new World(map.solids), nav=navFor(map,world);
  for(const [i,court] of map.play!.courts.entries()) test(id+' desarme na smoke '+i,()=>{
    const m=new Match({map,world,mode:'bomba',economy:true,slots:[1,1],seed:19});
    const tr=m.addPlayer('tr',0), ct=m.addPlayer('ct',1,new Bot(nav,'pro',4));
    while(m.phase==='freeze') m.tick();
    ct.p.pos={...court.entry};
    tr.p.bomb=false;
    m.bomb={state:'planted',pos:{...court.plant},at:m.time,end:m.time+40,site:i?'B':'A'};
    let silent=0, covered=false;
    for(let tick=0;tick<1800 && m.phase==='live';tick++){
      m.tick();
      if(ct.p.walking && !m.act) silent++;
      if(m.act?.type==='defuse' && m.smokes.some(s=>dist(s.pos,court.plant)<3)) covered=true;
    }
    assert.ok(silent>10);
    assert.ok(covered);
    assert.equal(m.bomb.state,'defused');
  });

  test(id+' reserva kit e smoke no pistol e cobre o desarme',()=>{
    const m=new Match({map,world,mode:'bomba',economy:true,slots:[1,5]});
    m.addPlayer('tr',0);
    const ct=Array.from({length:5},(_,i)=>m.addPlayer('ct'+i,1,new Bot(nav,'pro',i+1)));
    for(let i=0;i<1500 && m.phase!=='live';i++)m.tick();
    assert.equal(m.phase,'live');
    const carrier=ct.find(c=>c.p.kit && c.p.nades.smoke);
    assert.ok(carrier);
    const site=map.play!.courts[0];
    m.bomb={state:'planted',pos:site.plant,site:'A',at:m.time,end:m.time+35};
    carrier.p.pos={...site.entry};
    const plan=new VillaPlan(1,7,map.play!), orders=new Map<Client,Order>();
    const eta=new Map(ct.map(c=>[c,c===carrier?2:4]));
    const assign=()=>plan.retake(m,ct,(c,o)=>orders.set(c,o),eta,2);
    assign();
    assert.equal(orders.get(carrier)?.kind,'desarmar');
    assert.deepEqual(orders.get(carrier)?.smoke,m.bomb.pos);
    assert.equal(new Set([...orders.values()].map(o=>o.to)).size,5);
    m.act={pid:ct[2].p.id,type:'defuse',start:m.time,end:m.time+10};
    assign();
    assert.equal(orders.get(ct[2])?.kind,'desarmar');
    assert.equal([...orders.values()].filter(o=>o.kind==='desarmar').length,1);
  });
}

test('kit cai sem mudar a C4 e só um CT sem kit recolhe ao passar',()=>{
  const m=new Match({map:readyMap('duna'),mode:'bomba',economy:true,slots:[1,2]});
  const tr=m.addPlayer('tr',0), a=m.addPlayer('ct1',1), b=m.addPlayer('ct2',1);
  while(m.phase==='freeze')m.tick();
  a.p.kit=true;
  const pos={...a.p.pos}, before=structuredClone(m.bomb);
  m.hurt(a,tr,300,0,'ak47',{pos,dir:{x:1,y:0,z:0}});
  assert.equal(a.p.kit,false);
  assert.ok(m.drops.some(d=>d.kit));
  assert.deepEqual(m.bomb,before);
  const step=(c:Client)=>{
    m.pushCmds(c.p.id,[{seq:m.tickN+1,b:0,sel:'',yaw:0,pitch:0,rt:m.tickN}]);
    m.tick();
  };
  tr.p.pos={...pos};step(tr);
  assert.ok(m.drops.some(d=>d.kit));
  tr.p.pos={...m.map.bombSpawns[0][0]};
  b.p.pos={...pos};step(b);
  assert.ok(b.p.kit);
  assert.ok(!m.drops.some(d=>d.kit));
  assert.deepEqual(m.bomb,before);
});
