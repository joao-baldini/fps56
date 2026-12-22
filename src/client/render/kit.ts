import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type Finish = 'metal' | 'matte' | 'glow' | 'steel' | 'poly' | 'wood';

export const FINISH: Record<Finish, THREE.Material> = {
  steel: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.72 }),
  poly: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0.05 }),
  wood: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0 }),
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55 }),
  matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
};
type V3 = [number, number, number];

/** Monta modelos a partir de peças simples e junta tudo em uma malha por acabamento. */
export class Kit {
  private bins: Record<Finish, THREE.BufferGeometry[]> = { metal: [], matte: [], glow: [], steel: [], poly: [], wood: [] };
  private s: number;
  /** Clareia os chanfros: metal gasto nas quinas. 1 = desligado. */
  edge = 1;
  constructor(s = 1) { this.s = s; }

  add(g: THREE.BufferGeometry, color: number, f: Finish = 'matte'): this {
    const q = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k);
    const n = q.attributes.position.count, a = new Float32Array(n * 3), c = new THREE.Color(color), N = q.attributes.normal, worn = this.edge > 1 && f === 'steel' && g instanceof THREE.ExtrudeGeometry;
    // chanfro = face que não é nem a tampa nem a lateral da silhueta
    for (let i = 0; i < n; i++) { const m = Math.max(Math.abs(N.getX(i)), Math.abs(N.getY(i)), Math.abs(N.getZ(i))), x = Math.abs(N.getX(i)), k = worn && x > 0.2 && x < 0.97 && m < 0.97 ? this.edge : 1; a.set([c.r * k, c.g * k, c.b * k], i * 3); }
    q.setAttribute('color', new THREE.BufferAttribute(a, 3)); this.bins[f].push(q); this.latest = q; return this;
  }
  private latest?: THREE.BufferGeometry;
  /** Última peça colocada, para um ajuste fino de posição. */
  last(): THREE.BufferGeometry { return this.latest!; }
  box(w: number, h: number, d: number, at: V3, color: number, f: Finish = 'matte', rot: V3 = [0, 0, 0]): this {
    const g = new THREE.BoxGeometry(w, h, d); g.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]).translate(...at); return this.add(g, color, f);
  }
  ball(r: number, at: V3, color: number, sc: V3 = [1, 1, 1], f: Finish = 'matte', seg = 14): this {
    const g = new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7)); g.scale(...sc).translate(...at); return this.add(g, color, f);
  }
  /** Cilindro entre dois pontos. */
  rod(a: V3, b: V3, r0: number, r1: number, color: number, f: Finish = 'matte', seg = 12): this {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B), g = new THREE.CylinderGeometry(r1, r0, L, seg);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    return this.add(g, color, f);
  }
  limb(a: V3, b: V3, r: number, color: number): this { return this.rod(a, b, r, r, color, 'matte', 10).ball(r, a, color, [1, 1, 1], 'matte', 10).ball(r, b, color, [1, 1, 1], 'matte', 10); }
  /** Silhueta lateral [frente, altura] extrudada na largura, com chanfro. Frente = -Z. */
  side(pts: [number, number][], w: number, color: number, f: Finish = 'metal', bevel = 0.35, x = 0, holes: [number, number][][] = []): this {
    const v = (l: [number, number][]) => l.map(([a, b]) => new THREE.Vector2(a, b)), sh = new THREE.Shape(v(pts)); for (const h of holes) sh.holes.push(new THREE.Path(v(h)));
    const g = new THREE.ExtrudeGeometry(sh, { depth: w - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, bevelOffset: -bevel * 0.5, curveSegments: 4 });
    g.translate(0, 0, -(w - bevel * 2) / 2).rotateY(Math.PI / 2).translate(x, 0, 0); return this.add(g, color, f);
  }
  /** Seção transversal [lado, altura] esticada ao longo do cano. */
  bar(pts: [number, number][], f0: number, f1: number, color: number, f: Finish = 'steel', bevel = 0.15): this {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b))), { depth: f1 - f0 - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, bevelOffset: -bevel });
    g.translate(0, 0, -f1 + bevel); return this.add(g, color, f);
  }
  /** Peça torneada: [frente, raio] em volta do eixo do cano. */
  lathe(pts: [number, number][], y: number, color: number, f: Finish = 'steel', sx = 1, sy = 1, seg = 24): this {
    return this.add(new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(b, a)), seg).rotateX(-Math.PI / 2).scale(sx, sy, 1).translate(0, y, 0), color, f);
  }
  /** Mira aberta: moldura vazada centrada em (0, y), para enxergar o alvo através dela. */
  sight(y: number, f0: number, f1: number, r: number, color: number): this {
    const L = f1 - f0, z = -(f0 + f1) / 2, t = 0.3;
    return this.box(r * 2 + t * 2, t, L, [0, y + r + t / 2, z], color, 'metal').box(r * 2 + t * 2, t, L, [0, y - r - t / 2, z], color, 'metal').box(t, r * 2, L, [r + t / 2, y, z], color, 'metal').box(t, r * 2, L, [-r - t / 2, y, z], color, 'metal');
  }
  tube(f0: number, f1: number, y: number, r: number, color: number, f: Finish = 'metal', r1 = r, x = 0): this { return this.rod([x, y, -f0], [x, y, -f1], r, r1, color, f, 14); }
  /** Tubo oco, para olhar através dele. */
  ring(f0: number, f1: number, y: number, r: number, t: number, color: number, f: Finish = 'steel', x = 0): this {
    const p = [[r, f0], [r + t, f0], [r + t, f1], [r, f1], [r, f0]].map(([a, b]) => new THREE.Vector2(a, b));
    return this.add(new THREE.LatheGeometry(p, 24).toNonIndexed().rotateX(-Math.PI / 2).translate(x, y, 0), color, f);
  }
  /** Malha pronta, em metros e já com a cor de cada vértice. */
  mesh(g: THREE.BufferGeometry, f: Finish): this { const q = g.clone(); q.scale(1 / this.s, 1 / this.s, 1 / this.s); this.bins[f].push(q); return this; }
  build(): THREE.Group {
    const o = new THREE.Group();
    for (const k of Object.keys(this.bins) as Finish[]) if (this.bins[k].length) {
      const g = mergeGeometries(this.bins[k])!; g.scale(this.s, this.s, this.s); const m = new THREE.Mesh(g, FINISH[k]); m.castShadow = true; o.add(m);
    }
    return o;
  }
}
