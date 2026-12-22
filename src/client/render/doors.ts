import * as THREE from 'three';
import type { GameMap } from '../../shared/maps/builder.ts';
import { LEAF, type Door } from '../../shared/doors.ts';
import { packMesh } from './packMesh.ts';
import { surface } from './world.ts';

/** Segundos para a folha ir de um lado ao outro. */
const SWING = 0.4;

/** Folhas que giram na dobradiça, com a chapa da porta original do mapa e puxadores dos dois lados. */
export class Doors {
  readonly root = new THREE.Group();
  private hinges: { g: THREE.Group; turn: number; i: number }[] = []; private at: number[] = [];

  constructor(map: GameMap) {
    if (!map.doors) return; const doors = map.doors;
    void packMesh(map.id).then(({ leaf }) => { if (leaf) doors.forEach((d, i) => { this.leaf(d, i, -1, leaf.map, leaf.uv[0]); this.leaf(d, i, 1, leaf.map, leaf.uv[1]); }); }).catch((e: unknown) => console.warn('portas', e));
  }

  /** `s`: -1 para a folha da esquerda (dobradiça em x0), 1 para a da direita. */
  private leaf(d: Door, i: number, s: number, map: THREE.Texture, [u0, v0, u1, v1]: number[]): void {
    const w = (d.x1 - d.x0) / 2 - 0.006, h = d.y1 - d.y0 - 0.015, g = new THREE.BoxGeometry(w, h, LEAF - 0.012), p = g.attributes.position, uv = g.attributes.uv, n = g.attributes.normal, c = new Float32Array(p.count * 3).fill(0.82);
    // a chapa aparece inteira nas duas faces; na borda, uma tira dela
    for (let k = 0; k < p.count; k++) { const a = p.getX(k) / w + 0.5, b = p.getY(k) / h + 0.5; uv.setXY(k, Math.abs(n.getZ(k)) > 0.5 ? u0 + (u1 - u0) * a : u0 + 0.01 + (p.getZ(k) > 0 ? 0.008 : 0), v1 - (v1 - v0) * b); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const hinge = new THREE.Group(), body = new THREE.Group(), add = (geo: THREE.BufferGeometry, mat: 'metal' | 'panel', own: THREE.Texture | undefined, x: number, y: number, z: number) => { const o = new THREE.Mesh(geo, surface(mat, own)); o.userData.mat = mat; o.userData.map = own; o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; body.add(o); };
    add(g, 'metal', map, -s * w / 2, h / 2, d.to * LEAF / 2);
    const bar = (a: number, b: number, e: number) => { const q = new THREE.BoxGeometry(a, b, e); q.setAttribute('color', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count * 3).fill(0.1), 3)); return q; };
    for (const f of [-1, 1]) { const z = d.to * LEAF / 2 + f * LEAF / 2, x = -s * (w - 0.17); add(bar(0.045, 0.42, 0.035), 'metal', undefined, x, 1.06, z + f * 0.055); for (const y of [0.89, 1.23]) add(bar(0.05, 0.05, 0.06), 'metal', undefined, x, y, z + f * 0.025); }
    hinge.position.set(s < 0 ? d.x0 : d.x1, d.y0 + 0.005, d.z); hinge.add(body); this.root.add(hinge); this.hinges.push({ g: hinge, turn: s * d.to * Math.PI / 2, i });
  }

  /** `open` tem um bit por porta aberta. Devolve true enquanto alguma folha ainda gira. */
  update(open: number, dt: number): boolean {
    let moved = false;
    for (const { g, turn, i } of this.hinges) {
      const to = open >> i & 1, a = this.at[i] ?? to; if (g === this.hinges.find((q) => q.i === i)!.g) this.at[i] = a < to ? Math.min(to, a + dt / SWING) : Math.max(to, a - dt / SWING);
      const k = this.at[i], r = turn * k * k * (3 - 2 * k); if (r !== g.rotation.y) { g.rotation.y = r; moved = true; }
    }
    return moved;
  }
}
