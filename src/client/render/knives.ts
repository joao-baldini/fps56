import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Kit } from './kit.ts';
import { weaponModel } from './weapons.ts';
import { clamp } from '../../shared/math.ts';

/**
 * Modelos: "Low Poly Knife Collection", de BUttERflY_Bee (CC-BY-4.0), com as peças separadas e texturas reduzidas.
 * Espaço da faca: origem no meio do cabo, lâmina para -Z, fio para -Y.
 */
const parts = new Map<string, THREE.Mesh>();
export const knivesReady: Promise<void> = new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}facas.glb`).then((g) => {
  g.scene.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.castShadow = true; const t = m.material as THREE.MeshStandardMaterial; t.envMapIntensity = 1.5; for (const x of [t.map, t.normalMap, t.roughnessMap]) if (x) x.anisotropy = 4; parts.set(m.name, m); });
}).catch(() => { /* sem o arquivo, todas usam a faca padrão */ });

export interface KnifeModel { root: THREE.Group; /** Gira em volta do anel ou do furo. */ spin: THREE.Group; /** Lâmina articulada. */ blade: THREE.Group | null; /** Segundo cabo da butterfly. */ arm: THREE.Group | null; ok: boolean }
/** Eixos em metros, [altura, frente]: onde o dedo prende o giro e onde a lâmina e o cabo solto articulam. */
const SPIN: Record<string, [number, number]> = { karambit: [-0.0158, 0.0595], esqueleto: [0, -0.052], butterfly: [-0.004, -0.03] };
const HINGE: Record<string, [number, number][]> = { butterfly: [[-0.0021, -0.0661], [0.0122, -0.0555]], nomade: [[-0.0007, -0.0492]] };

function hinge(o: THREE.Group, [y, z]: [number, number], at: [number, number] = [0, 0]): [THREE.Group, THREE.Group] {
  const g = new THREE.Group(), i = new THREE.Group(); g.position.set(0, y - at[0], z - at[1]); i.position.set(0, -y, -z); g.add(i); o.add(g); return [g, i];
}
export function knifeModel(id: string): KnifeModel {
  const root = new THREE.Group(), [spin, body] = hinge(root, SPIN[id] ?? [0, 0]), get = (n: string) => parts.get(`${id}_${n}`)?.clone(), main = get('corpo');
  if (!main) { const k = weaponModel('knife').root; k.position.set(0, -0.01, 0.045); body.add(k); return { root, spin, blade: null, arm: null, ok: id === 'padrao' }; }
  body.add(main); let blade: THREE.Group | null = null, arm: THREE.Group | null = null; const h = HINGE[id];
  if (h) { const [g, i] = hinge(body, h[0]); blade = g; i.add(get('lamina')!); if (h[1]) { const [g2, i2] = hinge(i, h[1]); arm = g2; i2.add(get('cabo')!); } }
  return { root, spin, blade, arm, ok: true };
}

// ------------------------------------------------------------------ mãos
const GLOVE = 0x3e4248, KNUCKLE = 0x5b626a;
/** Punho fechado em volta de um cabo no eixo Z; cada dedo abre sozinho. O indicador fica em -Z. */
class Fist {
  root = new THREE.Group(); arm: THREE.Group; private f: [THREE.Group, THREE.Group][] = []; private side: number;
  constructor(sleeve: number, cuff: number, side = 1) {
    this.side = side; const g = new THREE.Group(); g.scale.x = side; this.root.add(g);
    g.add(new Kit().ball(0.034, [0.022, 0.008, 0.004], GLOVE, [0.55, 0.78, 1.22]).box(0.012, 0.036, 0.05, [0.037, 0.004, 0.002], KNUCKLE).limb([0.02, 0.018, 0.016], [0.006, 0.026, -0.014], 0.0118, GLOVE).limb([0.006, 0.026, -0.014], [-0.012, 0.019, -0.034], 0.0102, GLOVE).build());
    [-0.032, -0.0105, 0.0105, 0.031].forEach((z, i) => {
      const a = new THREE.Group(), b = new THREE.Group(), r = i === 3 ? 0.0094 : 0.0105; a.position.set(0.023, -0.002, z); b.position.set(-0.004, -0.021, 0); a.add(b); g.add(a); this.f.push([a, b]);
      a.add(new Kit().limb([0, 0, 0], [-0.004, -0.021, 0], r, GLOVE).build()); b.add(new Kit().limb([0, 0, 0], [-0.031, 0.002, 0], r * 0.96, KNUCKLE).limb([-0.031, 0.002, 0], [-0.034, 0.02, 0], r * 0.88, GLOVE).build());
    });
    if (side < 0) g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.material = (m.material as THREE.Material).clone(); (m.material as THREE.Material).side = THREE.DoubleSide; } });
    this.arm = new Kit().rod([0, 0, 0], [0, 0, 0.07], 0.031, 0.036, cuff).rod([0, 0, 0.06], [0, 0, 0.5], 0.041, 0.074, sleeve, 'matte', 16).build();
  }
  /** `open`: 0 fechada, 1 aberta. `keep`: o indicador continua fechado, segurando o anel. */
  curl(open: number, keep: boolean): void { this.f.forEach(([a, b], i) => { const k = keep && i === 0 ? 0 : clamp(open - i * 0.06, 0, 1); a.rotation.z = k * 1.05; b.rotation.z = k * 1.15; }); }
  /** O antebraço sai sempre do mesmo canto da tela, como se houvesse um cotovelo ali. */
  reach(): void {
    const w = new THREE.Vector3(0.024 * this.side, 0.01, 0.012).applyQuaternion(this.root.quaternion).add(this.root.position); this.arm.position.copy(w);
    this.arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0.3 * this.side, -0.44, 0.1).sub(w).normalize());
  }
}

// ------------------------------------------------------------ animações
/**
 * Pose em relação à de descanso: [tempo, x, y, z (cm), arfagem, guinada, rolagem (graus), giro no dedo (voltas), dedos abertos, lâmina, cabo (meias-voltas)].
 * Os eixos são os da câmera: x direita, y cima, z para trás.
 */
type Key = number[];
interface Clip { len: number; k: Key[]; /** Mão esquerda das adagas; sem isto ela espelha a direita. */ l?: Key[] }
interface Hold { at: V3; rot: V3; /** Pegada invertida: o anel fica no indicador e a lâmina sai pelo mindinho. */ rev?: boolean; two?: boolean; draw: Clip; look: Clip; slash?: Clip[]; stab?: Clip }
type V3 = [number, number, number];

/** Interpola com tangentes suaves, sem passar do ponto nos trechos parados. */
function pose(c: Key[], t: number, out: number[]): number[] {
  let i = 0; while (i < c.length - 2 && t >= c[i + 1][0]) i++;
  const a = c[i], b = c[i + 1], p = c[i - 1] ?? a, n = c[i + 2] ?? b, d = b[0] - a[0], u = clamp((t - a[0]) / d, 0, 1), u2 = u * u, u3 = u2 * u;
  for (let j = 1; j < 11; j++) {
    const v0 = a[j] ?? 0, v1 = b[j] ?? 0, s = (v1 - v0) / d, s0 = i ? (v0 - (p[j] ?? 0)) / (a[0] - p[0]) : 0, s1 = i < c.length - 2 ? ((n[j] ?? 0) - v1) / (n[0] - b[0]) : 0;
    const m = (x: number, y: number) => (x * y <= 0 ? 0 : (2 * x * y) / (x + y)), m0 = m(s0, s), m1 = m(s, s1);
    out[j - 1] = (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * d * m0 + (3 * u2 - 2 * u3) * v1 + (u3 - u2) * d * m1;
  }
  return out;
}
const Z = (t: number): Key => [t, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
// golpe leve: corte da direita para a esquerda e depois de volta; golpe forte: recua e estoca
const SLASH: Clip[] = [
  { len: 0.5, k: [Z(0), [0.06, 5, 4, 3, 14, -30, -25], [0.14, -6, 2, -11, 0, 40, 35], [0.21, -20, -3, -8, -10, 60, 50], [0.3, -20, -8, 0, -14, 46, 34], Z(0.5)] },
  { len: 0.5, k: [Z(0), [0.08, -17, 5, -2, 8, 62, -50], [0.15, -6, 3, -11, 0, 20, -35], [0.22, 9, -5, -7, -14, -34, -20], [0.31, 9, -7, 1, -12, -20, -8], Z(0.5)] },
];
const STAB: Clip = { len: 1, k: [Z(0), [0.13, 3, 1, 9, 10, 0, 18], [0.23, -9, 5, -19, -10, 14, 60], [0.34, -10, 4, -21, -13, 16, 64], [0.6, -3, -2.5, -2, -6, 4, 16], Z(1)] };

const H: Record<string, Hold> = {
  padrao: { at: [11.5, -10.5, -30], rot: [26, 24, 12],
    draw: { len: 0.8, k: [[0, 6, -22, 6, -70, 10, 30], [0.28, 1, -1, 0, 22, 4, -14], [0.5, 0, 0.6, 0, -4, 0, 4], Z(0.8)] },
    look: { len: 4.6, k: [Z(0), [0.7, -9, 7, 3, 22, 42, 38], [1.7, -9, 7.4, 3, 26, 48, 44], [2.3, -8, 7, 2, 18, 36, -92], [3.5, -8, 7.6, 2, 22, 40, -98], [4.1, -2, 1, 0, 6, 6, -10], Z(4.6)] } },
  baioneta: { at: [11.5, -10.5, -30], rot: [26, 24, 12],
    draw: { len: 1, k: [[0, 7, -24, 6, -80, 0, 90], [0.3, 0, 1, 1, 30, 10, 60], [0.55, -1, 0.5, 0, 6, 2, -16], [0.75, 0, 0, 0, -2, 0, 3], Z(1)] },
    look: { len: 5, k: [Z(0), [0.7, -10, 8, 2, 30, 52, 30], [1.6, -10, 8.4, 2, 34, 60, 40], [2.2, -9, 9, 1, 46, 30, -60], [3.4, -9, 9.4, 1, 50, 34, -80], [3.8, -7, 5, 0, 30, 20, -200], [4.4, -1, 0.5, 0, 4, 2, -355], [5, 0, 0, 0, 0, 0, -360]] } },
  combate: { at: [11.5, -10.5, -30], rot: [26, 24, 12],
    draw: { len: 1, k: [[0, 5, -24, 4, -60, 30, -60, 0], [0.25, 0, 3, 0, 24, 6, -20, 0, 0.7], [0.5, 0, 2, 0, 12, 0, 0, 0.7, 1], [0.7, 0, 0, 0, 0, 0, 0, 1, 0.2], [1, 0, 0, 0, 0, 0, 0, 1]] },
    look: { len: 5.2, k: [Z(0), [0.7, -9, 7, 2, 24, 44, 36], [1.8, -9, 7.5, 2, 28, 50, 42], [2.3, -6, 3, 0, 14, 20, 6], [2.5, -6, 6, 0, 24, 20, 0, 0, 1], [2.75, -6, 8, 0, 22, 20, 0, 0.55, 1], [3, -6, 5, 0, 14, 20, 0, 1, 0.3], [3.5, -8, 7, 2, 22, 38, -88, 1], [4.6, -8, 7.4, 2, 24, 40, -94, 1], [5.2, 0, 0, 0, 0, 0, 0, 1]] } },
  nomade: { at: [11.5, -10.5, -30], rot: [26, 24, 12],
    draw: { len: 1, k: [[0, 6, -20, 5, -50, 10, 40, 0, 0.5, 1], [0.24, 0, 1, 1, 18, 8, 26, 0, 0.5, 1], [0.34, -1, 0, 1, 26, 10, 30, 0, 0.3, 0.9], [0.46, 0, -1.5, -1, -16, 0, -8, 0, 0, 0], [0.62, 0, 0.6, 0, 4, 0, 2], Z(1)] },
    look: { len: 5.2, k: [Z(0), [0.7, -9, 7, 2, 24, 46, 36], [1.7, -9, 7.4, 2, 28, 52, 42], [2.15, -7, 5, 1, 20, 34, 10, 0, 0.6, 0.1], [2.5, -7, 5.4, 1, 26, 34, 14, 0, 0.5, 1], [3, -7, 6, 1, 28, 36, 20, 0, 0.5, 1], [3.14, -7, 4, 0, -4, 30, -10, 0, 0, 0], [3.6, -8, 7, 2, 22, 38, -88], [4.6, -8, 7.4, 2, 24, 40, -94], Z(5.2)] } },
  esqueleto: { at: [11.5, -10.5, -30], rot: [26, 24, 12],
    draw: { len: 1.1, k: [[0, 6, -20, 5, -40, 6, 20, -2, 1], [0.3, 0, 1, 1, 6, 2, 6, -1.25, 1], [0.6, 0, 1, 0, 4, 0, 2, -0.35, 1], [0.78, 0, 0, 0, -3, 0, 0, 0, 0.3], Z(1.1)] },
    look: { len: 5.4, k: [Z(0), [0.6, -9, 7, 2, 24, 44, 34], [1.5, -9, 7.4, 2, 28, 50, 40], [1.9, -7, 5, 1, 12, 26, 6, 0, 0.9], [2.4, -7, 5.4, 1, 12, 26, 4, 1.2, 1], [3, -7, 5.6, 1, 12, 26, 4, 2.9, 1], [3.3, -7, 5, 1, 12, 26, 2, 3, 0.1], [3.8, -8, 7, 2, 22, 38, -88, 3], [4.8, -8, 7.4, 2, 24, 40, -94, 3], [5.4, 0, 0, 0, 0, 0, 0, 3]] } },
  butterfly: { at: [11.5, -10.5, -30], rot: [30, 24, 12],
    // cai aberta do cabo solto, bate, volta e trava
    draw: { len: 1.1, k: [[0, 5, -18, 4, -30, 6, 20, 0, 0.6, 1, -1], [0.16, 1, -2, 1, 10, 6, 10, 0, 0.7, 1, -1], [0.34, 0, 1, 0, 20, 4, 6, 0, 0.8, 0, -1.1], [0.5, 0, 1.6, 0, 12, 2, 2, 0, 0.8, -0.35, -0.55], [0.66, 0, 0.6, 0, 2, 0, 0, 0, 0.6, 0.25, -0.2], [0.82, 0, 0, 0, -3, 0, 0], Z(1.1)] },
    look: { len: 5.6, k: [Z(0), [0.5, -7, 6, 1, 14, 28, 10, 0, 0.4], [0.75, -7, 6, 1, 20, 28, 12, 0, 0.8, 1, -0.2], [1, -7, 6.6, 1, 12, 28, 6, 0, 0.8, 1, -1], [1.25, -7, 6, 1, 4, 28, 0, 0, 0.8, 0, -1.1], [1.5, -7, 6, 1, 16, 28, 8, 0, 0.8, 0, 0], [1.75, -7, 6.6, 1, 10, 28, 4, 0.5, 1, 0, 0], [2, -7, 6.4, 1, 10, 28, 4, 1, 1, 0.1, -0.4], [2.2, -7, 6, 1, 18, 28, 10, 1, 0.8, 1, -1], [2.45, -7, 5.4, 1, 0, 28, -4, 1, 0.8, 0, -1.05], [2.7, -7, 6, 1, 14, 28, 4, 1, 0.4, 0, 0], [3.2, -9, 7.4, 2, 26, 50, 40, 1], [4, -9, 7.6, 2, 28, 52, 44, 1], [4.3, -5, 4, 1, 10, 24, 0, 1, 0.8, 0.9, -1], [4.6, -3, 2, 0, 0, 10, -4, 1, 0.8, 0, -0.9], [4.85, -1, 1, 0, 6, 4, 2, 1, 0.3, 0, 0], [5.6, 0, 0, 0, 0, 0, 0, 1]] } },
  karambit: { at: [14.5, -9.5, -31], rot: [-16, -108, 8], rev: true,
    // sai girando no indicador e a mão fecha no cabo
    draw: { len: 1.1, k: [[0, 6, -18, 4, -30, 0, 30, 2.4, 1], [0.25, 0, 0, 0, 4, 0, 6, 1.7, 1], [0.7, 0, 0.6, 0, 0, 0, 0, 0.25, 1], [0.86, 0, 0, 0, -4, 0, -3, 0, 0.2], Z(1.1)] },
    look: { len: 5.6, k: [Z(0), [0.6, -6, 6, 2, 10, -16, -20], [1.4, -6, 6.4, 2, 12, -20, -26], [1.7, -5, 5, 1, 4, -8, -6, 0, 0.8], [2.1, -5, 5.4, 1, 2, -6, -4, -0.8, 1], [3.1, -5, 5.6, 1, 2, -6, -4, -3.6, 1], [3.45, -5, 5, 1, 0, -6, -4, -4, 0.2], [3.9, -5, 7, 2, -26, 14, 44, -4], [4.9, -5, 7.4, 2, -30, 16, 50, -4], [5.6, 0, 0, 0, 0, 0, 0, -4]] },
    slash: [
      { len: 0.5, k: [Z(0), [0.07, 5, 5, 2, 10, -34, -16], [0.15, -7, 2, -10, -6, 26, 14], [0.22, -20, -6, -5, -16, 62, 30], [0.32, -17, -8, 1, -12, 42, 16], Z(0.5)] },
      { len: 0.5, k: [Z(0), [0.08, -15, 4, 0, 6, 48, 30], [0.15, -5, 3, -10, 0, 10, 6], [0.23, 8, -5, -5, -12, -40, -16], [0.33, 7, -7, 1, -10, -24, -8], Z(0.5)] }],
    stab: { len: 1, k: [Z(0), [0.14, 1, 9, 5, 34, 0, -12], [0.25, -9, -1, -15, -34, 16, 14], [0.36, -10, -5, -14, -46, 18, 16], [0.62, -4, -3, -2, -14, 6, 6], Z(1)] } },
  adagas: { at: [12.5, -11, -30], rot: [122, 30, 0], two: true,
    draw: { len: 1, k: [[0, 4, -22, 8, -60, 0, 0], [0.3, -4, 1, 0, 14, 16, 0], [0.5, -5, 1.6, -1, 4, 26, 0], [0.7, -1, 0, 0, -4, 4, 0], Z(1)] },
    look: { len: 5, k: [Z(0), [0.7, -5, 6, 1, 24, 40, 30], [1.8, -5, 6.4, 1, 28, 46, 36], [2.4, -5, 6, 0, 20, 30, -70], [3.5, -5, 6.4, 0, 22, 34, -80], [4, -6, 4, -2, 0, 40, 0], [4.25, -3, 3, -1, 6, 20, 0], Z(5)] },
    slash: [
      { len: 0.45, k: [Z(0), [0.06, 2, 1, 6, 4, -8, 0], [0.14, -10, 6, -17, 0, 16, -30], [0.2, -13, 5, -15, -4, 30, -36], Z(0.45)], l: [Z(0), [0.14, 1, -2, 4, 0, 0, 0], Z(0.45)] },
      { len: 0.45, k: [Z(0), [0.14, 1, -2, 4, 0, 0, 0], Z(0.45)], l: [Z(0), [0.06, 2, 1, 6, 4, -8, 0], [0.14, -10, 6, -17, 0, 16, -30], [0.2, -13, 5, -15, -4, 30, -36], Z(0.45)] }],
    stab: { len: 1, k: [Z(0), [0.14, 3, 5, 8, 14, -10, 0], [0.25, -6, 4, -18, -4, 10, -14], [0.36, -7, 3, -19, -8, 14, -16], [0.62, -1, -2, -2, -6, 0, 0], Z(1)] } },
};
export const KNIFE_CLIPS = H;

/** Faca e mãos em primeira pessoa. */
export class KnifeRig {
  root = new THREE.Group(); id = '';
  private r: Fist; private l: Fist; private a: KnifeModel | null = null; private b: KnifeModel | null = null; private grip = new THREE.Group(); private grip2 = new THREE.Group();
  private clip: Clip | null = null; private t = 0; private time = 0; private turn = 0; private v = new Array<number>(10).fill(0); private ok = true;
  constructor(sleeve: number, cuff: number) { this.r = new Fist(sleeve, cuff); this.l = new Fist(sleeve, cuff, -1); this.r.root.add(this.grip); this.l.root.add(this.grip2); this.root.add(this.r.root, this.r.arm, this.l.root, this.l.arm); }

  equip(id: string): void {
    this.id = id; this.a = knifeModel(id); this.ok = this.a.ok; const h = H[id]; this.grip.clear(); this.grip2.clear(); this.grip.add(this.a.root); this.grip.rotation.set(h.two ? -Math.PI / 2 : 0, h.rev ? Math.PI : 0, 0);
    // na pegada invertida o anel vai para o indicador
    this.grip.position.set(0, h.two ? 0.012 : 0, h.rev ? 0.026 : 0); this.b = h.two ? knifeModel(id) : null; if (this.b) { this.grip2.add(this.b.root); this.grip2.rotation.copy(this.grip.rotation); this.grip2.position.copy(this.grip.position); }
    this.l.root.visible = this.l.arm.visible = !!h.two; this.play(h.draw);
  }
  private play(c: Clip): void { this.clip = c; this.t = 0; }
  attack(heavy: boolean): void { const h = H[this.id], s = h.slash ?? SLASH; this.play(heavy ? h.stab ?? STAB : s[this.turn++ % s.length]); }
  inspect(): void { const h = H[this.id]; if (!this.clip || (this.clip === h.look && this.t > 0.6)) this.play(h.look); }

  private hand(f: Fist, k: KnifeModel, c: Key[], side: number): void {
    const h = H[this.id], v = this.clip ? pose(c, this.t, this.v) : this.v.fill(0), D = Math.PI / 180, br = Math.sin(this.time * 1.5) * 0.12;
    f.root.position.set((h.at[0] + v[0]) * 0.01 * side, (h.at[1] + v[1] + br) * 0.01, (h.at[2] + v[2]) * 0.01);
    f.root.quaternion.setFromEuler(new THREE.Euler(v[3] * D, v[4] * D * side, v[5] * D * side, 'YXZ')).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(h.rot[0] * D, h.rot[1] * D * side, h.rot[2] * D * side, 'YXZ')));
    f.curl(v[7], this.id === 'karambit' || this.id === 'esqueleto'); f.reach(); k.spin.rotation.x = -v[6] * Math.PI * 2; if (k.blade) k.blade.rotation.x = v[8] * Math.PI; if (k.arm) k.arm.rotation.x = v[9] * Math.PI;
  }
  update(dt: number): void {
    // o arquivo de modelos pode chegar depois da faca já estar na mão
    if (!this.ok && parts.size) this.equip(this.id);
    this.time += dt; this.t += dt; if (this.clip && this.t >= this.clip.len) this.clip = null;
    this.hand(this.r, this.a!, this.clip?.k ?? [], 1); if (this.b) this.hand(this.l, this.b, this.clip?.l ?? this.clip?.k ?? [], -1);
  }
}
