import * as THREE from 'three';

/**
 * Luva tática esculpida por campo de distância: uma malha contínua por mão, dobrada por ossos.
 * Espaço da mão direita: cabo no eixo Z, costas em +X, dedos para -Y, pulso em +Y, polegar e indicador em -Z.
 */
type P = [number, number, number];
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), { max, min, abs } = Math, hypot = (x: number, y: number, z = 0) => Math.sqrt(x * x + y * y + z * z), cl = (x: number, a = 0, b = 1) => min(b, max(a, x)), sm = (a: number, b: number, x: number) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const FZ = [-0.0315, -0.0106, 0.0104, 0.0304], LEN = [1, 1.05, 1, 0.86], FR = [0.0101, 0.0105, 0.0101, 0.0089];
/** Nó de cada dedo e as três falanges, com a mão fechada. */
const KNOT = FZ.map((z, i): P => [0.0245 - abs(i - 1) * 0.0008, -0.0175 + abs(i - 1) * 0.0022, z]), SEG: P[] = [[-0.0285, -0.0115, 0], [-0.0185, 0.0185, 0], [0.01, 0.0165, 0]];
/** Quanto cada junta gira ao abrir. */
const OPEN = [1.1, 1.05, 1];
const TH: P = [0.0125, 0.0255, -0.0245], T0 = V(-0.0215, -0.0125, -0.0065).normalize(), T1 = V(-0.4, 0.22, -0.9).normalize(), B0 = V(-0.0115, -0.0225, 0.0045).normalize(), B1 = V(-0.5, 0.02, -0.86).normalize(), TL = [0.0275, 0.0265], HEEL: P = [0.019, 0.012, 0.003];
const ID = new THREE.Quaternion(), QA = new THREE.Quaternion().setFromUnitVectors(T0, T1), QB = new THREE.Quaternion().setFromUnitVectors(B0, B1.clone().applyQuaternion(QA.clone().invert()));

/** Ossos: 0 palma, 1 pulso, 2..13 dedos, 14 e 15 polegar. */
export class Bones {
  list: THREE.Bone[] = []; f: THREE.Bone[][] = []; th: THREE.Bone[]; heel: THREE.Bone;
  constructor(g: THREE.Object3D) {
    const b = (p: P, up: THREE.Object3D) => { const o = new THREE.Bone(); o.position.set(...p); up.add(o); this.list.push(o); return o; };
    const palm = b([0, 0, 0], g); this.heel = b(HEEL, palm);
    KNOT.forEach((k, i) => { const s = (j: number): P => [SEG[j][0] * LEN[i], SEG[j][1] * LEN[i], 0], x = b(k, palm), y = b(s(0), x), z = b(s(1), y); this.f.push([x, y, z]); });
    const t = b(TH, palm), u = b(T0.clone().multiplyScalar(TL[0]).toArray() as P, t); this.th = [t, u];
  }
  /** Abertura de cada dedo (0 fechado, 1 aberto) e do polegar. */
  set(open: number[], thumb: number, spread = 0): void {
    this.f.forEach((j, i) => { j.forEach((o, n) => { o.rotation.z = open[i] * OPEN[n]; }); j[0].rotation.x = (i - 1.4) * -0.07 * spread; });
    this.th[0].quaternion.copy(ID).slerp(QA, thumb); this.th[1].quaternion.copy(ID).slerp(QB, thumb);
  }
}

// ------------------------------------------------------------- escultura
/** Cápsula cônica com escala na direção das costas; `g` é o grupo (dedos vizinhos não se fundem) e `b` o osso. */
interface Cap { a: P; d: P; l2: number; r0: number; r1: number; g: number; b: number; tag: Tag; k: number; up: P }
type Tag = 'palma' | 'dedo' | 'ponta' | 'no' | 'pulso' | 'pad';
const BIND = 0.5, FAB = 0x2e3237, HARD = 0x15171a, SKIN = 0x4a4234, TRIM = 0x56697b, SHIELD = 0x272d34, STRAP = 0x1d2024;

function caps(): { c: Cap[]; g: THREE.Group; bones: Bones } {
  const g = new THREE.Group(), bones = new Bones(g), c: Cap[] = []; bones.set([BIND, BIND, BIND, BIND], BIND, 1); g.updateMatrixWorld(true);
  const add = (a: P, e: P, r0: number, r1: number, grp: number, b: number, tag: Tag, k: number, up: P = [1, 0, 0]) => { const d: P = [e[0] - a[0], e[1] - a[1], e[2] - a[2]]; c.push({ a, d, l2: max(1e-12, d[0] ** 2 + d[1] ** 2 + d[2] ** 2), r0, r1, g: grp, b, tag, k, up }); };
  const w = (o: THREE.Object3D, p: P): P => o.localToWorld(V(...p)).toArray() as P, dir = (o: THREE.Object3D, p: P): P => V(...p).transformDirection(o.matrixWorld).toArray() as P;
  FZ.forEach((z, i) => add([0.0185, 0.05, z * 0.6 + 0.003], [0.0215, -0.0145, z], 0.0135, 0.0118, 0, 0, 'palma', 0.012));
  add([0.0125, 0.048, -0.01], [0.0105, 0.024, -0.0225], 0.0135, 0.0135, 0, 0, 'palma', 0.012); add([0.0125, 0.046, 0.017], [0.0125, 0.004, 0.027], 0.012, 0.0095, 0, 0, 'palma', 0.012);
  // punho da luva, achatado: três cápsulas lado a lado
  for (const z of [-0.0085, 0.003, 0.0145]) add([0.0188, 0.045, z], [0.0185, 0.1, z], 0.0172, 0.0165, 0, 1, 'pulso', 0.01);
  bones.f.forEach((j, i) => {
    const r = FR[i], L = LEN[i], G = i + 1, B = 2 + i * 3;
    j.forEach((o, n) => {
      const s = SEG[n], e: P = [s[0] * L, s[1] * L, 0], q = 1 / hypot(s[0], s[1]), up: P = [-s[1] * q, s[0] * q, 0], U = dir(o, up), m = (t: number, h: number): P => w(o, [e[0] * t + up[0] * h, e[1] * t + up[1] * h, 0]);
      add(w(o, [0, 0, 0]), w(o, e), r * (1.04 - n * 0.06), r * (0.98 - n * 0.07), G, B + n, n === 2 ? 'ponta' : 'dedo', 0.004, U);
      // placas acolchoadas no dorso das falanges
      if (n < 2) add(m(n ? 0.34 : 0.42, r * 0.34), m(n ? 0.62 : 0.72, r * 0.34), r * 0.78, r * 0.76, G, B + n, 'pad', 0.0012, U);
    });
    // proteção rígida do nó: gota que cobre a quina quando o dedo fecha
    const [x, y, z] = KNOT[i]; add([x + 0.0032, y + 0.0095, z], [x + 0.0034, y - 0.0012, z], 0.0098, 0.0112, 0, 0, 'no', 0.0018);
  });
  const [t, u] = bones.th, e0 = T0.clone().multiplyScalar(TL[0]).toArray() as P, e1 = B0.clone().multiplyScalar(TL[1]).toArray() as P, tu = dir(t, [0.35, -0.75, -0.6]), uu = dir(u, [-0.85, 0.42, -0.3]);
  add([0.0145, 0.036, -0.0115], w(t, [0, 0, 0]), 0.0135, 0.0128, 0, 0, 'palma', 0.01, tu); add(w(t, [0, 0, 0]), w(t, e0), 0.0125, 0.0112, 5, 14, 'dedo', 0.009, tu); add(w(u, [0, 0, 0]), w(u, e1), 0.0111, 0.0094, 5, 15, 'ponta', 0.004, uu);
  return { c, g, bones };
}

const smin = (a: number, b: number, k: number): number => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
function dcap(c: Cap, x: number, y: number, z: number): number { const px = x - c.a[0], py = y - c.a[1], pz = z - c.a[2], t = cl((px * c.d[0] + py * c.d[1] + pz * c.d[2]) / c.l2); return hypot(px - c.d[0] * t, py - c.d[1] * t, pz - c.d[2] * t) - (c.r0 + (c.r1 - c.r0) * t); }
/** Distância até a luva: palma fundida, cada dedo fundido na palma, vinco entre dedos vizinhos. */
function field(cs: Cap[][], x: number, y: number, z: number): number {
  let palm = 1; for (const c of cs[0]) palm = smin(palm, dcap(c, x, y, z), c.k);
  // tira do pulso e barra do punho em relevo
  if (y > 0.03) palm -= 0.0013 * sm(0.0475, 0.0488, y) * (1 - sm(0.0615, 0.0628, y)) ;
  // costura que separa o escudo dos nós do resto do dorso
  if (x > 0.02 && y < 0.03) { const s = y - 0.0065 - z * z * 5; palm += 0.001 * (1 - sm(0.0003, 0.0012, abs(s))); }
  let out = palm; for (let g = 1; g < 6; g++) { let f = 1; for (const c of cs[g]) f = smin(f, dcap(c, x, y, z), c.k); out = min(out, smin(palm, f, g === 5 ? 0.009 : 0.0045)); } return out;
}

const cache = new Map<number, THREE.BufferGeometry>();
/** Malha por "surface nets": só avalia os blocos por onde a superfície passa. */
function sculpt(cell: number): THREE.BufferGeometry {
  const old = cache.get(cell); if (old) return old;
  const { c } = caps(), lo = [1, 1, 1], hi = [-1, -1, -1];
  for (const q of c) for (let k = 0; k < 3; k++) for (const t of [0, 1]) { const v = q.a[k] + q.d[k] * t; lo[k] = min(lo[k], v - 0.022); hi[k] = max(hi[k], v + 0.022); }
  hi[1] = 0.083; // o punho termina aberto, dentro da manga
  const n = [0, 1, 2].map((k) => Math.ceil((hi[k] - lo[k]) / cell / 8) * 8 + 1), [nx, ny, nz] = n, D = new Float32Array(nx * ny * nz).fill(1), at = (i: number, j: number, k: number) => i + nx * (j + ny * k), X = (i: number) => lo[0] + i * cell, Y = (i: number) => lo[1] + i * cell, Z = (i: number) => lo[2] + i * cell;
  // cada bloco só olha as cápsulas que podem mandar nele: as fusões têm alcance curto
  const mx = (nx - 1) / 8, my = (ny - 1) / 8, near: { l: Cap[]; g: Cap[][] }[] = [], R = cell * 6.93 + 0.0115, block = (x: number, y: number, z: number) => near[min(mx - 1, max(0, Math.floor((x - lo[0]) / cell / 8))) + mx * (min(my - 1, max(0, Math.floor((y - lo[1]) / cell / 8))) + my * max(0, min((nz - 1) / 8 - 1, Math.floor((z - lo[2]) / cell / 8))))];
  for (let k = 4; k < nz; k += 8) for (let j = 4; j < ny; j += 8) for (let i = 4; i < nx; i += 8) { const ds = c.map((q) => dcap(q, X(i), Y(j), Z(k))), m = min(...ds) + 2 * R + 0.012, l = c.filter((_, n) => ds[n] < m); near.push({ l, g: [0, 1, 2, 3, 4, 5].map((g) => l.filter((q) => q.g === g)) }); }
  for (let bz = 0; bz < nz - 1; bz += 8) for (let by = 0; by < ny - 1; by += 8) for (let bx = 0; bx < nx - 1; bx += 8) {
    const cs = near[bx / 8 + mx * (by / 8 + (my * bz) / 8)].g, d = field(cs, X(bx + 4), Y(by + 4), Z(bz + 4)); if (abs(d) > cell * 7.4 + 0.004) { if (d < 0) for (let k = bz; k <= bz + 8; k++) for (let j = by; j <= by + 8; j++) for (let i = bx; i <= bx + 8; i++) if (D[at(i, j, k)] === 1) D[at(i, j, k)] = -1; continue; }
    for (let k = bz; k <= bz + 8; k++) for (let j = by; j <= by + 8; j++) for (let i = bx; i <= bx + 8; i++) { const q = at(i, j, k); if (abs(D[q]) === 1) D[q] = field(cs, X(i), Y(j), Z(k)); }
  }
  const ids = new Int32Array(nx * ny * nz).fill(-1), pos: number[] = [], idx: number[] = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let s = 0, m = 0, x = 0, y = 0, z = 0; for (let q = 0; q < 8; q++) if (D[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))] < 0) s |= 1 << q; if (!s || s === 255) continue;
    for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) { const e = a | b; if (((s >> a) & 1) === ((s >> e) & 1)) continue; const da = D[at(i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2))], db = D[at(i + (e & 1), j + ((e >> 1) & 1), k + (e >> 2))], t = da / (da - db); m++; x += (a & 1) + (b === 1 ? t : 0); y += ((a >> 1) & 1) + (b === 2 ? t : 0); z += (a >> 2) + (b === 4 ? t : 0); }
    ids[at(i, j, k)] = pos.length / 3; pos.push(X(i + x / m), Y(j + y / m), Z(k + z / m));
  }
  const quad = (a: number, b: number, e: number, f: number, flip: boolean) => { if (a < 0 || b < 0 || e < 0 || f < 0) return; if (flip) idx.push(a, e, b, a, f, e); else idx.push(a, b, e, a, e, f); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = D[at(i, j, k)] < 0;
    if (o !== D[at(i + 1, j, k)] < 0) quad(ids[at(i, j - 1, k - 1)], ids[at(i, j, k - 1)], ids[at(i, j, k)], ids[at(i, j - 1, k)], !o);
    if (o !== D[at(i, j + 1, k)] < 0) quad(ids[at(i - 1, j, k - 1)], ids[at(i - 1, j, k)], ids[at(i, j, k)], ids[at(i, j, k - 1)], !o);
    if (o !== D[at(i, j, k + 1)] < 0) quad(ids[at(i - 1, j - 1, k)], ids[at(i, j - 1, k)], ids[at(i, j, k)], ids[at(i - 1, j, k)], !o);
  }
  const N = pos.length / 3, nor = new Float32Array(N * 3), col = new Float32Array(N * 3), gl = new Float32Array(N), zone = new Float32Array(N), si = new Uint16Array(N * 4), sw = new Float32Array(N * 4), C = new THREE.Color(), C2 = new THREE.Color(), h = 0.0006;
  for (let v = 0; v < N; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2]; const { l, g: cs } = block(x, y, z); let a = field(cs, x + h, y, z) - field(cs, x - h, y, z), b = field(cs, x, y + h, z) - field(cs, x, y - h, z), d = field(cs, x, y, z + h) - field(cs, x, y, z - h); const L = hypot(a, b, d) || 1; a /= L; b /= L; d /= L; nor.set([a, b, d], v * 3);
    // o osso mais perto manda; perto das juntas dois dividem
    const w = new Map<number, number>(); let best = l[0], bd = 1; const ds = l.map((q) => { const e = dcap(q, x, y, z); if (e < bd) { bd = e; best = q; } return e; });
    l.forEach((q, i) => { if (q.g && best.g && q.g !== best.g) return; const e = Math.exp(-(ds[i] - bd) / 0.0022); if (e > 0.02) w.set(q.b, max(w.get(q.b) ?? 0, e)); });
    if (best.g === 0) { const u = sm(0.012, 0.052, y), p = (w.get(0) ?? 0) + (w.get(1) ?? 0); w.set(0, p * (1 - u)); w.set(1, p * u); }
    const top = [...w].sort((p, q) => q[1] - p[1]).slice(0, 4), sum = top.reduce((s, p) => s + p[1], 0); top.forEach(([i, k], n) => { si[v * 4 + n] = i; sw[v * 4 + n] = k / sum; });
    // couro na palma, tecido no dorso, escudo e nós rígidos, vivo colorido nas divisas
    const side = a * best.up[0] + b * best.up[1] + d * best.up[2], P0 = best.g === 0; let k = FAB, r = 0.86;
    const px = x - best.a[0], py = y - best.a[1], pz = z - best.a[2], t = cl((px * best.d[0] + py * best.d[1] + pz * best.d[2]) / best.l2);
    if (best.tag === 'no') { k = HARD; r = 0.3; } else if (best.tag === 'pad') { k = SHIELD; r = 0.5; }
    else if (P0) { const edge = y - 0.0065 - z * z * 5; if (y > 0.048 && y < 0.062) { const tab = a > 0.35 && abs(z - 0.004) < 0.0085; k = tab ? HARD : STRAP; r = tab ? 0.4 : 0.6; } else if (a < -0.18) { k = SKIN; r = 0.7; } else if (a < 0.02) { k = TRIM; r = 0.55; } else if (edge < 0 && a > 0) { k = SHIELD; r = 0.46; } }
    else if (best.tag === 'ponta' && t > 0.3) { k = side < -0.25 ? SKIN : SHIELD; r = 0.5; } else if (best.tag === 'ponta' && t > 0.2) { k = TRIM; r = 0.55; } else if (side < -0.3) { k = SKIN; r = 0.7; }
    C.set(k); // escurece os vincos: o campo a 4 mm da superfície cresce menos onde há dobra
    const ao = cl(field(cs, x + a * 0.004, y + b * 0.004, z + d * 0.004) / 0.004), ao2 = cl(field(cs, x + a * 0.011, y + b * 0.011, z + d * 0.011) / 0.011); C2.copy(C).multiplyScalar(0.35 + 0.65 * min(1, 0.55 * ao + 0.45 * ao2 + 0.04)); C2.toArray(col, v * 3); gl[v] = r; zone[v] = P0 && best.tag !== 'no' && a > 0.05 ? 1 : 0;
  }
  const g = new THREE.BufferGeometry(); g.setIndex(idx); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('gloss', new THREE.BufferAttribute(gl, 1)); g.setAttribute('zone', new THREE.BufferAttribute(zone, 1)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  cache.set(cell, g); return g;
}

/** Rugosidade por vértice e trama miúda: tecido fosco, couro macio, nós polidos. */
const SKINMAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide });
SKINMAT.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
    // o desgaste do couro é calculado por vértice, que pesa bem menos que por pixel
    attribute float gloss;attribute float zone;varying float vGloss;varying float vZone;varying float vWorn;varying vec3 vObj;
    float lh(vec3 p){return fract(sin(dot(p,vec3(41.3,289.1,97.7)))*43758.5);}
    float ln(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(lh(i),lh(i+vec3(1,0,0)),f.x),mix(lh(i+vec3(0,1,0)),lh(i+vec3(1,1,0)),f.x),f.y),mix(mix(lh(i+vec3(0,0,1)),lh(i+vec3(1,0,1)),f.x),mix(lh(i+vec3(0,1,1)),lh(i+1.),f.x),f.y),f.z);}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvGloss=gloss;vZone=zone;vObj=position;vWorn=ln(position*170.)*.6+ln(position*520.)*.4;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
    varying float vGloss;varying float vZone;varying float vWorn;varying vec3 vObj;
    float weave(){vec3 q=vObj*3600.;float k=clamp(1.5-length(fwidth(q))*.5,0.,1.);return sin(q.y+q.z)*sin(q.y-q.z+q.x)*k*smoothstep(.62,.8,vGloss);}`)
    .replace('#include <color_fragment>', `#include <color_fragment>
    float wv=weave(),wo=vWorn;diffuseColor.rgb*=(1.+wv*.35)*(.72+wo*.56);
    // vivo costurado entre o escudo dos nós e o dorso, e as duas costuras da tira do pulso
    float ed=vObj.y-.0065-vObj.z*vObj.z*5.,aw=fwidth(ed)+.00005,vivo=(1.-smoothstep(.0009,.0009+aw,abs(ed)))*step(.5,vZone),pts=smoothstep(.0,.25,sin(vObj.z*2600.));
    float cs=min(abs(ed-.0024),min(abs(vObj.y-.0502),abs(vObj.y-.0598))),cost=(1.-smoothstep(.00025,.00025+aw,cs))*step(.5,vZone)*pts;
    diffuseColor.rgb=mix(mix(diffuseColor.rgb,vec3(.075,.115,.16)*(.7+wo*.6),vivo),vec3(.13,.13,.125),cost);`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(vGloss-wv*.08+(wo-.5)*.35,.08,1.);');
};
SKINMAT.customProgramCacheKey = () => 'luva';

// Mantém o relevo e o desgaste nos dois pares de luvas.
const LEATHER = SKINMAT.clone();
LEATHER.color.set(0xffc187);
LEATHER.onBeforeCompile = (shader,renderer) => {
  SKINMAT.onBeforeCompile(shader,renderer);
  shader.fragmentShader=shader.fragmentShader.replace('vec3(.075,.115,.16)','vec3(.32,.145,.048)');
};
LEATHER.customProgramCacheKey=()=>'couro';

/** Uma mão pronta para posar; `side` -1 é a esquerda. */
export function makeGlove(side = 1, fine = true, warm = false): { root: THREE.Group; bones: Bones } {
  const geo = sculpt(fine ? 0.0017 : 0.0038), { g, bones } = caps(), m = new THREE.SkinnedMesh(geo, warm ? LEATHER : SKINMAT); m.castShadow = !fine; m.frustumCulled = false; g.add(m);
  g.updateMatrixWorld(true); m.bind(new THREE.Skeleton(bones.list), new THREE.Matrix4()); g.scale.x = side; return { root: g, bones };
}

/** Esculpe antes, com o menu aberto, para a partida não esperar. */
export function warmGloves(): void { for (const f of [true, false]) sculpt(f ? 0.0017 : 0.0038); }

const still = new Map<number, THREE.BufferGeometry>();
/** Mão parada e leve para os bonecos com arma: dedos quase fechados, já dobrados na malha. */
export function stillGlove(side: number, warm = false): THREE.Mesh {
  let geo = still.get(side);
  if (!geo) {
    const src = sculpt(0.0055), { g, bones } = caps(), m = new THREE.SkinnedMesh(src, SKINMAT), p = V(0, 0, 0); g.add(m); g.updateMatrixWorld(true); m.bind(new THREE.Skeleton(bones.list), new THREE.Matrix4()); bones.set([0.35, 0.16, 0.16, 0.2], 0.4); g.updateMatrixWorld(true); m.skeleton.update();
    geo = new THREE.BufferGeometry(); const n = src.getAttribute('position').count, out = new Float32Array(n * 3); for (let i = 0; i < n; i++) { m.getVertexPosition(i, p); out.set([p.x * side, p.y, p.z], i * 3); }
    const ix = [...src.index!.array]; if (side < 0) for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
    geo.setIndex(ix); geo.setAttribute('position', new THREE.BufferAttribute(out, 3)); for (const a of ['color', 'gloss', 'zone']) geo.setAttribute(a, src.getAttribute(a)); geo.computeVertexNormals(); still.set(side, geo);
  }
  const m = new THREE.Mesh(geo, warm ? LEATHER : SKINMAT); m.castShadow = true; return m;
}
