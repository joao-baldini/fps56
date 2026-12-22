import fs from 'node:fs';
import {GONE} from '../src/shared/maps/vila.ts';
// Tira da malha as peças soltas que a vila substitui (maps/vila.ts): van, guarita, paletes e cilindros.
// Rode depois de tools/mirage.mjs e antes de tools/mirage-clips.mjs. Rodar de novo não muda nada.
const FILE='src/client/render/mirage.bin',d=fs.readFileSync(FILE),ab=d.buffer.slice(d.byteOffset,d.byteOffset+d.length),[nv,ni]=new Uint32Array(ab,0,2);
const p=new Int16Array(ab,8,nv),idx=new Uint32Array(ab,8+4*Math.ceil(nv/2),ni),LOOSE=new Set([1,14,-1,18,3]),up=new Int32Array(nv/3*32).map((_,i)=>i);
const root=i=>{while(up[i]!==i){up[i]=up[up[i]];i=up[i]}return i},tri=i=>[idx[i]&0xffffff,idx[i+1],idx[i+2]],id=i=>idx[i]>>>24;
for(let i=0;i<ni;i+=3){const [a,b,c]=tri(i).map(v=>v*32+id(i)),r=root(a);up[root(b)]=r;up[root(c)]=r}
// Uma peça sai quando cabe inteira num dos volumes.
const box=new Map();
for(let i=0;i<ni;i+=3){const r=root(tri(i)[0]*32+id(i));let q=box.get(r);if(!q)box.set(r,q=[1e9,-1e9,1e9,-1e9,1e9,-1e9]);
  for(const v of tri(i))[p[v*3]/4,-p[v*3+1]/4,p[v*3+2]/4].forEach((n,k)=>{q[k*2]=Math.min(q[k*2],n);q[k*2+1]=Math.max(q[k*2+1],n)})}
const gone=i=>LOOSE.has(id(i)-1)&&GONE.some(g=>box.get(root(tri(i)[0]*32+id(i))).every((n,k)=>k%2?n<=g[k]:n>=g[k]));
// Etiquetas, fitas e tampos soldados ao piso ou à parede saem triângulo a triângulo, acima do rés do chão.
const SCRAP=new Set([0,13,20]),scrap=i=>SCRAP.has(id(i)-1)&&GONE.some(g=>{const l=tri(i).map(v=>[p[v*3]/4,-p[v*3+1]/4,p[v*3+2]/4]);return l.every(q=>q.every((n,k)=>n>=g[k*2]&&n<=g[k*2+1]))&&Math.max(...l.map(q=>q[2]))>g[4]+22});
const used=new Map(),points=[],out=[],put=v=>{let n=used.get(v);if(n===undefined){n=used.size;used.set(v,n);points.push(p[v*3],p[v*3+1],p[v*3+2])}return n};
for(let i=0;i<ni;i+=3)if(!gone(i)&&!scrap(i)){const [a,b,c]=tri(i).map(put);out.push((a|(id(i)<<24))>>>0,b,c)}
const file=Buffer.concat([Buffer.from(new Uint32Array([points.length,out.length]).buffer),Buffer.from(new Int16Array(points).buffer),Buffer.alloc((points.length%2)*2),Buffer.from(new Uint32Array(out).buffer)]);
fs.writeFileSync(FILE,file);console.log('triângulos trocados',(ni-out.length)/3,'restam',out.length/3,'bytes',file.length);
