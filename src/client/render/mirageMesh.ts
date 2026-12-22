import * as THREE from 'three';
import type { MatId } from '../../shared/materials.ts';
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

function decode(data:ArrayBuffer):Batch[] {
  const [nv,ni]=new Uint32Array(data,0,2);
  const p=new Int16Array(data,8,nv), idx=new Uint32Array(data,8+4*Math.ceil(nv/2),ni);
  const a=new THREE.Vector3(), b=a.clone(), c=a.clone(), normal=a.clone(), edge=a.clone(), col=new THREE.Color();
  const read=(v:THREE.Vector3,i:number)=>v.set(p[i*3]/4+400,p[i*3+2]/4+224,p[i*3+1]/4-640).multiplyScalar(.0254);
  const groups=new Map<MatId,number[]>();
  // O GLB original usa materiais de teste. Revestimento por orientação e setor.
  for(let i=0;i<ni;i+=3){
    const id=(idx[i]>>>24)-1;
    read(a,idx[i]&0xffffff);read(b,idx[i+1]);read(c,idx[i+2]);
    normal.crossVectors(edge.subVectors(b,a),normal.subVectors(c,a)).normalize();
    const x=(a.x+b.x+c.x)/3,z=(a.z+b.z+c.z)/3;
    const mat:MatId=id===1||id===0?'wood':id<0?'metal':normal.y>0.65?
      a.y>6?'roof':z<0?'tiles':'sandstone':id<13?'sandbrick':id<17?'stucco':'plaster';
    let group=groups.get(mat);
    if(!group)groups.set(mat,group=[]);
    group.push(i);
  }
  const result:Batch[]=[];
  const limewash = new THREE.Color(0xffebcd), clay = new THREE.Color(0xf4bf94);
  const windowBlue = new THREE.Color(0xb0c7cc);
  for(const [mat,group] of groups){
    const stride=11,arr=new Float32Array(group.length*3*stride),tile=tileSize(mat);
    let off=0;
    for(const i of group){
      read(a,idx[i]&0xffffff);read(b,idx[i+1]);read(c,idx[i+2]);
      normal.crossVectors(edge.subVectors(b,a),normal.subVectors(c,a)).normalize();
      const wall=mat==='plaster'||mat==='stucco';
      col.set(mat==='wood'?0xba9979:mat==='metal'?0x53616a:0xfff3df);
      for(const v of [a,b,c]){
        if (wall) {
          // Argila e cal no B. Preserve o azul só junto ao janelão, sem cortes entre triângulos.
          const { smoothstep } = THREE.MathUtils;
          const west = 1 - smoothstep(v.x, -17, -13);
          const blue = west * smoothstep(v.x, -25, -20) * (1 - smoothstep(Math.abs(v.z), 4, 10));
          const bSite = west * (1 - smoothstep(v.z, -16, -9));
          col.set(v.x>8?0xffcfad:v.z>18?0xffdead:0xffedce)
            .lerp(mat==='stucco'?clay:limewash,bSite).lerp(windowBlue,blue);
        }
        const shade=0.78+0.22*THREE.MathUtils.clamp((v.y+1)/6,0,1);
        v.toArray(arr,off);normal.toArray(arr,off+3);
        arr[off+6]=(Math.abs(normal.y)>.6?v.x:Math.abs(normal.x)>Math.abs(normal.z)?-v.z*Math.sign(normal.x):v.x*Math.sign(normal.z))/tile;
        arr[off+7]=(Math.abs(normal.y)>.6?-v.z:v.y)/tile;
        arr[off+8]=col.r*shade;arr[off+9]=col.g*shade;arr[off+10]=col.b*shade;
        off+=stride;
      }
    }
    const geo=new THREE.BufferGeometry(),buffer=new THREE.InterleavedBuffer(arr,stride);
    for(const [name,n,k] of [['position',3,0],['normal',3,3],['uv',2,6],['color',3,8]] as const)
      geo.setAttribute(name,new THREE.InterleavedBufferAttribute(buffer,n,k));
    result.push({mat,geo});
  }
  return result;
}
