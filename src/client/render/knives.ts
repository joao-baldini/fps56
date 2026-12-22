import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Kit } from './kit.ts';
import { weaponModel } from './weapons.ts';
import { makeGlove, type Bones } from './glove.ts';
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
/** M9 Baioneta: lâmina escura com fio polido, serra nas costas, furo do cortador, guarda com anel e cabo estriado. Medidas em mm. */
let m9Model: THREE.Group | null = null;
function m9(): THREE.Group {
  if (m9Model) return m9Model.clone();
  const k = new Kit(0.001); k.edge = 1.5; const saw: [number, number][] = []; for (let i = 0; i < 11; i++) { const f = 164 - i * 7; saw.push([f, 13.4], [f - 1.4, 9.6], [f - 4.6, 9.6], [f - 5.4, 13.4]); }
  const oval = (f: number, y: number, a: number, b: number): [number, number][] => Array.from({ length: 14 }, (_, i): [number, number] => [f + Math.cos((i / 14) * 6.283) * a, y + Math.sin((i / 14) * 6.283) * b]);
  k.side([[60, 13], [84, 9], [170, 9], [174, 13], [196, 13], [222, 6.5], [240, -3.6], [231, -8.4], [216, -13], [200, -15.4], [80, -15.6], [76, -12], [60, -12]], 2.6, 0xc3c8cc, 'steel', 1.1, 0, [oval(202, 3, 7.5, 2.6)]);
  k.side([[58, 13.6], [80, 13.6], [84, 13.6], ...saw.reverse(), [194, 13.6], [220, 6.2], [230, 0.4], [214, -4.6], [96, -5.4], [84, -12.6], [58, -12.6]], 5.2, 0x3b3f44, 'steel', 0.7, 0, [oval(202, 3, 6.5, 1.9)]);
  k.side([[90, 6.6], [186, 6.6], [192, 4.4], [186, 1.4], [90, 1.4], [86, 4]], 5.7, 0x24272b, 'steel', 0.3);
  k.lathe([[71, 0], [71, 4.4], [70.4, 4.6]], 0, 0x8d7b45, 'metal', 0.66, 1, 20);
  // guarda e anel do cano
  k.side([[56, 15], [56, -21], [57.5, -23], [60, -23], [61.5, -21], [61.5, 15]], 15, 0x26292c, 'steel', 1);
  k.add(new THREE.TorusGeometry(10.2, 2.1, 10, 26).scale(1, 1, 1.35).rotateX(-0.22).translate(0, 24.5, -58.8), 0x26292c, 'steel');
  // cabo: anéis fundos e plano central liso
  const h: [number, number][] = [[56, 0], [56, 13.4]]; for (let f = 52; f > -52; f -= 9.4) { const r = 13.2 + 0.9 * Math.sin((f + 52) / 33); h.push([f, r], [f - 6.6, r], [f - 7.4, r - 1.3], [f - 8.6, r - 1.3]); } h.push([-54, 13], [-54, 0]);
  k.lathe(h, 0, 0x2f322d, 'poly', 0.8, 1.02, 26).side([[46, 5.2], [46, -5.2], [-46, -5.2], [-46, 5.2]], 22.4, 0x292c28, 'poly', 1.2);
  k.side([[-53, 14.4], [-53, -14.4], [-61, -14.4], [-66, -11], [-66, 11], [-62, 15.6]], 21, 0x2a2d30, 'steel', 1.6).side([[-56, 17.6], [-56, 13], [-64, 13], [-64, 16.4]], 9, 0x5b6066, 'steel', 0.8).rod([-11.6, 0, 59], [11.6, 0, 59], 3.2, 3.2, 0x6a6f75, 'steel', 12);
  return (m9Model = k.build()).clone();
}
export function knifeModel(id: string): KnifeModel {
  const root = new THREE.Group(), [spin, body] = hinge(root, SPIN[id] ?? [0, 0]), get = (n: string) => parts.get(`${id}_${n}`)?.clone(), main = get('corpo');
  if (id === 'combate') { const k = m9(); k.position.z = 0.009; body.add(k); return { root, spin, blade: null, arm: null, ok: true }; }
  if (!main) { const k = weaponModel('knife').root; k.scale.setScalar(0.82); k.position.set(0, -0.0082, 0.026); body.add(k); return { root, spin, blade: null, arm: null, ok: id === 'padrao' }; }
  if (id === 'karambit') root.scale.setScalar(1.15);
  body.add(main); let blade: THREE.Group | null = null, arm: THREE.Group | null = null; const h = HINGE[id];
  if (h) { const [g, i] = hinge(body, h[0]); blade = g; i.add(get('lamina')!); if (h[1]) { const [g2, i2] = hinge(i, h[1]); arm = g2; i2.add(get('cabo')!); } }
  return { root, spin, blade, arm, ok: true };
}

// ------------------------------------------------------------------ mãos
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UPY = V(0, 1, 0);
/** Mão enluvada em volta de um cabo no eixo Z, com a manga: costas em +X, dedos para -Y, pulso em +Y e polegar/indicador em -Z. */
export class Fist {
  root = new THREE.Group(); arm: THREE.Group; private b: Bones; private side: number; private qi = new THREE.Quaternion(); private w = V(0, 0, 0); private e = V(0, 0, 0); private o = V(0, 0, 0);
  constructor(sleeve: number, cuff: number, side = 1, fine = true) { this.side = side; const g = makeGlove(side, fine); this.b = g.bones; this.root.add(g.root); this.arm = sleeveModel(sleeve, cuff); }
  /** `open`: 0 fechada, 1 aberta. `keep`: o indicador fica preso no anel. */
  curl(open: number, keep: boolean, thumb: number, side: number): void { this.b.set([0, 1, 2, 3].map((i) => (keep && i === 0 ? Math.min(open, 0.22) : clamp(open - i * 0.05, 0, 1))), clamp(Math.max(open * side, thumb), 0, 1), open); }
  /** Abertura dedo a dedo. */
  fingers(f: number[], thumb: number): void { this.b.set(f, thumb); }
  /** O antebraço vem do cotovelo, fora da tela; o pulso dobra para o lado do mindinho até alinhar com ele. */
  reach(x: number, y: number, z = 0.1): void {
    const q = this.root.quaternion, o = this.o.set(x * this.side, y, z), l = this.e.copy(o).sub(this.root.position).applyQuaternion(this.qi.copy(q).invert()), h = this.b.heel; l.x *= this.side; l.sub(h.position).normalize();
    // o punho acompanha o antebraço até onde um pulso de verdade dobra
    this.qi.setFromUnitVectors(UPY, l); const a = 2 * Math.acos(Math.min(1, Math.abs(this.qi.w))); h.quaternion.identity().slerp(this.qi, a > 1.2 ? 1.2 / a : 1);
    this.w.set(0, 0.043, 0).applyQuaternion(h.quaternion).add(h.position); this.w.x *= this.side; this.w.applyQuaternion(q).add(this.root.position); this.arm.position.copy(this.w);
    this.arm.quaternion.setFromUnitVectors(this.e.set(0, 0, 1), o.sub(this.w).normalize());
  }
}
/** Mão parada segurando uma arma: `rot` em ordem YXZ, `f` é a abertura de cada dedo. */
export function gunHand(sleeve: number, cuff: number, side: number, pos: [number, number, number], rot: [number, number, number], f: number[], thumb: number, elbow: [number, number, number]): THREE.Group {
  const h = new Fist(sleeve, cuff, side), g = new THREE.Group(); h.root.position.set(...pos); h.root.rotation.set(rot[0], rot[1], rot[2], 'YXZ'); h.fingers(f, thumb); h.reach(elbow[0] * side, elbow[1], elbow[2]); g.add(h.root, h.arm); return g;
}
/** Manga com barra dobrada e algumas rugas; começa no pulso e segue para +Z. */
function sleeveModel(sleeve: number, cuff: number): THREE.Group {
  const c = new THREE.Color(sleeve), dark = c.clone().multiplyScalar(0.72).getHex(), pts: [number, number][] = [[0.012, 0.027], [-0.002, 0.0312], [-0.012, 0.0318], [-0.014, 0.0335], [-0.02, 0.0345], [-0.04, 0.0362], [-0.0425, 0.0352]], arm: [number, number][] = [[-0.041, 0.0338]];
  for (let i = 1; i <= 26; i++) { const t = i / 26, f = 0.041 + t * 0.42; arm.push([-f, 0.036 + t * 0.034 + Math.sin(f * 210 + Math.sin(f * 60) * 2) * 0.0011 * (1 - t * 0.6)]); }
  return new Kit().lathe(pts.reverse(), 0, sleeve, 'matte', 1, 1, 28).lathe(arm.reverse(), 0, sleeve, 'matte', 1, 1, 28).lathe([[-0.0432, 0.0348], [-0.0412, 0.0362]], 0, dark, 'matte', 1, 1, 28).lathe([[-0.0265, 0.0357], [-0.0245, 0.0357], [-0.0225, 0.0353]], 0, cuff, 'matte', 1, 1, 28).build();
}

// ------------------------------------------------------------ animações
/**
 * Poses medidas quadro a quadro em vídeo do CS:GO, na própria tela de 640x360:
 * [tempo, x, y (pixels da mão), distância (cm), ângulo da lâmina na tela (graus, 90 = para cima), inclinação para longe, rolagem, giro no dedo (voltas), mão aberta, lâmina, cabo (meias-voltas), cotovelo x, y (cm), polegar, faca tombada em volta do próprio cabo (meias-voltas)].
 * Rolagem: 0 mostra a lâmina de perfil, 90 a palma, -90 as costas da mão. O que falta na linha vale o descanso.
 */
type Key = number[];
interface Clip { /** Até quando a faca fica com a pegada invertida (lâmina pelo mindinho). */ rev?: number; len: number; k: Key[]; l?: Key[]; /** Até aqui a faca está na mão esquerda. */ swap?: number }
interface Hold { at: Key; left: Key; /** Lâmina saindo pelo mindinho. */ rev?: boolean; two?: boolean; draw: Clip[]; look: Clip[]; slash: Clip[]; stab: Clip }
const N = 15, REST = [0, 0, 0, 37, 0, 0, 0, 0, 0, 0, 0, 30, -44, 0, 0];

/** Interpola com tangentes suaves, sem passar do ponto nos trechos parados. */
function pose(c: Key[], t: number, out: number[]): void {
  let i = 0; while (i < c.length - 2 && t >= c[i + 1][0]) i++;
  const a = c[i], b = c[i + 1], p = c[i - 1] ?? a, n = c[i + 2] ?? b, d = b[0] - a[0], u = clamp((t - a[0]) / d, 0, 1), u2 = u * u, u3 = u2 * u, m = (x: number, y: number) => (x * y <= 0 ? 0 : (2 * x * y) / (x + y));
  for (let j = 1; j < N; j++) {
    const g = (k: Key) => k[j] ?? REST[j], v0 = g(a), v1 = g(b), s = (v1 - v0) / d, s0 = i ? (v0 - g(p)) / (a[0] - p[0]) : 0, s1 = i < c.length - 2 ? (g(n) - v1) / (n[0] - b[0]) : 0, m0 = m(s0, s), m1 = m(s, s1);
    out[j] = (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * d * m0 + (3 * u2 - 2 * u3) * v1 + (u3 - u2) * d * m1;
  }
}
/** A mesma pose em outro instante. */
const at = (t: number, k: Key): Key => [t, ...k.slice(1)];
const shift = (t: number, k: Key[]): Key[] => k.map((x) => [x[0] + t, ...x.slice(1)]);
/** Completa a linha e fixa um valor. */
const put = (k: Key, j: number, v: number): Key => { const r = [...k, ...REST.slice(k.length)]; r[j] = v; return r; };
const low = (t: number, k: Key): Key => { const r = at(t, k); r[2] += 170; return r; };

// descanso: palma para baixo, lâmina para a esquerda; a outra mão aberta embaixo
const I: Key = [0, 466, 291, 37, 154, 8, -42], L: Key = [0, 242, 304, 39, -8, 0, -66, 0, 0.36, 0, 0, 46, -34];
const KI: Key = [0, 396, 296, 37, 176, 10, -46, 0, 0.04], KL: Key = [0, 222, 288, 38, 8, 0, -62, 0, 0.5, 0, 0, 50, -32];
/** A mão esquerda desce, some e volta. */
const dip = (l: Key, a: number, b: number, len: number): Key[] => [at(0, l), low(a, l), low(b, l), at(b + 0.26, l), at(len + 0.01, l)];
const rise = (l: Key, a: number, len: number): Key[] => [low(0, l), low(a, l), at(a + 0.26, l), at(len + 0.01, l)];

/** Inspeção das facas fixas: sobe, mostra um lado, vira, mostra o outro, volta. */
const look = (a1: number, a2: number, y = 0): Clip => ({ len: 5.8, l: dip(L, 0.32, 5.3, 5.8), k: [I, [0.2, 467, 306, 36, 137, 4, -22], [0.4, 474, 300, 35, 108, 0, 2], [0.6, 468, 284, 34, a1 + 2, 0, 58], [0.85, 458, 283, 34, a1, 2, 92], [1.2, 459, 274 + y, 34, a1, 2, 97], [1.85, 458, 272 + y, 34, a1, 2, 96], [2.02, 455, 266 + y, 34, a1 + 2, 0, 72], [2.2, 452, 256 + y, 34, (a1 + a2) / 2, 0, 0], [2.4, 446, 246 + y, 34, a2, 2, -56], [2.65, 443, 242 + y, 34, a2 + 1, 4, -72], [3.42, 443, 240 + y, 34, a2 + 1, 4, -72], [3.6, 445, 244 + y, 34, a2 - 5, 2, -48], [3.8, 449, 252 + y, 34, (a1 + a2) / 2 - 3, 0, 0], [4, 454, 262 + y, 34, a1 - 1, 0, 58], [4.24, 457, 270 + y, 34, a1, 2, 92], [5, 458, 276 + y, 34, a1, 2, 94], [5.2, 462, 282, 34, a1 + 1, 0, 74], [5.38, 468, 290, 35, a1 + 5, 0, 8], [5.56, 466, 299, 36, 157, 5, -36], at(5.8, I)] });
const LOOK = look(94, 113);

// golpe leve: passa cortando para a esquerda; o seguinte volta para a direita. A mão sai da tela e sobe de novo
const SLASH: Clip[] = [
  { len: 1, l: dip(L, 0.08, 0.6, 1), k: [I, [0.03, 400, 268, 36, 112, 10, 10], [0.066, 301, 255, 35, 72, 12, 58], [0.133, 107, 322, 34, 52, 8, 80], [0.2, -90, 480, 34, 30, 0, 85], [0.28, 40, 640, 36, 100, 0, 20], [0.42, 270, 580, 37, 178, 0, -40], [0.6, 340, 408, 38, 180, 2, -42], [0.667, 366, 352, 38, 178, 4, -42], [0.733, 400, 318, 38, 174, 6, -42], [0.8, 424, 302, 37, 167, 7, -42], [0.87, 448, 296, 37, 160, 8, -42], at(1, I)] },
  { len: 0.95, l: dip(L, 0.07, 0.56, 0.95), k: [I, [0.03, 430, 262, 36, 158, 12, -40], [0.066, 413, 236, 36, 157, 16, -44], [0.133, 600, 300, 34, 152, 12, -40], [0.2, 790, 400, 34, 150, 10, -40], [0.38, 640, 560, 37, 182, 0, -42], [0.533, 498, 352, 38, 178, 4, -42], [0.6, 512, 326, 38, 173, 5, -42], [0.667, 520, 313, 38, 166, 6, -42], [0.75, 492, 303, 37, 160, 7, -42], at(0.95, I)] },
];
// golpe forte: joga o punho na frente, estoca no fundo da tela e segura um instante
const STAB: Clip = { len: 1.05, rev: 0.5, l: dip(L, 0.05, 0.66, 1.05), k: [I, [0.03, 410, 250, 38, 158, -6, -46], [0.066, 322, 218, 42, 166, -30, -52], [0.133, 228, 230, 43, 220, -34, -52], [0.27, 216, 234, 43, 224, -34, -52], [0.333, 212, 254, 41, 234, -28, -52], [0.4, 140, 340, 38, 242, -14, -50], [0.46, 60, 520, 36, 240, 0, -46], [0.53, 200, 640, 37, 200, 0, -42], [0.62, 350, 520, 38, 180, 2, -42], [0.733, 402, 346, 38, 178, 4, -42], [0.8, 444, 310, 38, 168, 6, -42], [0.9, 462, 294, 37, 157, 8, -42], at(1.05, I)] };

const NOMADE_L: Key[] = [[0, 300, 420, 38, 0, 0, -50], [0.1, 255, 285, 36, 22, 0, -50], [0.17, 199, 230, 36, 66, 0, -40], [0.24, 182, 208, 36, 84, 0, -36], [0.3, 226, 212, 37, 48, 0, -44], [0.37, 246, 228, 38, 18, 0, -50], [0.44, 280, 214, 38, 4, 0, -54]];
const B_HOLD: Key = [0, 392, 236, 34, 64, 4, 92, 0, 0.62, 0, 0.23];
/** Saída da inspeção da butterfly: o cabo dá a volta por cima e fecha. */
const B_OUT: Key[] = [B_HOLD, [0.08, 372, 270, 34, 92, 2, 70, 0, 0.4, 0, 0.15], [0.14, 368, 288, 34, 108, 0, 40, 0, 0.2, 0, 0.12], [0.2, 384, 254, 34, 88, 0, 70, 0, 0.4, 0, 0.35], [0.27, 440, 222, 34, 62, 0, 92, 0, 0.7, 0.04, 0.72], [0.34, 452, 240, 34, 62, 0, 94, 0, 0.7, 0.2, 0.76], [0.4, 452, 262, 34, 66, 0, 92, 0, 0.6, 0.55, 0.85], [0.47, 420, 294, 34, 100, 0, 40, 0, 0.4, 0.72, 0.9], [0.54, 398, 308, 35, 150, 0, -20, 0, 0.3, 0.6, 1.3], [0.6, 412, 318, 36, 172, 2, -40, 0, 0.2, 0.12, 2], [0.68, 410, 325, 37, 176, 3, -42, 0, 0, 0, 2], [0.82, 420, 322, 37, 172, 4, -42, 0, 0, 0, 2], [1, 446, 304, 37, 162, 6, -42, 0, 0, 0, 2], [1.25, 466, 291, 37, 154, 8, -42, 0, 0, 0, 2]];
const K_HOLD: Key = [0, 448, 186, 35, 74, 0, 92, 1, 0.16, 0, 0, 30, -44, 0.9];
/** Giro da karambit no indicador, do saque e do fim da inspeção; `n` são as voltas já dadas. */
const K_SPIN = (n: number): Key[] => [[0.1, 494, 210, 36, 98, 0, -14, n, 0.2], [0.16, 479, 198, 36, 112, 0, -12, n + 0.24, 0.3], [0.23, 482, 214, 36, 138, 4, -14, n + 0.5, 0.3], [0.3, 482, 216, 36, 132, 0, -20, n + 0.8, 0.3], [0.36, 518, 224, 36, 116, 0, -26, n + 1, 0.2], [0.43, 510, 208, 36, 136, 0, -34, n + 1, 0.1], [0.5, 500, 218, 36, 154, 2, -40, n + 1, 0.04], [0.56, 486, 246, 36, 165, 3, -44, n + 1, 0.04], [0.63, 462, 276, 37, 171, 4, -46, n + 1, 0.04], [0.7, 440, 291, 37, 172, 4, -46, n + 1, 0.04], [0.85, 396, 296, 37, 171, 4, -46, n + 1, 0.04]];
const AR: Key = [0, 472, 318, 37, 121, 6, 78], AL: Key = [0, 142, 300, 36, 42, 6, -58];

const H: Record<string, Hold> = {
  padrao: { at: I, left: L, slash: SLASH, stab: STAB, look: [LOOK],
    draw: [{ len: 0.9, l: rise(L, 0.04, 0.9), k: [[0, 400, 390, 38, 216, 0, -40], [0.03, 412, 304, 38, 208, 0, -40], [0.09, 446, 280, 37, 178, 4, -42], [0.15, 478, 272, 37, 162, 6, -42], [0.22, 486, 279, 36, 147, 8, -40], [0.32, 500, 286, 36, 137, 8, -36], [0.42, 502, 287, 36, 137, 8, -36], [0.55, 490, 290, 36, 146, 8, -40], [0.68, 474, 291, 37, 152, 8, -42], at(0.9, I)] }] },
  baioneta: { at: I, left: L, slash: SLASH, stab: STAB, look: [look(91, 110)],
    // solta a faca, ela dá a volta por cima da mão aberta e cai no punho
    draw: [{ len: 1, l: rise(L, 0.12, 1), k: [[0, 440, 400, 37, 120, 0, -40, 0.1, 0.1], [0.05, 444, 298, 36, 128, 0, -50, 0.13, 0.15], [0.11, 454, 240, 36, 146, 0, -64, 0.48, 0.5], [0.18, 450, 224, 36, 152, 0, -78, 0.68, 0.8], [0.25, 470, 158, 36, 160, 0, -84, 0.8, 1], [0.31, 476, 156, 36, 164, 0, -86, 0.9, 1], [0.38, 472, 158, 36, 164, 0, -84, 0.98, 1], [0.45, 466, 172, 36, 148, 0, -76, 1, 0.9], [0.51, 456, 186, 36, 134, 0, -66, 1, 0.65], [0.58, 451, 230, 36, 130, 2, -52, 1, 0.25], [0.65, 454, 284, 36, 148, 4, -44, 1], [0.71, 446, 304, 37, 160, 6, -42, 1], [0.8, 448, 306, 37, 163, 7, -42, 1], [1, 466, 291, 37, 154, 8, -42, 1]] }] },
  combate: { at: [0, 466, 291, 37, 155, -4, -42], left: L, slash: SLASH, stab: STAB, look: [look(80, 111, -4)],
    // entra de ponta-cabeça, gira na palma e assenta
    draw: [{ len: 0.85, l: rise(L, 0.36, 0.85), k: [[0, 404, 420, 36, 85, 0, 95, 0.5, 0.2], [0.05, 407, 340, 36, 85, 0, 95, 0.5, 0.2], [0.11, 407, 306, 36, 86, 0, 95, 0.5, 0.25], [0.18, 392, 284, 36, 86, 0, 95, 0.45, 0.4], [0.25, 416, 250, 35, 86, 0, 95, 0.28, 0.7], [0.31, 419, 230, 35, 84, 0, 95, 0.02, 0.8], [0.38, 430, 220, 35, 74, 0, 92, -0.01, 0.6], [0.45, 432, 240, 35, 68, 0, 70, 0, 0.2], [0.51, 434, 262, 36, 118, 2, 4], [0.58, 454, 290, 36, 154, 6, -36], [0.65, 460, 291, 37, 158, 8, -42], at(0.85, I)] }] },
  nomade: { at: I, left: L, slash: SLASH, stab: STAB,
    // a esquerda traz a faca pela lâmina e a direita puxa, abrindo
    draw: [
      { len: 0.95, swap: 0.44, l: [...NOMADE_L, [0.5, 284, 206, 38, 0, 0, -56, 0, 0.3], [0.57, 268, 196, 38, -4, 0, -60, 0, 0.55], [0.64, 258, 214, 38, -8, 0, -58, 0, 0.5], [0.72, 236, 246, 38, -10, 0, -54, 0, 0.45], [0.8, 240, 284, 39, -12, 0, -52, 0, 0.42], at(0.95, L)], k: [[0, 520, 480, 37, 176, 0, -40, 0, 0.8, 0.07], [0.24, 480, 400, 37, 176, 0, -40, 0, 0.8, 0.07], [0.3, 468, 300, 37, 176, 0, -42, 0, 0.7, 0.07], [0.37, 466, 236, 37, 178, 0, -42, 0, 0.5, 0.07], [0.44, 456, 226, 37, 180, 0, -42, 0, 0.1, 0.09], [0.5, 486, 228, 37, 179, 0, -42, 0, 0, 0.06], [0.57, 488, 236, 37, 177, 2, -42], [0.64, 488, 252, 37, 168, 4, -42], [0.72, 484, 274, 37, 156, 7, -42], at(0.95, I)] },
      // rara: corta a mão e sacode de dor
      { len: 2, swap: 0.44, l: [...NOMADE_L, [0.5, 276, 212, 38, 2, 0, -54, 0, 0.2], [0.58, 190, 166, 37, 40, 0, 84, 0, 1], [0.65, 180, 170, 37, 60, 0, 40, 0, 0.9], [0.72, 216, 182, 37, 20, 0, -40, 0, 0.7], [0.79, 200, 180, 37, 48, 0, 82, 0, 1], [0.86, 214, 190, 37, 20, 0, -30, 0, 0.7], [0.93, 208, 200, 37, 46, 0, 70, 0, 1], [1, 226, 210, 37, 24, 0, -20, 0, 0.8], [1.08, 214, 222, 37, 44, 0, 74, 0, 1], [1.18, 220, 240, 38, 20, 0, -20, 0, 0.6], [1.3, 214, 274, 38, 0, 0, -46, 0, 0.15], [1.5, 218, 282, 38, -4, 0, -46, 0, 0.2], [1.75, 244, 292, 39, -8, 0, -50, 0, 0.4], at(2.01, L)], k: [[0, 520, 480, 37, 176, 0, -40, 0, 0.8, 0.07], [0.28, 490, 400, 37, 176, 0, -40, 0, 0.8, 0.07], [0.34, 474, 280, 37, 176, 0, -42, 0, 0.6, 0.07], [0.44, 456, 228, 37, 180, 0, -42, 0, 0.1, 0.09], [0.52, 488, 238, 37, 176, 0, -42, 0, 0, 0.04], [0.6, 502, 252, 37, 156, 4, -40], [0.67, 522, 264, 37, 136, 4, -34], [0.75, 542, 272, 37, 120, 4, -28], [0.95, 540, 268, 37, 116, 4, -26], [1.3, 522, 272, 37, 121, 4, -28], [1.6, 500, 282, 37, 131, 5, -34], [1.82, 478, 288, 37, 146, 7, -40], at(2, I)] },
    ],
    look: [look(93, 111, 6),
      // rara: vira de lado, joga para cima e pega
      { len: 4.95, l: dip(L, 0.32, 4.5, 4.95), k: [I, [0.35, 474, 296, 35, 104, 0, 2], [0.55, 462, 280, 34, 88, 0, 44], [0.8, 456, 268, 34, 87, 0, 84], [1.45, 456, 264, 34, 87, 0, 86], [1.6, 450, 264, 33, 76, 0, 112, 0, 0.34], [2.3, 450, 262, 33, 76, 0, 112, 0, 0.34], [2.5, 454, 268, 34, 88, 0, 70, 0, 0.1], [2.75, 458, 268, 34, 97, 0, 84], [3.95, 458, 266, 34, 91, 0, 88], [4.05, 448, 240, 34, 80, 0, 94, 0, 0.4], [4.12, 442, 186, 34, 82, 0, 74, -0.02, 0.9], [4.18, 450, 178, 34, 76, 0, 40, -0.02, 0.9], [4.25, 460, 180, 34, 68, 0, 60, 0, 0.6], [4.32, 474, 196, 34, 64, 0, 88, 0, 0.1], [4.4, 474, 214, 34, 62, 0, 80], [4.47, 470, 220, 34, 78, 0, 40], [4.54, 464, 232, 35, 98, 0, 4], [4.62, 456, 240, 35, 120, 2, -18], [4.7, 458, 262, 36, 142, 6, -36], [4.95, 466, 291, 37, 154, 8, -42]] }] },
  esqueleto: { at: I, left: L, slash: SLASH, stab: STAB,
    draw: [
      { len: 0.95, l: rise(L, 0.62, 0.95), k: [[0, 404, 400, 38, 182, 2, -42], [0.04, 407, 350, 38, 182, 2, -42], [0.1, 410, 324, 38, 180, 2, -42], [0.17, 436, 286, 37, 178, 4, -42], [0.24, 446, 252, 36, 163, 4, -42], [0.3, 466, 234, 36, 155, 4, -44], [0.37, 477, 224, 35, 146, 4, -46], [0.44, 478, 240, 35, 132, 4, -48], [0.5, 477, 270, 36, 150, 4, -46], [0.57, 466, 284, 37, 174, 4, -42], [0.64, 460, 288, 37, 168, 6, -42], [0.74, 462, 290, 37, 160, 7, -42], at(0.95, I)] },
      // rara: solta a mão e a faca roda no indicador
      { len: 1.15, l: rise(L, 0.6, 1.15), k: [[0, 400, 420, 36, 130, 0, -70, 0.42, 0.9], [0.08, 410, 306, 36, 130, 0, -72, 0.36, 1], [0.15, 432, 292, 36, 138, 0, -74, 0.18, 1], [0.21, 460, 268, 36, 144, 0, -78, -0.02, 1], [0.28, 456, 250, 36, 148, 0, -80, -0.24, 1], [0.35, 482, 238, 36, 120, 0, -30, -0.2, 1], [0.42, 474, 218, 35, 84, 0, 60, -0.07, 1], [0.48, 465, 224, 35, 96, 0, 70, -0.27, 1], [0.55, 446, 240, 36, 130, 0, 0, -0.12, 0.7], [0.62, 434, 290, 37, 164, 2, -40, 0, 0.25], [0.68, 430, 312, 37, 170, 4, -42], [0.8, 446, 302, 37, 164, 6, -42], at(1.15, I)] },
    ],
    look: [
      { len: 6, l: dip(L, 0.14, 5.5, 6), k: [I, [0.15, 436, 280, 36, 148, 6, -32], [0.22, 444, 266, 35, 137, 4, -14], [0.28, 452, 254, 34, 122, 2, 0], [0.35, 454, 250, 34, 108, 0, 8], [0.42, 454, 242, 34, 95, 0, 24, 0, 0.1], [0.48, 454, 246, 34, 86, 0, 54, 0, 0.3], [0.55, 454, 250, 34, 81, 0, 84, 0, 0.45], [0.68, 456, 256, 34, 80, 2, 97, 0, 0.48], [1.9, 460, 256, 34, 80, 2, 97, 0, 0.48],
        [2, 456, 262, 34, 82, 26, 84, 0, 0.7], [2.1, 442, 268, 34, 84, 58, 70, -0.02, 0.8], [2.2, 432, 266, 34, 86, 66, 100, -0.06, 0.9], [2.3, 428, 250, 34, 84, 34, 108, -0.12, 1], [2.42, 432, 240, 34, 82, 6, 104, -0.16, 1], [4.5, 434, 240, 34, 82, 6, 104, -0.16, 1], [4.58, 438, 244, 34, 82, 24, 92, -0.12, 0.9], [4.66, 446, 252, 34, 76, 42, 70, -0.05, 0.7], [4.76, 452, 256, 34, 74, 8, 92, 0, 0.45], [5.4, 454, 258, 34, 79, 2, 95, 0, 0.45], [5.52, 452, 262, 34, 94, 0, 34, 0, 0.2], [5.65, 448, 276, 35, 108, 0, 0], [5.82, 456, 288, 36, 150, 6, -36], at(6, I)] },
      // rara: aponta o indicador e gira mais de três voltas
      { len: 2.3, l: dip(L, 0.1, 1.76, 2.3), k: [I, [0.15, 444, 292, 36, 154, 6, -36], [0.22, 444, 242, 35, 144, 4, -26], [0.28, 464, 208, 35, 130, 2, -16], [0.35, 476, 186, 35, 114, 0, -8], [0.41, 474, 206, 35, 106, 0, 0, 0, 0.1], [0.48, 440, 232, 35, 102, 0, 10, 0, 0.4], [0.55, 406, 272, 35, 92, 0, 22, 0.12, 0.6], [0.61, 386, 268, 35, 86, 0, 20, 0.6, 0.7], [0.68, 384, 250, 35, 84, 0, 20, 0.95, 0.7], [1.45, 392, 236, 35, 84, 0, 24, 3.85, 0.7], [1.54, 424, 246, 35, 88, 0, 74, 4, 0.4], [1.61, 434, 246, 34, 76, 0, 92, 4, 0.1], [1.68, 440, 244, 34, 66, 0, 96, 4], [1.75, 450, 246, 34, 102, 0, 14, 4], [1.82, 444, 252, 35, 142, 2, -22, 4], [1.9, 438, 274, 36, 163, 5, -38, 4, 0.06], [2, 446, 288, 37, 162, 7, -42, 4], [2.3, 466, 291, 37, 154, 8, -42, 4]] }] },
  butterfly: { at: I, left: L, slash: SLASH, stab: STAB,
    draw: [
      { len: 0.95, l: rise(L, 0.2, 0.95), k: [[0, 456, 400, 36, 90, 0, 92, 0, 0.15, 1, -1], [0.03, 452, 320, 36, 90, 0, 92, 0, 0.15, 1, -1], [0.1, 420, 244, 35, 84, 0, 92, 0, 0.2, 1, -1], [0.16, 386, 252, 35, 82, 0, 90, 0, 0.35, 1, -1.45], [0.23, 364, 244, 35, 92, 0, 40, 0, 0.4, 0.75, -1.7], [0.3, 364, 254, 35, 112, 0, 6, 0, 0.3, 0.3, -1.9], [0.36, 374, 272, 35, 124, 0, -6, 0, 0.12, 0, -2], [0.43, 392, 262, 35, 115, 0, -2, 0, 0, 0, -2], [0.53, 394, 256, 35, 112, 0, -4, 0, 0, 0, -2], [0.62, 428, 264, 36, 132, 4, -20, 0, 0, 0, -2], [0.7, 438, 284, 36, 144, 6, -36, 0, 0, 0, -2], [0.95, 466, 291, 37, 154, 8, -42, 0, 0, 0, -2]] },
      { len: 1, l: rise(L, 0.28, 1), k: [[0, 400, 400, 36, 80, 0, 60, 0, 0.3, 1, -1], [0.08, 420, 276, 36, 70, 0, 80, 0, 0.4, 1, -1], [0.15, 444, 202, 35, 66, 0, 94, 0, 0.6, 1, -1], [0.22, 444, 202, 35, 66, 0, 94, 0, 0.6, 1, -0.6], [0.28, 452, 194, 35, 66, 0, 94, 0, 0.6, 1, -0.1], [0.35, 454, 194, 35, 66, 0, 94, 0, 0.6, 0.95, 0.2], [0.42, 462, 194, 35, 66, 0, 94, 0, 0.6, 0.7, 0.3], [0.48, 460, 198, 35, 62, 0, 94, 0, 0.6, 0.5, 0.3], [0.55, 440, 210, 35, 58, 0, 90, 0, 0.5, 0.14, 0.18], [0.62, 402, 244, 35, 118, 0, 10, 0, 0.1], [0.68, 402, 252, 35, 144, 2, -20], [0.75, 422, 284, 36, 152, 5, -36], at(1, I)] },
    ],
    look: [
      { len: 5.6, l: dip(L, 0.14, 5.05, 5.6), k: [I, [0.08, 450, 284, 36, 148, 6, -34, 0, 0.1], [0.15, 420, 258, 35, 120, 2, -56, 0, 0.3, 0, 0.4], [0.21, 440, 214, 35, 88, 0, -20, 0, 0.5, 0.12, 0.8], [0.28, 462, 222, 35, 82, 0, 78, 0, 0.5, 0.75, 0.95], [0.35, 484, 266, 35, 80, 0, 78, 0, 0.3, 1, 1], [0.41, 474, 294, 35, 86, 0, 40, 0, 0.2, 1, 1], [0.48, 462, 278, 35, 94, 0, 10, 0, 0.3, 0.7, 0.45], [0.55, 418, 262, 35, 92, 0, -44, 0, 0.3, 0.05, 0.7], [0.61, 376, 292, 35, 122, 0, -36], [0.68, 378, 294, 35, 118, 0, -22], [0.75, 386, 276, 34, 108, 0, 30, 0, 0.1], [0.81, 390, 262, 34, 90, 2, 66, 0, 0.4, 0, 0.1], at(0.92, B_HOLD), ...shift(4.35, B_OUT)] },
      // com os giros da faca aberta em volta do polegar antes de parar
      { len: 6.32, l: dip(L, 0.12, 5.78, 6.32), k: [I, [0.07, 444, 282, 36, 148, 6, -30], [0.13, 450, 250, 35, 118, 0, 20, 0, 0.4, 0, -0.55], [0.2, 442, 216, 34, 62, 0, 90, 0, 0.9, 0, -0.35], [0.27, 450, 212, 34, 62, 0, 94, -0.2, 1, 0, 0, 30, -44, 0, 0], [0.33, 436, 206, 34, 62, 0, 94, -0.24, 1, 0, 0, 30, -44, 0, 0.25], [0.4, 426, 224, 34, 62, 0, 94, -0.27, 1, 0, 0, 30, -44, 0, 0.62], [0.47, 430, 210, 34, 62, 0, 94, -0.31, 1, 0, 0, 30, -44, 0, 0.95], [0.54, 452, 184, 34, 62, 0, 94, -0.425, 1, 0, 0, 30, -44, 0, 1], [0.6, 466, 206, 34, 62, 0, 94, -0.647, 1, 0, 0, 30, -44, 0, 1], [0.67, 452, 204, 34, 62, 0, 94, -0.758, 1, 0, 0, 30, -44, 0, 1.02], [0.74, 438, 204, 34, 62, 0, 94, -0.786, 1, 0, 0, 30, -44, 0, 1.28], [0.8, 434, 226, 34, 62, 0, 94, -0.73, 1, 0, 0, 30, -44, 0, 1.65], [0.87, 440, 216, 34, 62, 0, 94, -0.644, 1, 0, 0, 30, -44, 0, 1.96], [0.94, 452, 204, 34, 62, 0, 94, -0.575, 1, 0, 0, 30, -44, 0, 2], [1, 474, 206, 34, 62, 0, 94, -0.38, 1, 0, 0, 30, -44, 0, 2], [1.07, 462, 218, 34, 62, 0, 94, -0.158, 1, 0, 0, 30, -44, 0, 2], [1.13, 420, 256, 34, 66, 0, 70, 0, 0.4, 0, 0, 30, -44, 0, 2], [1.2, 398, 288, 34, 86, 0, 24, 0, 0, 0, 0, 30, -44, 0, 2], [1.28, 380, 304, 34, 98, 0, 6, 0, 0, 0, 0, 30, -44, 0, 2], [1.4, 384, 300, 34, 98, 0, 14, 0, 0, 0, 0, 30, -44, 0, 2], [1.48, 392, 280, 34, 88, 0, 50, 0, 0.3, 0, 0.1, 30, -44, 0, 2], put(at(1.6, B_HOLD), 14, 2), ...shift(5.07, B_OUT).map((k) => put(k, 14, 2))] }] },
  karambit: { at: KI, left: KL, rev: true, draw: [{ len: 0.85, l: rise(KL, 0.26, 0.85), k: [[0, 570, 400, 36, 104, 0, -10, -1, 0.2], [0.03, 556, 292, 36, 102, 0, -12, -1, 0.2], ...K_SPIN(-1)] }],
    look: [{ len: 7.9, l: dip(KL, 0.12, 7.34, 7.9), k: [KI, [0.05, 398, 312, 36, 160, 4, -36, 0, 0.1], [0.11, 390, 338, 36, 128, 4, -10, 0, 0.2], [0.18, 408, 322, 36, 90, 0, 14, 0, 0.3], [0.25, 442, 254, 35, 74, 0, 26, 0.03, 0.4], [0.31, 484, 222, 35, 64, 0, 24, 0.24, 0.4], [0.38, 498, 220, 35, 54, 0, 22, 0.42, 0.4], [0.45, 500, 222, 35, 48, 0, 24, 0.54, 0.4], [0.51, 498, 238, 35, 54, 0, 38, 0.76, 0.35], [0.58, 480, 262, 35, 76, 0, 66, 1, 0.2, 0, 0, 30, -44, 0.6], [0.68, 456, 280, 35, 84, 0, 76, 1, 0.12, 0, 0, 30, -44, 0.9], [0.78, 454, 268, 35, 80, 0, 86, 1, 0.14, 0, 0, 30, -44, 0.9], [0.91, 462, 236, 35, 75, 0, 92, 1, 0.16, 0, 0, 30, -44, 0.9], [1.02, 458, 208, 35, 74, 0, 92, 1, 0.16, 0, 0, 30, -44, 0.9], at(1.3, K_HOLD), at(6.72, K_HOLD), [6.83, 444, 200, 35, 76, 0, 84, 1, 0.16], [6.96, 474, 208, 35, 82, 0, 56, 1, 0.1], [7.05, 518, 214, 36, 92, 0, 14, 1, 0.1], ...shift(7.05, K_SPIN(1))] }],
    slash: [
      { len: 0.95, l: dip(KL, 0.05, 0.36, 0.95), k: [KI, [0.03, 340, 280, 36, 60, 0, 30], [0.066, 270, 256, 35, -30, 4, 72, 0, 0, 0, 0, 6, -46], [0.133, 600, 268, 34, -34, 4, 76, 0, 0, 0, 0, 14, -46], [0.2, 800, 330, 34, -40, 0, 76], [0.35, 700, 560, 36, 172, 0, -46], [0.533, 520, 410, 38, 176, 2, -46], [0.6, 490, 344, 38, 175, 3, -46], [0.667, 448, 324, 38, 174, 4, -46], [0.8, 420, 304, 37, 172, 4, -46], at(0.95, KI)] },
      { len: 0.95, l: dip(KL, 0.05, 0.28, 0.95), k: [KI, [0.03, 440, 262, 36, 184, 0, -44], [0.066, 390, 230, 36, 200, 4, -40, 0, 0, 0, 0, 40, -34], [0.133, 108, 274, 34, 204, 4, -38, 0, 0, 0, 0, 40, -34], [0.2, -90, 340, 34, 206, 0, -38, 0, 0, 0, 0, 40, -34], [0.38, 300, 560, 36, 172, 0, -46], [0.55, 380, 410, 38, 176, 2, -46], [0.62, 392, 352, 38, 175, 3, -46], [0.7, 404, 324, 38, 174, 4, -46], [0.8, 408, 306, 37, 172, 4, -46], at(0.95, KI)] }],
    // sobe o punho acima da tela e desce cravando
    stab: { len: 1.1, l: dip(KL, 0.05, 0.42, 1.1), k: [KI, [0.04, 430, 370, 36, 110, 0, -10], [0.08, 462, 330, 36, 94, 0, 10], [0.133, 466, 280, 36, 88, 0, 30], [0.2, 456, 100, 34, 66, 0, 74], [0.27, 500, -100, 34, 60, 0, 80], [0.42, 520, -120, 34, 60, 0, 80], [0.53, 544, 24, 34, 64, 0, 76], [0.6, 540, 92, 34, 70, 0, 66], [0.67, 526, 150, 35, 80, 0, 48], [0.73, 492, 194, 35, 94, 0, 18], [0.8, 466, 246, 36, 118, 0, -14], [0.87, 430, 282, 36, 142, 2, -34], [0.95, 412, 296, 37, 166, 4, -46], at(1.1, KI)] } },
  adagas: { at: AR, left: AL, two: true,
    draw: [{ len: 0.75, k: [[0, 420, 460, 37, 100, 0, 60, 0.6, 1], [0.08, 414, 372, 37, 104, 0, 66, 0.55, 1], [0.15, 420, 306, 37, 108, 0, 74, 0.5, 1], [0.22, 432, 272, 36, 110, 0, 84, 0.46, 1], [0.28, 444, 250, 36, 112, 0, 90, 0.42, 1], [0.35, 454, 258, 36, 114, 0, 90, 0.26, 0.9], [0.42, 458, 282, 36, 118, 0, 88, 0.13, 0.5], [0.48, 474, 304, 36, 124, 2, 82, 0.05, 0.15], [0.55, 478, 316, 37, 122, 4, 78], at(0.75, AR)], l: [[0, 230, 440, 36, 140, 0, 40, 0, 0.6], [0.08, 206, 300, 36, 120, 0, 40, 0, 0.6], [0.15, 194, 258, 36, 78, 0, 30, 0, 0.5], [0.22, 178, 250, 36, 62, 0, 10, 0, 0.3], [0.28, 170, 246, 36, 59, 0, -14, 0, 0.1], [0.35, 158, 266, 36, 50, 4, -40], [0.42, 134, 298, 36, 43, 6, -56], [0.55, 140, 302, 36, 42, 6, -58], at(0.76, AL)] }],
    look: [{ len: 4.85, k: [AR, [0.1, 466, 312, 36, 122, 4, 70, 0, 0.1], [0.18, 460, 296, 36, 120, 0, 60, 0.1, 0.4], [0.28, 448, 280, 36, 116, 0, 64, 0.42, 0.7], [0.35, 474, 278, 35, 112, 0, 78, 0.56, 0.7], [0.42, 498, 262, 35, 110, 0, 86, 0.76, 0.6], [0.48, 508, 276, 35, 112, 0, 90, 0.96, 0.5], [0.55, 484, 268, 35, 114, 0, 90, 1.18, 0.4], [0.62, 470, 270, 35, 114, 0, 90, 1.24, 0.4], [0.8, 480, 262, 34, 112, 0, 92, 1.18, 0.42], [2.4, 482, 266, 34, 112, 0, 92, 1.18, 0.42], [2.9, 476, 276, 34, 114, 0, 92, 1.18, 0.42], [3.6, 482, 264, 34, 112, 0, 92, 1.18, 0.42], [4.18, 480, 264, 34, 112, 0, 92, 1.18, 0.42], [4.26, 470, 282, 34, 112, 0, 90, 1.12, 0.5], [4.33, 484, 266, 35, 112, 0, 88, 0.96, 0.6], [4.4, 480, 262, 35, 112, 0, 86, 0.78, 0.7], [4.47, 470, 272, 35, 114, 0, 84, 0.5, 0.7], [4.54, 474, 288, 36, 116, 0, 82, 0.36, 0.6], [4.61, 480, 304, 36, 118, 2, 80, 0.18, 0.3], [4.69, 476, 316, 37, 122, 4, 78], at(4.86, AR)],
      l: [AL, [0.18, 146, 306, 36, 46, 6, -56], [0.28, 170, 330, 36, 30, 6, -30], [0.36, 206, 334, 36, 20, 6, 20, 0, 0.2], [0.42, 214, 324, 36, 34, 4, 60, 0, 0.35], [0.5, 206, 312, 35, 48, 2, 78, 0, 0.42], [0.8, 206, 302, 35, 54, 2, 82, 0, 0.42], [2.4, 208, 302, 35, 54, 2, 82, 0, 0.42], [2.9, 206, 310, 35, 54, 2, 82, 0, 0.42], [3.6, 208, 302, 35, 54, 2, 82, 0, 0.42], [4.18, 208, 302, 35, 54, 2, 82, 0, 0.42], [4.26, 196, 284, 35, 66, 2, 70, 0, 0.4], [4.33, 176, 272, 35, 66, 2, 30, 0, 0.2], [4.4, 158, 282, 36, 58, 4, -16], [4.5, 146, 296, 36, 46, 6, -50], at(4.86, AL)] }],
    slash: [
      { len: 0.65, k: [AR, [0.05, 516, 372, 37, 146, 6, 70], [0.12, 526, 396, 37, 150, 6, 70], [0.25, 510, 410, 37, 150, 6, 70], [0.38, 492, 354, 37, 140, 6, 74], [0.5, 480, 330, 37, 128, 6, 76], at(0.65, AR)], l: [AL, [0.05, 252, 210, 40, 14, 34, -52], [0.12, 266, 216, 40, 14, 34, -52], [0.18, 238, 236, 39, 20, 28, -54], [0.25, 184, 272, 38, 28, 18, -56], [0.35, 158, 290, 37, 36, 10, -58], [0.5, 142, 298, 36, 41, 6, -58], at(0.66, AL)] },
      { len: 0.85, k: [AR, [0.05, 402, 250, 38, 124, 20, 66], [0.12, 398, 248, 38, 123, 20, 64], [0.18, 406, 256, 38, 124, 18, 56], [0.25, 440, 284, 37, 136, 14, 34], [0.31, 468, 306, 37, 143, 10, 20], [0.45, 502, 326, 37, 146, 6, 40], [0.62, 490, 330, 37, 138, 6, 62], at(0.85, AR)], l: [AL, [0.05, 112, 318, 34, 33, 6, -58], [0.25, 116, 316, 34, 33, 6, -58], [0.4, 140, 312, 36, 30, 10, -58], [0.6, 138, 306, 36, 36, 8, -58], at(0.86, AL)] }],
    stab: { len: 0.75, k: [AR, [0.05, 428, 220, 42, 156, 66, -10], [0.25, 424, 222, 42, 156, 66, -10], [0.32, 424, 226, 41, 148, 50, 10], [0.38, 440, 244, 39, 136, 30, 40], [0.48, 460, 288, 38, 124, 14, 66], at(0.75, AR)], l: [AL, [0.05, 226, 276, 40, 26, 40, -52], [0.28, 224, 278, 40, 26, 40, -52], [0.38, 204, 290, 39, 32, 28, -54], [0.5, 160, 298, 37, 40, 12, -58], at(0.76, AL)] } },
};
export const KNIFE_CLIPS = H;
/** Uma em cada quantas vezes sai a animação rara. A butterfly alterna as duas por igual. */
const RARE = 5;

// da tela do vídeo para a câmera das armas, descontando a posição e a escala padrão de `viewmodel.ts`
/** As facas e as mãos ficam 10% menores que no vídeo, como as armas, e 5% mais à frente. */
const FAR = 1.1 * 1.05;
const F = 180 / (Math.tan(Math.PI / 6) * 0.75), D = Math.PI / 180, OFF = V(0.022, -0.024, -0.05), SCALE = 0.9, UP = V(1, 0, 0), FRONT = V(0, 0, -1), ROLL = V(0, 0, 1), PASS = 0.17;

/** Faca e mãos em primeira pessoa. */
export class KnifeRig {
  root = new THREE.Group(); id = '';
  private r: Fist; private l: Fist; private a: KnifeModel | null = null; private b: KnifeModel | null = null; private grip = new THREE.Group(); private grip2 = new THREE.Group();
  private clip: Clip | null = null; private t = 0; private time = 0; private turn = 0; private v = new Array<number>(N).fill(0); private ok = true; private inLeft = false;
  private from = [new THREE.Vector3(), new THREE.Vector3()]; private fromQ = [new THREE.Quaternion(), new THREE.Quaternion()]; private mix = 1;
  private q = new THREE.Quaternion(); private e = new THREE.Euler(); private p = new THREE.Vector3(); private turnQ = new THREE.Quaternion(); private p2 = new THREE.Vector3(); private v14 = 0; private flip = 0;
  constructor(sleeve: number, cuff: number) { this.r = new Fist(sleeve, cuff); this.l = new Fist(sleeve, cuff, -1); this.r.root.add(this.grip); this.l.root.add(this.grip2); this.root.add(this.r.root, this.r.arm, this.l.root, this.l.arm); }

  equip(id: string): void {
    this.a?.root.removeFromParent(); // na passagem de mão a faca fica fora dos punhos
    this.id = id; this.a = knifeModel(id); this.ok = this.a.ok; const h = H[id]; this.grip.clear(); this.grip2.clear(); this.grip.add(this.a.root); this.grip.rotation.set(h.two ? -Math.PI / 2 : 0, h.rev ? Math.PI : 0, 0);
    // na pegada invertida o anel vai para o indicador
    this.grip.position.set(0, h.two ? 0.012 : 0, h.rev ? 0.022 : 0); this.b = h.two ? knifeModel(id) : null; this.grip2.rotation.copy(this.grip.rotation); this.grip2.position.copy(this.grip.position); if (this.b) this.grip2.add(this.b.root);
    this.inLeft = false; this.play(this.pick(h.draw), false);
  }
  private pick(c: Clip[]): Clip { return c.length < 2 ? c[0] : c[Math.random() < (this.id === 'butterfly' ? 0.5 : 1 / RARE) ? 1 : 0]; }
  play(c: Clip, blend = true): void { this.clip = c; this.t = 0; this.ease(); if (!blend) this.mix = 1; }
  /** Parte da pose atual para a próxima sem pulo. */
  private ease(): void { this.mix = 0; [this.r, this.l].forEach((f, i) => { this.from[i].copy(f.root.position); this.fromQ[i].copy(f.root.quaternion); }); }
  attack(heavy: boolean): void { const h = H[this.id]; this.play(heavy ? h.stab : h.slash[this.turn++ % h.slash.length]); }
  inspect(): void { const h = H[this.id]; if (!this.clip || (h.look.includes(this.clip) && this.t > 0.6)) this.play(this.pick(h.look)); }

  private hand(f: Fist, k: KnifeModel | null, c: Key[] | undefined, rest: Key, side: number): void {
    const h = H[this.id], v = this.v, i = side > 0 ? 0 : 1; if (this.clip && c) pose(c, this.t, v); else for (let j = 1; j < N; j++) v[j] = rest[j] ?? REST[j];
    const d = v[3] * 0.01 * FAR, x = (v[1] - 320 - 9 * side) / F, y = (180 - v[2]) / F + Math.sin(this.time * 1.5 + i) * 0.003, A = side > 0 ? v[4] : 180 - v[4];
    f.root.position.set((x * d - OFF.x) / SCALE, (y * d - OFF.y) / SCALE, (-d - OFF.z) / SCALE);
    // orientação vista pela câmera naquele ponto da tela; a esquerda é o espelho da direita
    const q = f.root.quaternion.setFromUnitVectors(FRONT, this.p.set(x * side, y, -1).normalize());
    q.multiply(this.q.setFromEuler(this.e.set(0, 0, (A - 90) * D))).multiply(this.q.setFromEuler(this.e.set(-v[5] * D, 0, 0))).multiply(this.q.setFromEuler(this.e.set(0, v[6] * D, 0)));
    // nas adagas a lâmina sai entre os dedos: o ângulo é o do soco, não o do polegar
    if (!h.two) q.multiply(this.turnQ.setFromAxisAngle(UP, Math.PI / 2)); else q.multiply(this.turnQ.setFromAxisAngle(UP, Math.PI));
    if (side < 0) { q.y = -q.y; q.z = -q.z; }
    if (this.mix < 1) { const m = this.mix * this.mix * (3 - 2 * this.mix); f.root.position.lerpVectors(this.from[i], this.p.copy(f.root.position), m); this.q.copy(q); q.copy(this.fromQ[i]).slerp(this.q, m); }
    f.curl(v[8], !!k && (h.rev || this.id === 'esqueleto'), v[13], h.two ? 0.5 : 1.25); f.reach(v[11] * 0.01, v[12] * 0.01); if (!k) return;
    k.spin.rotation.x = -v[7] * Math.PI * 2; if (side > 0) this.v14 = v[14]; if (k.root.parent !== this.root) k.root.rotation.z = v[14] * Math.PI; if (k.blade) k.blade.rotation.x = v[9] * Math.PI; if (k.arm) k.arm.rotation.x = v[10] * Math.PI;
  }
  update(dt: number): void {
    // o arquivo de modelos pode chegar depois da faca já estar na mão
    if (!this.ok && parts.size) this.equip(this.id);
    const h = H[this.id]; this.time += dt; this.t += dt; this.mix = Math.min(1, this.mix + dt / 0.05); if (this.clip && this.t >= this.clip.len) { this.clip = null; this.ease(); }
    const left = !!this.clip?.swap && this.t < this.clip.swap; if (left !== this.inLeft) { this.inLeft = left; if (left) { this.grip2.rotation.set(0, Math.PI, 0); this.grip2.position.set(0, 0, -0.1); } }
    if (!h.two) { const to = h.rev || this.t < (this.clip?.rev ?? 0) ? 1 : 0; this.flip = !this.clip || h.rev ? to : clamp(this.flip + Math.sign(to - this.flip) * dt / 0.05, 0, 1); this.grip.rotation.y = this.flip * Math.PI; if (!h.rev) this.grip.position.z = this.flip * 0.008; }
    this.hand(this.r, this.a, this.clip?.k, h.at, 1); this.hand(this.l, this.b, this.clip?.l, h.left, -1);
    // de uma mão para a outra: a faca desliza entre os dois punhos em vez de pular
    const sw = this.clip?.swap, k = sw ? clamp((this.t - sw + PASS) / (PASS * 1.4), 0, 1) : 1, r = this.a!.root;
    if (k >= 1) { if (r.parent !== this.grip) { this.grip.add(r); r.position.set(0, 0, 0); r.rotation.set(0, 0, this.v14 * Math.PI); } return; }
    if (r.parent !== this.root) this.root.add(r); const m = k * k * (3 - 2 * k), A = this.l.root, B = this.r.root, roll = this.v14;
    this.p.copy(this.grip2.position).applyQuaternion(A.quaternion).add(A.position); this.p2.copy(this.grip.position).applyQuaternion(B.quaternion).add(B.position); r.position.lerpVectors(this.p, this.p2, m);
    this.q.copy(A.quaternion).multiply(this.grip2.quaternion); this.turnQ.copy(B.quaternion).multiply(this.grip.quaternion); r.quaternion.copy(this.q).slerp(this.turnQ, m).multiply(this.q.setFromAxisAngle(ROLL, roll * Math.PI));
  }
}

// ------------------------------------------------------- terceira pessoa
type P3 = [number, number, number];
/** Mão em relação aos ombros [direita, cima, frente] em metros, para onde vai o polegar (na faca comum, a lâmina) e abertura. */
interface Guard { p: P3; d: P3; o: number }
const G = (p: P3, d: P3, o = 0): Guard => ({ p, d, o });
/** Guarda do CS: faca na altura do peito com a ponta para a frente e a mão esquerda aberta à frente do corpo. */
const G_R = G([0.17, -0.17, 0.36], [-0.3, 0.62, 0.72]), G_L = G([-0.15, -0.13, 0.37], [0.45, 0.85, 0.1], 0.42);
/** Invertida: polegar para cima e lâmina saindo por baixo do punho. */
const G_REV = G([0.16, -0.13, 0.36], [-0.45, 0.85, -0.2]);
/** Adagas: dois punhos erguidos, com as lâminas saindo entre os dedos. */
const G_2R = G([0.15, -0.09, 0.36], [-0.65, 0.7, 0]), G_2L = G([-0.15, -0.12, 0.39], [0.65, 0.7, 0]);
/** Golpes: [tempo, mão]. Dois cortes alternados e a estocada. */
const HITS: [number, Guard][][] = [
  [[0.05, G([0.3, 0.02, 0.3], [0.35, 0.75, 0.5])], [0.16, G([-0.14, -0.12, 0.46], [-0.85, 0.1, 0.5])], [0.24, G([-0.2, -0.2, 0.36], [-0.95, -0.1, 0.2])]],
  [[0.05, G([-0.14, -0.04, 0.34], [-0.9, 0.3, 0.2])], [0.16, G([0.24, -0.08, 0.46], [0.3, 0.2, 0.9])], [0.24, G([0.34, -0.14, 0.32], [0.8, 0.1, 0.5])]],
  [[0.1, G([0.24, 0, 0.14], [-0.1, 0.25, 0.95])], [0.2, G([0.04, -0.04, 0.6], [-0.05, 0.02, 1])], [0.42, G([0.05, -0.06, 0.55], [-0.05, 0.05, 1])]],
];
const BACK = [0.42, 0.42, 0.8];

/** Faca e mãos com dedos no boneco visto de fora. */
export class KnifeHands {
  root = new THREE.Group(); private f: Fist[]; private g = [new THREE.Group(), new THREE.Group()]; private id = ''; private ok = false; private two = false; private rev = false; private hit = -1; private t = 9; private turn = 0;
  private x = new THREE.Vector3(); private y = new THREE.Vector3(); private z = new THREE.Vector3(); private m = new THREE.Matrix4(); private d = new THREE.Vector3(); private w = [new THREE.Vector3(), new THREE.Vector3()];
  constructor(sleeve: number, cuff: number) { this.f = [new Fist(sleeve, cuff, 1, false), new Fist(sleeve, cuff, -1, false)]; this.f.forEach((f, i) => { f.root.scale.setScalar(1.18); f.root.add(this.g[i]); this.root.add(f.root); }); }
  set(id: string): void {
    if (id === this.id && (this.ok || !parts.size)) return;
    const h = H[id] ?? H.padrao, a = knifeModel(id); this.id = id; this.ok = a.ok; this.two = !!h.two; this.rev = !!h.rev; this.t = 9;
    this.g.forEach((g, i) => { g.clear(); g.rotation.set(this.two ? -Math.PI / 2 : 0, this.rev ? Math.PI : 0, 0); g.position.set(0, this.two ? 0.012 : 0, this.rev ? 0.022 : 0); if (!i) g.add(a.root); else if (this.two) g.add(knifeModel(id).root); });
  }
  attack(heavy: boolean): void { this.hit = heavy ? 2 : this.turn++ % 2; this.t = 0; }
  /** Posiciona as mãos em volta de `sh` (meio dos ombros) e devolve onde cada pulso encontra o antebraço. */
  pose(sh: THREE.Vector3, pitch: number, dt: number): THREE.Vector3[] {
    this.t += dt; const rest = [this.two ? G_2R : this.rev ? G_REV : G_R, this.two ? G_2L : G_L], c = Math.cos(pitch), s = Math.sin(pitch);
    // nas adagas os cortes saem um de cada mão
    const side = this.two && this.hit === 1 ? 1 : 0;
    this.f.forEach((f, i) => {
      let a = rest[i], b = a, k = 0;
      if (this.hit >= 0 && this.t < BACK[this.hit] && (i === side || (this.two && this.hit === 2))) {
        const mir = (g: Guard): Guard => (i ? G([-g.p[0], g.p[1], g.p[2]], [-g.d[0], g.d[1], g.d[2]]) : g), ks: [number, Guard][] = [[0, rest[i]], ...HITS[this.two && i && this.hit === 1 ? 0 : this.hit].map(([t, g]): [number, Guard] => [t, mir(this.rev || this.two ? G(g.p, rest[0].d) : g)]), [BACK[this.hit], rest[i]]];
        let n = 1; while (this.t > ks[n][0]) n++; a = ks[n - 1][1]; b = ks[n][1]; k = (this.t - ks[n - 1][0]) / (ks[n][0] - ks[n - 1][0]); k = k * k * (3 - 2 * k);
      }
      const at = (u: P3, v: P3, o: THREE.Vector3) => { const x = u[0] + (v[0] - u[0]) * k, y = u[1] + (v[1] - u[1]) * k, z = u[2] + (v[2] - u[2]) * k; return o.set(x, y * c + z * s, y * s - z * c); };
      at(a.p, b.p, f.root.position).add(sh); at(a.d, b.d, this.d).normalize();
      // o pulso aponta para o cotovelo, que fica abaixo e para fora do ombro; nas adagas o soco vai reto para a frente
      this.y.set(sh.x + (i ? -0.3 : 0.3), sh.y - 0.22, sh.z + 0.02).sub(f.root.position).normalize(); if (this.two) this.y.set(i ? -0.12 : 0.12, -s - 0.12, c).normalize();
      if (this.two) this.z.copy(this.d).addScaledVector(this.y, -this.d.dot(this.y)).normalize().negate(); else { this.z.copy(this.d).negate(); this.y.addScaledVector(this.z, -this.y.dot(this.z)).normalize(); }
      f.root.quaternion.setFromRotationMatrix(this.m.makeBasis(this.x.crossVectors(this.y, this.z), this.y, this.z));
      f.curl(a.o + (b.o - a.o) * k, i === 0 && (this.rev || this.id === 'esqueleto'), 0, this.two ? 0.5 : 1.25);
      this.w[i].set(i ? -0.0185 : 0.0185, 0.05, 0.004).multiplyScalar(1.18).applyQuaternion(f.root.quaternion).add(f.root.position);
      // a mão não passa do alcance do braço
      const w = this.w[i], far = this.d.copy(w).sub(this.x.set(sh.x + (i ? -0.205 : 0.205), sh.y - 0.06, sh.z)).length(); if (far > 0.52) { this.d.multiplyScalar(0.52 / far - 1); w.add(this.d); f.root.position.add(this.d); }
    });
    return this.w;
  }
}
