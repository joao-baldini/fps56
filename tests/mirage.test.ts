import test from 'node:test';
import assert from 'node:assert/strict';
import { readyMap } from './malha.ts';
import { point } from '../src/shared/maps/mirage.ts';
import { initNav, navFor } from '../src/shared/nav.ts';
import { World } from '../src/shared/world.ts';
import { cross, dist, dist2d, dot, sub, type Vec3 } from '../src/shared/math.ts';
import { Match } from '../src/shared/match.ts';
import { Bot } from '../src/shared/bot.ts';
import { Squad } from '../src/shared/squad.ts';
import { VillaPlan } from '../src/shared/villaPlan.ts';
import { newPlayer, stepPlayer } from '../src/shared/player.ts';
import { Btn, DT, U } from '../src/shared/constants.ts';

await initNav();
const map=readyMap('mirage'), play=map.play!, world=new World(map.solids), nav=navFor(map,world);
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
  assert.ok(nav.length(nav.path(ct[0],play.mid[0]))<42);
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
  while(m.time<26 && !fire){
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

test('A bala para onde a parede é desenhada: nada sobra nas quinas',()=>{
  // pelas quinas das caixas do A: o corpo da caixa barra, um palmo para fora passa
  const mesh=world.shell!.mesh, from=point(-445,-1900,-110);
  const town=map.solids.filter(s=>s.visible).flatMap(s=>s.faces.map(f=>f.map(i=>s.verts[i])));
  const face=(o:Vec3,d:Vec3,f:Vec3[])=>{
    for(let k=1;k<f.length-1;k++){
      const [a,b,c]=[f[0],f[k],f[k+1]], u=sub(b,a), v=sub(c,a), q=cross(d,v), det=dot(u,q); if(Math.abs(det)<1e-9)continue;
      const w=sub(o,a), s=dot(w,q)/det, r=cross(w,u), t=dot(d,r)/det, L=dot(v,r)/det; if(s>=0&&t>=0&&s+t<=1&&L>0)return L;
    }
    return 1e9;
  };
  let n=0;
  for(let i=0;i<360;i++){
    const a=i*Math.PI/180, d={x:Math.cos(a),y:-0.02,z:Math.sin(a)}, hit=world.ray(from,d,60)[0], tri=mesh.hits(from,d,60).find(h=>h.front);
    // o desenho é a malha mais as faces dos objetos da vila
    const seen=Math.min(tri?.t??1e9,...town.map(f=>face(from,d,f)));
    assert.ok(Math.abs((hit?.enter??1e9)-seen)<2e-3,`${i}: ${hit?.enter} ${seen}`); if(hit)n++;
  }
  assert.ok(n>300);
  for(const s of map.solids)assert.equal(s.shot,s.visible,'bloqueio invisível parando bala');
});

test('Jungle e demais pisos seguram quem cai em qualquer ponto',()=>{
  let n=0;
  for(const f of map.plan!.floors){
    if(f.block)continue;
    const a={x:(f.x0+f.x1)/2,y:f.y+.25+.9144,z:(f.z0+f.z1)/2}, g=world.sweep(a,{...a,y:a.y-9},.4064,.9144,.4064);
    if(g.startSolid)continue;
    n++;assert.ok(g.pos.y-.9144>f.y-.9,JSON.stringify(f));
  }
  assert.ok(n>1500,String(n));
  // cada quadrado do radar tem chão embaixo
  let bad=0;for(const f of map.plan!.floors){if(f.block)continue;const o={x:(f.x0+f.x1)/2,y:f.y+.35,z:(f.z0+f.z1)/2};if(!world.ray(o,{x:0,y:-1,z:0},.8).length)bad++;}
  assert.ok(bad<map.plan!.floors.length*.01,String(bad));
});

test('Telhados e muretas fora do mapa não seguram ninguém; A e B ficam entre as caixas certas',()=>{
  // beiradas alcançáveis aos pulos no original sem bloqueio: o corpo não entra em cima delas
  assert.ok(map.solids.length>800);
  const m=new Match({map,world,mode:'bomba'}), at=(x:number,y:number,h:number)=>m.siteAt(point(x,y,h));
  assert.equal(at(-445,-2202,-180),'A');assert.equal(at(-2050,268,-160),'B');assert.equal(at(-2050,268,-130),'');
  for(const [x,y] of [[-445,-1980],[-700,-2200],[-200,-2200]])assert.equal(at(x,y,-176),'');
  for(const [x,y] of [[-2050,0],[-2300,268],[-1800,268],[-2050,540]])assert.equal(at(x,y,-160),'');
});

/** Corre de um ponto ao outro pulando e agachando no ar; devolve o caminho em unidades do mapa. */
const leap=(x:number,y:number,h:number,tx:number,ty:number,run=0,n=110)=>{
  const p=newPlayer(1,'x',0), a=point(x,y,h), b=point(tx,ty,h), yaw=Math.atan2(-(b.x-a.x),-(b.z-a.z)), way:number[][]=[]; p.alive=true; p.pos={...a};
  for(let i=0;i<n;i++){
    const X=p.pos.x+p.vel.x*.16, Z=p.pos.z+p.vel.z*.16, far=(X-b.x)*(a.x-b.x)+(Z-b.z)*(a.z-b.z)>0; // solta antes, pelo embalo
    stepPlayer(p,{seq:i+1,b:(far?Btn.FWD:0)|(i===run+8?Btn.JUMP:0)|(i>run+8&&i<run+50?Btn.CROUCH:0),yaw,pitch:0,sel:'',rt:0},world,DT,{});
    way.push([p.pos.x/U-400,-p.pos.z/U-640,p.pos.y/U-224]);
  }
  return way;
};

test('Balcão do mercado, banco da rua e caixas dos bombs dão para pular e subir',()=>{
  // balcão: de um lado ao outro, em mais de um ponto
  for(const y of [-570,-545])for(const [a,b] of [[-1800,-1690],[-1700,-1815]]){
    const w=leap(a,y,-167,b,y,0,150).at(-1)!; assert.ok((w[0]-b)*Math.sign(b-a)>-14,`balcão ${y} ${a}: ${w}`);
  }
  // em cima: caixas do bomb A, poço e caixotes do B, barco, lavadouro e capela a partir dele
  for(const [n,x,y,h,tx,ty,top] of [['ânforas',-420,-2090,-179,-319,-2102,-103],['mármore',-557,-1930,-179,-557,-2040,-103],['caixotes do A',-170,-2270,-167,-272,-2281,-99],['ânforas do fundo',-440,-2340,-171,-328,-2348,-93],['poço',-1927,270,-159,-1927,389,-90],['lavadouro',-960,-2380,-167,-906,-2454,-104],['capela',-906,-2454,-104,-860,-2525,-40],['caixas de peixe',-2300,560,-130,-2312,640,-86],['barco',-2312,640,-86,-2321,700,-39]] as [string,number,number,number,number,number,number][]){
    const w=leap(x,y,h+1,tx,ty,0,160).at(-1)!; assert.ok(Math.abs(w[2]-top)<3,`${n}: ${w} em vez de ${top}`);
  }
  // rua do CT: por cima do banco, sem parede no ar
  const w=leap(-1695,-1010,-225,-1695,-1230,10,200); assert.ok(Math.min(...w.map(q=>q[1]))<-1150,`banco: ${w.at(-1)}`);
});

test('Santorini mantém o Forest e a área de plant B sobre piso sólido',()=>{
  for(const [x0,x1,y0,y1,h] of [[-2610,-2250,100,500,-168],[-2200,-1900,100,435,-160]]){
    let checked=0;
    for(let x=x0;x<=x1;x+=16) for(let y=y0;y<=y1;y+=16){
      const hit=world.sweep(point(x,y,h+50),point(x,y,h-200),.4064,.9144,.4064);
      if(hit.startSolid)continue;
      assert.ok(hit.pos.y-.9144>=point(x,y,h).y-.01);
      checked++;
    }
    assert.ok(checked>100);
  }
});
