// Bloqueios do corpo e piso do radar da Santorini, a partir de src/client/render/mirage.bin.
// node tools/mirage-clips.mjs <areas.csv> [iterações]
// areas.csv: mapName,areaId,areaName,northWestX,Y,Z,southEastX,Y,Z com as áreas onde se pode andar (coordenadas do arquivo).
// Inunda o mapa andando, caindo e pulando; todo apoio alcançado fora das áreas ganha um prisma invisível em cima.
import fs from 'node:fs';
const R=new URL('../src/shared/',import.meta.url).href,OUT=new URL('../src/shared/maps/mirageData.ts',import.meta.url);
const {fit}=await import(R+'maps/shell.ts');const {getMap}=await import(R+'maps/index.ts');const {World}=await import(R+'world.ts');const {MapBuilder}=await import(R+'maps/builder.ts');const {vila}=await import(R+'maps/vila.ts');
const d=fs.readFileSync(new URL('../src/client/render/mirage.bin',import.meta.url)),ab=d.buffer.slice(d.byteOffset,d.byteOffset+d.length);
const map=getMap('mirage');map.solids.length=0;fit(map,ab);const base=new World(map.solids),mesh=base.shell.mesh,things=vila(),town=new World(things);
// objetos da vila: sólidos do mapa, não da malha
const boxes=things.map(s=>{const k=c=>s.verts.map(v=>v[c]);return ['x','y','z'].map(c=>[Math.min(...k(c)),Math.max(...k(c))])}),onTown=(x,y,h)=>boxes.some(([a,b,c])=>X(x)>a[0]-.45&&X(x)<a[1]+.45&&Z(y)>c[0]-.45&&Z(y)<c[1]+.45&&Math.abs(Y(h)-b[1])<.12);
const U=.0254,G=8,HX=16*U,EPS=.001,ITER=+(process.argv[3]??6);
const X=x=>(x+400)*U,Y=h=>(h+224)*U,Z=y=>(-y-640)*U,H=y=>y/U-224;
// ---- áreas andáveis do original
const W=new Map(),wk=(i,j)=>(i+2000)*4096+j+2000,areas=[];
for(const l of fs.readFileSync(process.argv[2],'utf8').split('\n')){const c=l.trim().split(',');if(c[0]!=='de_mirage')continue;const v=c.slice(3).map(Number),a={x0:Math.min(v[0],v[3]),x1:Math.max(v[0],v[3]),y0:Math.min(v[1],v[4]),y1:Math.max(v[1],v[4]),lo:Math.min(v[2],v[5]),hi:Math.max(v[2],v[5]),name:c[2]};areas.push(a);
 for(let i=Math.floor((a.x0-72)/G);i<=(a.x1+72)/G+1;i++)for(let j=Math.floor((a.y0-72)/G);j<=(a.y1+72)/G+1;j++){const x=i*G,y=j*G,e=Math.max(a.x0-x,x-a.x1,a.y0-y,y-a.y1,0);if(e<=72){const k=wk(i,j);if(!W.has(k))W.set(k,[]);W.get(k).push([e,a.lo,a.hi])}}}
const PROP=new Set([1,14,-1,18]);
// caixas, bancadas e a van: apoio legítimo acima do piso, dentro da área jogável
const legal=(x,y,h,id)=>{const l=W.get(wk(Math.round(x/G),Math.round(y/G)));if(!l)return 0;if(l.some(([e,a,b])=>e<=48&&h>=a-28&&h<=b+(e<=40?26:10)))return 1;return l.some(([e,a,b])=>h>a-24&&(e<=40&&h<=b+76||PROP.has(id)&&e<=72&&h<=b+156))?2:0};
// balcões, bancos e muretas de até 76 unidades também seguram: telhado, muro e beirada alta são barrados
const clips=[];let floorNodes=[];
const world=()=>{const b=new MapBuilder();b.solids.push(...things);for(const c of clips)addPrism(b,c);return new World(b.solids)};
function addPrism(b,c){const n=c.p.length,lo=c.p.map(([x,y,h])=>({x:X(x),y:Y(h),z:Z(y)})),hi=c.p.map(([x,y])=>({x:X(x),y:Y(c.top),z:Z(y)})),vs=[...hi,...lo];
  const faces=[hi.map((_,i)=>i),lo.map((_,i)=>2*n-1-i),...hi.map((_,i)=>[n+i,n+(i+1)%n,(i+1)%n,i])];b.solids.push({verts:vs,faces,mat:'cal',tint:0xffffff,uv:'world',clip:true,shot:false,visible:false})}
const tri=i=>{const v=mesh.v,p=i*9;return [0,3,6].map(k=>[v[p+k]/U-400,-v[p+k+2]/U-640,v[p+k+1]/U-224])};
const c0={fraction:1,startSolid:false,allSolid:false,tri:-1,nx:0,ny:0,nz:0};
for(let it=0;it<ITER;it++){
  const w=world(),nb=w.brushes.length;
  const sw=(x,y,h,dx,dy,dh,tall)=>{const hh=tall/2*U,ax=X(x),ay=Y(h)+hh,az=Z(y);let f=1,ny=0,ss=false,tri=-1;if(nb){const g=w.sweep({x:ax,y:ay,z:az},{x:ax+dx*U,y:ay+dh*U,z:az-dy*U},HX,hh,HX);f=g.fraction;ny=g.normal?.y??0;ss=g.startSolid}
    c0.fraction=f;c0.startSolid=c0.allSolid=false;c0.tri=-1;mesh.sweep(ax,ay,az,dx*U,dh*U,-dy*U,HX,hh,HX,EPS,c0);if(c0.startSolid)ss=true;if(c0.fraction<f){f=c0.fraction;ny=c0.ny;tri=c0.tri}return {f,ny,ss,tri}};
  const nodes=[],seen=new Map(),bad=new Map(),good=new Set();
  const add=(x,y,h,t,how)=>{const k=wk(Math.round(x/G),Math.round(y/G)),l=seen.get(k);if(l){if(l.some(n=>Math.abs(nodes[n].h-h)<6))return}const id=t<0?onTown(x,y,h)?1:-9:(mesh.tag[t]&31)-1,ok=legal(x,y,h,id);if(!ok){const b=bad.get(t)??[];b.push([x,y,h,how]);bad.set(t,b);return}good.add(t);if(l)l.push(nodes.length);else seen.set(k,[nodes.length]);nodes.push({x,y,h,ok,how})};
  const fall=(x,y,h,tall,how)=>{const g=sw(x,y,h,0,0,-600,tall);if(g.ss||g.f===1||g.ny<.7)return;add(x,y,h-600*g.f,g.tri,how)};
  for(const s of map.spawns.flat())fall(s.x/U-400,-s.z/U-640,H(s.y)+20,72,0);
  const D=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]],t0=performance.now();
  for(let i=0;i<nodes.length;i++){
    const n=nodes[i],x=Math.round(n.x/G)*G,y=Math.round(n.y/G)*G,up=sw(n.x,n.y,n.h+.5,0,0,18,54),lift=18*up.f;let near=false;
    for(const [a,b] of D){const m=sw(n.x,n.y,n.h+.5+lift,x+a*G-n.x,y+b*G-n.y,0,54);if(m.ss||m.f<1){near=true;continue}fall(x+a*G,y+b*G,n.h+.5+lift,54,0)}
    // pulos: só de perto de parede ou beirada, ou numa malha rala
    const q=near||n.ok===2?1:7;if(((x/G)&q)||((y/G)&q))continue;
    for(const [a,b] of D){let px=n.x,py=n.y,ph=n.h+.5,v=302;const k=(a&&b?.7071:1)*250/32;ph+=9*sw(px,py,ph,0,0,9,54).f;
      for(let s=0;s<34;s++){let m=sw(px,py,ph,a*k,b*k,0,54);if(m.ss)break;px+=a*k*m.f;py+=b*k*m.f;const dh=v/32-400/1024;v-=25;m=sw(px,py,ph,0,0,dh,54);if(m.ss)break;ph+=dh*m.f;if(m.f<1){if(dh<0){if(m.ny>=.7)add(px,py,ph,m.tri,1);break}v=0}}
      if(v<0&&Math.hypot(px-n.x,py-n.y)>1)fall(px,py,ph,54,1)}
  }
  let mix=0,made=0;const lone=[];
  // apoio fino demais para um prisma: um pino de 3 unidades sob a parte que segura o corpo
  const thin=(t,l)=>{const p=tri(t);for(const [x,y] of l.slice(0,40)){const x0=Math.max(x-16,Math.min(...p.map(q=>q[0]))),x1=Math.min(x+16,Math.max(...p.map(q=>q[0]))),y0=Math.max(y-16,Math.min(...p.map(q=>q[1]))),y1=Math.min(y+16,Math.max(...p.map(q=>q[1])));if(x1<x0-1||y1<y0-1)continue;const h=Math.max(...p.map(q=>q[2]))-1,cx=(x0+x1)/2,cy=(y0+y1)/2,rx=Math.max(1.5,(x1-x0)/2),ry=Math.max(1.5,(y1-y0)/2);if(clips.some(c=>c.t===2&&Math.abs(c.p[0][0]-(cx-rx))<2&&Math.abs(c.p[0][1]-(cy-ry))<2&&Math.abs(c.p[0][2]-h)<2))continue;const r=mesh.hits({x:X(cx),y:Y(h)+.03,z:Z(cy)},{x:0,y:1,z:0},40).find(q=>q.front&&q.t>40*U);clips.push({p:[[cx-rx,cy-ry,h],[cx+rx,cy-ry,h],[cx+rx,cy+ry,h],[cx-rx,cy+ry,h]].map(q=>q.map(v=>+v.toFixed(2))),top:r?+H(Y(h)+.03+r.t).toFixed(1):900,t:2});made++}};
  for(const [t,l] of bad){if(t<0){lone.push(...l.slice(0,3));for(const [x,y,h] of l)for(const c of clips)if(Math.abs(c.top-h)<1&&Math.min(...c.p.map(q=>q[0]))<x+17&&Math.max(...c.p.map(q=>q[0]))>x-17&&Math.min(...c.p.map(q=>q[1]))<y+17&&Math.max(...c.p.map(q=>q[1]))>y-17){const cx=c.p.reduce((s,q)=>s+q[0],0)/c.p.length,cy=c.p.reduce((s,q)=>s+q[1],0)/c.p.length;const r=mesh.hits({x:X(cx),y:Y(c.top+40),z:Z(cy)},{x:0,y:1,z:0},40).find(q=>q.front);c.top=r?+Math.max(c.top+60,H(Y(c.top+40)+r.t)).toFixed(1):900;made++}continue}
    let p=tri(t);const mixd=good.has(t);if(mixd&&PROP.has((mesh.tag[t]&31)-1))continue;
    let top=4000;if(mixd)mix++;
    const put=(poly)=>{const cx=poly.reduce((s,q)=>s+q[0],0)/poly.length,cy=poly.reduce((s,q)=>s+q[1],0)/poly.length,ch=poly.reduce((s,q)=>s+q[2],0)/poly.length;let roof=900;
      for(const [x,y,h] of [[cx,cy,ch],...poly.map(q=>[q[0]*.9+cx*.1,q[1]*.9+cy*.1,q[2]*.9+ch*.1])]){const o={x:X(x),y:Y(h)+.01,z:Z(y)};const r=mesh.hits(o,{x:0,y:1,z:0},40).find(q=>q.front&&q.t>40*U);if(r)roof=Math.min(roof,H(o.y+r.t))}
      const a=poly.reduce((s,q,i)=>{const r=poly[(i+1)%poly.length];return s+q[0]*r[1]-r[0]*q[1]},0);if(Math.abs(a)<1){if(!mixd)thin(t,l);return}if(a<0)poly=poly.slice().reverse();const mx=Math.max(...poly.map(q=>q[2]));if(roof<mx+4){if(!mixd)thin(t,l);return}clips.push({p:poly.map(q=>q.map(v=>+v.toFixed(2))),top:+roof.toFixed(1),t:mixd?1:0});made++};
    if(!mixd)put(p);else{ // só os quadrados onde se pisa sem poder
      const cells=new Set(l.map(([x,y])=>Math.round(x/G)+','+Math.round(y/G)));for(const c of cells){const [i,j]=c.split(',').map(Number);let q=p;for(const [ax,at,s] of [[0,i*G-4,1],[0,i*G+4,-1],[1,j*G-4,1],[1,j*G+4,-1]]){const o=[];q.forEach((a,k)=>{const b=q[(k+1)%q.length],u=(a[ax]-at)*s,v=(b[ax]-at)*s;if(u>=0)o.push(a);if(u*v<0)o.push(a.map((z,m)=>z+(b[m]-z)*u/(u-v)))});q=o;if(q.length<3)break}if(q.length>2)put(q)}}}
  console.log('iter',it,'nós',nodes.length,'apoios ilegais',bad.size,'misturados',mix,'novos',made,'total',clips.length,((performance.now()-t0)/1000).toFixed(0)+'s','sem face',JSON.stringify(lone.slice(0,4)));
  const miss=areas.filter(a=>{const x=(a.x0+a.x1)/2,y=(a.y0+a.y1)/2;return !nodes.some(n=>n.x>a.x0-24&&n.x<a.x1+24&&n.y>a.y0-24&&n.y<a.y1+24&&n.h>a.lo-40&&n.h<a.hi+40)});if(it===ITER-1)console.log('áreas do original sem alcance',miss.length,JSON.stringify(miss.map(a=>[a.name,a.x0,a.x1,a.y0,a.y1,a.lo|0]).slice(0,20)));
  floorNodes=nodes;if(!bad.size)break;
}

// piso visto de cima em volta de cada ponto pisável; tipo 0 aberto, 1 coberto, 2 objeto baixo, 3 objeto alto
const cells=new Map(),key=wk,done=new Set();
const down=(x,y,h)=>{const r=mesh.hits({x:X(x),y:Y(h),z:Z(y)},{x:0,y:-1,z:0},4).find(q=>q.front),g=town.sweep({x:X(x),y:Y(h),z:Z(y)},{x:X(x),y:Y(h)-4,z:Z(y)},.001,.001,.001),f=r?H(Y(h)-r.t):-1e9;return g.fraction<1&&!g.startSolid?Math.max(f,H(Y(h)-4*g.fraction)):f};
for(const {x,y,h,ok} of floorNodes){if(ok!==1)continue;const ci=Math.round(x/G),cj=Math.round(y/G);
  for(let i=ci-2;i<=ci+2;i++)for(let j=cj-2;j<=cj+2;j++){const q=Math.round(h/12),dk=key(i,j)*1000+q+500;if(done.has(dk))continue;done.add(dk);
    const px=i*G,py=j*G;
    // parede no caminho entre o ponto e o quadrado
    const o={x:X(x),y:Y(h+40),z:Z(y)},v={x:(px-x)*U,y:0,z:-(py-y)*U};if(mesh.hits(o,v,1).some(q=>q.front)||!town.clear(o,{x:X(px),y:o.y,z:Z(py)})){done.delete(dk);continue}
    const f=down(px,py,h+40);if(f<h-28||f>h+28)continue;
    const l=cells.get(key(i,j))??[];if(l.some(c=>Math.abs(c.h-f)<30))continue;const up=mesh.hits({x:X(px),y:Y(f+60),z:Z(py)},{x:0,y:1,z:0},7).some(q=>q.front);l.push({h:f,roof:up?1:0});cells.set(key(i,j),l)}}
// buracos pequenos cercados de piso: caixas, colunas e bancadas
const at=k=>[Math.floor(k/4096)-2000,k%4096-2000];const fl=new Map([...cells].map(([k,l])=>[k,l.slice()]));
const seen=new Set();let obj=0;
for(const k of [...cells.keys()]){const [i0,j0]=at(k);for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){const s=key(i0+a,j0+b);if(cells.has(s)||seen.has(s))continue;const st=[s],g=[];seen.add(s);let big=false;while(st.length){const c=st.pop();g.push(c);const [i,j]=at(c);if(i<-420||i>200||j<-360||j>150){big=true;continue}for(const [u,v] of [[1,0],[-1,0],[0,1],[0,-1]]){const n=key(i+u,j+v);if(!cells.has(n)&&!seen.has(n)){seen.add(n);st.push(n)}}}
  if(big||g.length>300)continue;for(const c of g){const [i,j]=at(c);let y=-1e9;for(let r=1;r<14&&y<-1e8;r++)for(const [u,v] of [[r,0],[-r,0],[0,r],[0,-r]]){const q=cells.get(key(i+u,j+v));if(q)y=Math.max(y,...q.map(z=>z.h))}const t=down(i*G,j*G,y+150)-y;fl.set(c,[{h:y,roof:t>75||t<-60?3:t>14?2:0}]);obj++}}}
const rects=[],lay=[];for(const [k,l] of fl)l.sort((a,b)=>a.h-b.h).forEach((c,n)=>{(lay[n]??=new Map()).set(k,Math.round((c.h+400)/12)*4+c.roof)});
for(const m of lay){const left=new Map(m);const ks=[...m.keys()].sort((a,b)=>a-b);for(const k of ks){if(!left.has(k))continue;const v=left.get(k);const [i,j]=at(k);let w=1,e=1;while(left.get(key(i,j+w))===v)w++;for(;;){let ok=true;for(let q=0;q<w&&ok;q++)if(left.get(key(i+e,j+q))!==v)ok=false;if(!ok)break;e++}for(let a=0;a<e;a++)for(let q=0;q<w;q++)left.delete(key(i+a,j+q));rects.push([i+500,j+500,e,w,v])}}
const b64=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength).toString('base64');
const C=[];for(const c of clips){C.push(c.p.length,Math.round(c.top*4));for(const q of c.p)for(const v of q)C.push(Math.round(v*4))}
fs.writeFileSync(OUT,`// Gerado por tools/mirage-clips.mjs. Não editar à mão.
/** Bloqueios só para o corpo, em 1/4 de unidade: [lados, topo, (x, y, z) da base...] por prisma. */
export const clips="${b64(Int16Array.from(C))}";
/** Piso jogável em quadrados de 8 unidades: [x, y, largura, fundo, altura*4 + tipo]. */
export const floors="${b64(Uint16Array.from(rects.flat()))}";
`);
console.log('células',cells.size,'objetos',obj,'camadas',lay.length,'retângulos',rects.length,'bloqueios',clips.length,'kB',fs.statSync(OUT).size/1024|0);
