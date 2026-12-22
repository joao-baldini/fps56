import * as THREE from 'three';
import { indices, openPack, positions } from '../../shared/maps/pacote.ts';
import type { MatId } from '../../shared/materials.ts';
import { meshData } from '../shell.ts';
import { tileSize } from './textures.ts';

export interface PackBatch { mat: MatId; geo: THREE.BufferGeometry; /** Atlas do próprio arquivo; sem ele, a textura do material. */ map?: THREE.Texture; pass: boolean }
export interface Leaf { map: THREE.Texture; uv: number[][] }
const done = new Map<string, Promise<PackBatch[]>>();
/** Lotes prontos para desenhar de um mapa importado. Posições em `step`: a escala fica no objeto. */
export function packMesh(id: string): Promise<{ step: number; batches: PackBatch[]; leaf?: Leaf }> {
  let p = done.get(id); if (!p) done.set(id, (p = meshData(id).then(decode).catch((e: unknown) => { done.delete(id); throw e; }))); return p.then((batches) => ({ step: STEP.get(id)!, batches, leaf: LEAVES.get(id) }));
  async function decode(data: ArrayBuffer): Promise<PackBatch[]> {
    const pack = openPack(data), at = pack.base; STEP.set(id, pack.step);
    const maps = await Promise.all(pack.images.map(async (q) => { const t = new THREE.Texture(await createImageBitmap(new Blob([new Uint8Array(data, at + q.at, q.n)], { type: 'image/webp' }))); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t; }));
    if (pack.leaf) LEAVES.set(id, { map: maps[pack.leaf.img], uv: pack.leaf.uv });
    return pack.batches.map((b) => {
      const g = new THREE.BufferGeometry(), p = positions(pack, b), n = new Int8Array(data, at + b.nor, b.n * 4), uv = b.uv === undefined ? new Float32Array(b.n * 2) : new Float32Array(data, at + b.uv, b.n * 2);
      if (b.uv === undefined) { const k = pack.step / tileSize(b.mat); for (let i = 0; i < b.n; i++) { const x = p[i * 3] * k, y = p[i * 3 + 1] * k, z = p[i * 3 + 2] * k, nx = n[i * 4], ny = n[i * 4 + 1], nz = n[i * 4 + 2]; if (Math.abs(ny) > 76) { uv[i * 2] = x; uv[i * 2 + 1] = -z; } else if (Math.abs(nx) > Math.abs(nz)) { uv[i * 2] = -z * Math.sign(nx); uv[i * 2 + 1] = y; } else { uv[i * 2] = x * Math.sign(nz); uv[i * 2 + 1] = y; } } }
      g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(n, 4), 3, 0, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setAttribute('color', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Uint8Array(data, at + b.col, b.n * 4), 4), 3, 0, true)); g.setIndex(new THREE.BufferAttribute(indices(pack, b), 1));
      return { mat: b.mat, geo: g, map: b.img === undefined ? undefined : maps[b.img], pass: !!b.pass };
    });
  }
}
const STEP = new Map<string, number>(), LEAVES = new Map<string, Leaf>();
