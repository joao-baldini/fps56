import * as THREE from 'three';
import type { MatId } from '../../shared/materials.ts';
import { VISTA } from '../../shared/maps/mirage.ts';
import { tileSize } from './textures.ts';

type Batch = {mat:MatId; geo:THREE.BufferGeometry};
let pending: Promise<Batch[]> | undefined;

/** Só baixa a malha detalhada ao selecionar o mapa. A física não depende da rede. */
export function mirageMesh(): Promise<Batch[]> {
  return pending ??= fetch(new URL('./mirage.bin', import.meta.url)).then(r=>{
    if (!r.ok) throw new Error('Mirage HTTP '+r.status);
    return r.arrayBuffer();
  }).then(decode).catch(e=>{pending=undefined;throw e;});
}

/** Peça solta da malha: triângulos do mesmo material que se tocam. Medidas em unidades do arquivo. */
interface Part { lo:number[]; hi:number[]; n:number; sx:number; sy:number; xx:number; yy:number; xy:number; thin:number; len:number; h:number; key:number; blue?:boolean }

/** Junta os triângulos em peças e mede cada uma: é o que separa porta, janela, caixote e meio-fio. */
function parts(p:Int16Array, idx:Uint32Array, ni:number, nv:number, id:number): (i:number)=>Part {
  const up=new Int32Array(nv/3).map((_,i)=>i), root=(i:number)=>{while(up[i]!==i){up[i]=up[up[i]];i=up[i];}return i;};
  for(let i=0;i<ni;i+=3) if((idx[i]>>>24)-1===id){
    const a=root(idx[i]&0xffffff);up[root(idx[i+1])]=a;up[root(idx[i+2])]=a;
  }
  const all=new Map<number,Part>();
  for(let i=0;i<ni;i+=3) if((idx[i]>>>24)-1===id){
    const k=root(idx[i+1]);let c=all.get(k);
    if(!c)all.set(k,c={lo:[1e9,1e9,1e9],hi:[-1e9,-1e9,-1e9],n:0,sx:0,sy:0,xx:0,yy:0,xy:0,thin:0,len:0,h:0,key:k});
    for(const v of [idx[i]&0xffffff,idx[i+1],idx[i+2]]){
      const x=p[v*3]/4,y=-p[v*3+1]/4,z=p[v*3+2]/4;
      [x,y,z].forEach((q,j)=>{c.lo[j]=Math.min(c.lo[j],q);c.hi[j]=Math.max(c.hi[j],q);});
      c.n++;c.sx+=x;c.sy+=y;c.xx+=x*x;c.yy+=y*y;c.xy+=x*y;
    }
  }
  for(const c of all.values()){
    // Espessura e comprimento em planta pelos eixos principais, para portas em qualquer ângulo.
    const mx=c.sx/c.n,my=c.sy/c.n,a=c.xx/c.n-mx*mx,b=c.yy/c.n-my*my,k=c.xy/c.n-mx*my,r=Math.hypot((a-b)/2,k);
    c.thin=Math.sqrt(12*Math.max(0,(a+b)/2-r));c.len=Math.sqrt(12*Math.max(0,(a+b)/2+r));c.h=c.hi[2]-c.lo[2];
  }
  return i=>all.get(root(idx[i+1]))!;
}

// Azul-cobalto no A e no meio; turquesa no B, para reconhecer o lado de longe.
const COBALT=0x3a7fce, SEA=0x3aa3cb, WHITE=0xffffff, STONE=0xf1ece2, OAK=0xc99f6c;

const STOCK=[[-760,-120,-2460,-1960,20],[-300,0,-1720,-1400,20],[-2260,-1500,-420,420,20],[180,480,-860,-440,40],[-800,-560,-1500,-1100,20],[-1500,-1180,-1500,-1200,20]];

function decode(data:ArrayBuffer):Batch[] {
  const [nv,ni]=new Uint32Array(data,0,2);
  const p=new Int16Array(data,8,nv), idx=new Uint32Array(data,8+4*Math.ceil(nv/2),ni);
  // Pilhas de caixas e barris nos dois pontos e na carroça do meio: madeira, não esquadria.
  const stock=(c:Part)=>STOCK.some(([x0,x1,y0,y1,z])=>c.lo[0]>x0&&c.hi[0]<x1&&c.lo[1]>y0&&c.hi[1]<y1&&c.hi[2]<z);
  const wood=parts(p,idx,ni,nv,1), trim=parts(p,idx,ni,nv,3), wall=parts(p,idx,ni,nv,17), panels=new Set<Part>();
  for(let i=0;i<ni;i+=3) if((idx[i]>>>24)-1===1){
    const c=wood(i);if(c.h>36&&c.h<260&&c.thin<20&&c.len>16&&c.len<260&&c.len<c.h*3.2&&!stock(c))panels.add(c);
  }
  // Puxadores, arcos e treliças acompanham a folha em que estão presos.
  const near=[...panels], cx=(c:Part,j:number)=>(c.lo[j]+c.hi[j])/2;
  const blue=(c:Part)=>c.blue??=panels.has(c)||!stock(c)&&c.len<230&&near.some(q=>[0,1,2].every(j=>cx(c,j)>q.lo[j]-9&&cx(c,j)<q.hi[j]+9));

  /** Material e cor de um triângulo; coordenadas do arquivo, `up` é a normal vertical. */
  const dress=(i:number,x:number,y:number,z:number,up:number):[MatId,number]=>{
    const id=(idx[i]>>>24)-1, paint=x<-1250&&y>-420?SEA:COBALT, floor=up>.65&&z<12;
    if(id===13||id===16)return floor?['lages',WHITE]:['cal',WHITE];
    if(id===17||id===19){
      // Casas em creme e rosa-queimado quebram o branco, sempre longe do chão de jogo.
      const c=id===17?wall(i):undefined, k=c?Math.imul(c.key,2654435761)>>>24:255;
      return ['cal',c&&c.lo[2]>-20&&k<46?(k<26?0xfbeccb:0xf8dcc8):WHITE];
    }
    if(id===1){
      const c=wood(i);
      if(x>-1010&&x<-720&&y>270&&y<550&&z>370)return panels.has(c)?['pintura',COBALT]:['cal',WHITE];
      if(c.h<16&&c.len>90||c.len>230&&c.thin<22&&c.h<c.len*.35&&c.lo[2]<-60&&y>-2020||c.h<44&&c.len>90&&c.thin>20&&c.lo[2]>-172&&x>1100)return ['cal',STONE];
      // Grades do mirante e do portão da base TR.
      if(y<-2020&&x<-1500||y>690&&x>980&&x<1300)return ['pintura',COBALT];
      if(c.h>150&&c.h<200&&c.len>140&&c.len<260&&c.thin>45)return ['cal',WHITE];
      // Toldos do mercado do B e lonas: pano cru.
      if(x<-1780&&y>100&&y<620&&z>-70&&c.len>240&&c.thin>90)return ['cal',0xfff3dc];
      if(x<-2040&&y>620&&y<830&&z<-60)return ['pintura',SEA];
      if(blue(c))return ['pintura',paint];
      const k=c.key%7;
      return ['pintura',k===0?0x86aacb:k===1?0xe9e4d8:k===2?0xb78a59:OAK];
    }
    if(id===3){
      const c=trim(i);
      if(up>.65&&z<-60)return ['marble',WHITE];
      if(c.len<230&&c.h>30&&near.some(q=>[0,1,2].every(j=>cx(q,j)>c.lo[j]-4&&cx(q,j)<c.hi[j]+4)))return ['cal',0xdfe8f1];
      return ['cal',STONE];
    }
    if(id===14&&STOCK.some(([x0,x1,y0,y1,h])=>x>x0&&x<x1&&y>y0&&y<y1&&z<h))return ['pintura',Math.floor(x/70)%3?OAK:0x8fb4d6];
    if(id===14||id===18)return ['pintura',id===14&&Math.round(x/90)%2?0xe9e4d8:paint];
    if(id<0)return ['pintura',0x3a6ea6];
    if(up>.65&&z<0)return ['marble',WHITE];
    return ['cal',WHITE];
  };

  const bins=new Map<MatId,number[]>(), col=new THREE.Color();
  const read=(i:number)=>[p[i*3]/4,-p[i*3+1]/4,p[i*3+2]/4];
  const U=.0254, emit=(mat:MatId,n:number[],tint:number,poly:number[][])=>{
    let out=bins.get(mat);if(!out)bins.set(mat,out=[]);
    const tile=tileSize(mat);col.set(tint);
    for(let k=1;k<poly.length-1;k++)for(const q of [poly[0],poly[k],poly[k+1]]){
      const x=(q[0]+400)*U,y=(q[2]+224)*U,z=(-q[1]-640)*U, flat=Math.abs(n[1])>.6, side=Math.abs(n[0])>Math.abs(n[2]);
      // Encardido leve junto ao chão das paredes altas; o resto é a sombra que desenha.
      const shade=flat?1:.9+.1*THREE.MathUtils.clamp((y+1)/4,0,1);
      out.push(x,y,z,n[0],n[1],n[2],(flat?x:side?-z*Math.sign(n[0]):x*Math.sign(n[2]))/tile,(flat?-z:y)/tile,col.r*shade,col.g*shade,col.b*shade);
    }
  };
  for(let i=0;i<ni;i+=3){
    const a=read(idx[i]&0xffffff),b=read(idx[i+1]),c=read(idx[i+2]);
    const e=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],f=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
    // Produto vetorial já em eixos do jogo (X, Z para cima vira Y, -Y vira Z).
    const nx=e[1]*f[2]-e[2]*f[1],ny=e[2]*f[0]-e[0]*f[2],nz=e[0]*f[1]-e[1]*f[0],L=Math.hypot(nx,ny,nz)||1,n=[nx/L,nz/L,-ny/L];
    const [mat,tint]=dress(i,(a[0]+b[0]+c[0])/3,(a[1]+b[1]+c[1])/3,(a[2]+b[2]+c[2])/3,n[1]);
    let list=[[a,b,c]];
    for(const v of VISTA)list=list.flatMap(q=>outside(q,v));
    for(const q of list)emit(mat,n,tint,q);
  }
  return [...bins].map(([mat,list])=>{
    const geo=new THREE.BufferGeometry(),buffer=new THREE.InterleavedBuffer(new Float32Array(list),11);
    for(const [name,n,k] of [['position',3,0],['normal',3,3],['uv',2,6],['color',3,8]] as const)
      geo.setAttribute(name,new THREE.InterleavedBufferAttribute(buffer,n,k));
    return {mat,geo};
  });
}

/** Pedaços de um polígono convexo fora do volume da vista. */
function outside(poly:number[][],[x0,x1,y0,y1,z]:number[]):number[][][] {
  if(poly.every(q=>q[0]<=x0)||poly.every(q=>q[0]>=x1)||poly.every(q=>q[1]<=y0)||poly.every(q=>q[1]>=y1)||poly.every(q=>q[2]<=z))return [poly];
  const keep:number[][][]=[];let rest=poly;
  for(const [axis,at,sign] of [[0,x0,1],[0,x1,-1],[1,y0,1],[1,y1,-1],[2,z,1]]){
    const inside:number[][]=[],out:number[][]=[];
    rest.forEach((a,i)=>{
      const b=rest[(i+1)%rest.length],s=(a[axis]-at)*sign,t=(b[axis]-at)*sign;
      if(s>=0)inside.push(a);if(s<=0)out.push(a);
      if(s*t<0){const m=a.map((v,k)=>v+(b[k]-v)*s/(s-t));inside.push(m);out.push(m);}
    });
    if(out.length>2)keep.push(out);
    rest=inside;if(rest.length<3)break;
  }
  return keep;
}
