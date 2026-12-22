import fs from 'node:fs';
import {Quaternion,Vector3} from 'three';
// Conversor para o GLB fornecido. Execute da raiz com node tools/mirage.mjs <arquivo.glb>.
// Depois rode tools/mirage-vila.mjs (troca de objetos) e tools/mirage-clips.mjs para refazer os bloqueios e o radar.
if(!process.argv[2])throw Error('Informe o arquivo GLB da Mirage.');
const data=fs.readFileSync(process.argv[2]),end=20+data.readUInt32LE(12);
const gltf=JSON.parse(data.subarray(20,end));
function read(i){
  const a=gltf.accessors[i],v=gltf.bufferViews[a.bufferView],T={5126:Float32Array,5123:Uint16Array,5125:Uint32Array,5121:Uint8Array}[a.componentType];
  return new T(data.buffer,data.byteOffset+end+8+(a.byteOffset??0)+(v.byteOffset??0),a.count*(a.type==='VEC3'?3:1));
}
const mesh=[],v=new Vector3();
for(const node of gltf.nodes){
  if(/blocklight|overlay/.test(node.name))continue;
  const q=new Quaternion(...node.rotation).normalize(),t=new Vector3(...(node.translation??[0,0,0])),scale=new Vector3(...node.scale);
  for(const p of gltf.meshes[node.mesh].primitives){
    const pos=read(p.attributes.POSITION),idx=read(p.indices),vs=[];
    for(let i=0;i<pos.length;i+=3){
      v.fromArray(pos,i).multiply(scale).applyQuaternion(q).add(t).divideScalar(.0254);
      vs.push([v.z,-v.x,v.y].map(n=>Math.round(n*4)/4));
    }
    for(let i=0;i<idx.length;i+=3){
      const [a,b,c]=[vs[idx[i]],vs[idx[i+2]],vs[idx[i+1]]];
      const d=b.map((x,j)=>x-a[j]),e=c.map((x,j)=>x-a[j]);
      const n=d.map((_,j)=>d[(j+1)%3]*e[(j+2)%3]-e[(j+1)%3]*d[(j+2)%3]);
      const area=Math.hypot(...n)/2;if(area<.05)continue;
      const key=p.material??-1;
      mesh.push({a,b,c,n,key,area});
    }
  }
}
// Malha indexada com precisão de 1/4 de unidade Source. O material ocupa
// o byte superior do primeiro índice. Inverta a orientação na troca Y/Z.
const points=[],triangles=[],indices=new Map();
function index(p) {
  const k=p.join('/');
  let i=indices.get(k);
  if(i===undefined){i=points.length/3;indices.set(k,i);points.push(...p.map(n=>n*4))}
  return i;
}
for(const {a,b,c,key,area} of mesh){
  if(area<0.75 || [a,b,c].every(v=>v[2]<-420))continue;
  const i=index(a),j=index(b),k=index(c);
  if(Math.max(i,j,k)>=0x1000000)throw Error('mesh too large');
  triangles.push(i|((key+1)<<24),k,j);
}
const file=Buffer.concat([Buffer.from(new Uint32Array([points.length,triangles.length]).buffer),
  Buffer.from(new Int16Array(points).buffer),Buffer.alloc((points.length%2)*2),Buffer.from(new Uint32Array(triangles).buffer)]);
fs.writeFileSync('src/client/render/mirage.bin',file);
console.log('points',points.length/3,'triangles',triangles.length/3,'bytes',file.length);
