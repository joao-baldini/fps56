import { windowTribute } from './windowTribute.ts';
import { mirageMesh } from './mirageMesh.ts';
import { packMesh } from './packMesh.ts';
import { cyclades } from './cicladico.ts';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GameMap, Prop } from '../../shared/maps/builder.ts';
import type { World, Solid } from '../../shared/world.ts';
import type { MatId } from '../../shared/materials.ts';
import { type Vec3, cross, normalize, sub, mad, lerpV, dist, rng, scale, add } from '../../shared/math.ts';
import { texture, tileSize } from './textures.ts';
import { Kit } from './kit.ts';
import { settings } from '../settings.ts';
import { MATS } from '../../shared/materials.ts';

const mats = new Map<string, THREE.Material>();
/** Sombreador simples (Lambert) ou completo, com relevo tirado da própria textura. */
export function surface(m: MatId, own?: THREE.Texture): THREE.Material {
  const k = m + settings.shader + (own?.uuid ?? ''); let o = mats.get(k); if (o) return o; if (m === 'glow' && !own) { mats.set(k, (o = new THREE.MeshBasicMaterial({ vertexColors: true }))); return o; } const map = own ?? texture(m), metal = MATS[m].step === 'metal';
  o = settings.shader === 'alto' ? new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: m === 'metal' || m === 'panel' ? 0.4 : 1.6, vertexColors: true, roughness: metal ? 0.55 : m === 'marble' || m === 'tiles' ? 0.5 : 0.92, metalness: metal ? 0.12 : 0 }) : new THREE.MeshLambertMaterial({ map, vertexColors: true });
  // relevo em quina muito rasante dá brilho infinito, que o bloom espalha pela tela inteira
  if (settings.shader === 'alto') o.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = clamp(gl_FragColor.rgb, 0., 2.6);'); };
  mats.set(k, o); return o;
}
/** Aplica sombreador e sombras dos ajustes atuais a uma cena já montada. */
export function applyVideo(scene: THREE.Scene, sun: THREE.DirectionalLight): void {
  scene.traverse((o) => { if (o.userData.mat) (o as THREE.Mesh).material = surface(o.userData.mat, o.userData.map); }); const q = settings.shadow; sun.castShadow = q > 0;
  if (q && sun.shadow.mapSize.x !== q) { sun.shadow.mapSize.set(q, q); sun.shadow.map?.dispose(); sun.shadow.map = null; } sun.shadow.autoUpdate = settings.playerShadow; sun.shadow.needsUpdate = true;
}

/** Direções no hemisfério para a oclusão ambiente. */
const HEMI: Vec3[] = (() => { const r = rng(3), o: Vec3[] = []; for (let i = 0; i < 14; i++) { const u = (i + 0.5) / 14, a = i * 2.399963 + r() * 0.2, s = Math.sqrt(u); o.push({ x: Math.cos(a) * s, y: Math.sqrt(1 - u), z: Math.sin(a) * s }); } return o; })();

function ao(w: World, p: Vec3, n: Vec3): number {
  const t = normalize(Math.abs(n.y) > 0.9 ? { x: 1, y: 0, z: 0 } : { x: -n.z, y: 0, z: n.x }), b = cross(n, t), o = mad(p, n, 0.04);
  let s = 0;
  for (const h of HEMI) { const d = add(add(scale(t, h.x), scale(b, h.z)), scale(n, h.y)); s += Math.sqrt(w.occluded(o, d, 2.6)); }
  return 0.34 + 0.66 * (s / HEMI.length);
}

/** Pintura que acompanha o relevo: um quadriculado assentado no piso, sem subir em caixa nem parede. */
function drape(w: World, s: GameMap['sites'][number]): THREE.BufferGeometry {
  const N = 56, X = s.x1 - s.x0, Z = s.z1 - s.z0, g = new THREE.PlaneGeometry(X, Z, N, N), p = g.attributes.position, at = (x: number, z: number) => { const h = w.ray({ x, y: s.y + 0.45, z }, { x: 0, y: -1, z: 0 }, 0.9)[0]; return h ? 0.45 - h.enter : 0; };
  for (let i = 0; i < p.count; i++) p.setZ(i, at((s.x0 + s.x1) / 2 + p.getX(i), (s.z0 + s.z1) / 2 - p.getY(i)));
  const ix = g.index!, keep: number[] = []; for (let i = 0; i < ix.count; i += 3) { const t = [0, 1, 2].map((k) => ix.getX(i + k)), h = t.map((k) => p.getZ(k)); if (Math.max(...h) < 0.3 && Math.max(...h) - Math.min(...h) < 0.12) keep.push(...t); }
  g.setIndex(keep); return g;
}

/** Uma malha por material, com oclusão gravada nos vértices: poucas chamadas de desenho por quadro. */
export function buildWorld(map: GameMap, world: World): THREE.Group {
  const root = new THREE.Group(), bins = new Map<MatId, { p: number[]; n: number[]; u: number[]; c: number[] }>(), col = new THREE.Color();
  if (map.id==='mirage') {
    root.add(windowTribute(), cyclades(world));
    void mirageMesh().then(batches=>{
      for(const {mat,geo} of batches){
        const o=new THREE.Mesh(geo,surface(mat));
        o.userData.mat=mat;o.castShadow=o.receiveShadow=true;root.add(o);
      }
      root.parent?.traverse(o=>{if(o instanceof THREE.DirectionalLight) o.shadow.needsUpdate=true;});
    }).catch(e=>console.warn('Mirage',e));
  }
  else if (map.shell) void packMesh(map.id).then(({ step, batches }) => {
    for (const { mat, geo, map: own, pass } of batches) { const o = new THREE.Mesh(geo, surface(mat, own)); o.userData.mat = mat; o.userData.map = own; o.scale.setScalar(step); o.matrixAutoUpdate = false; o.updateMatrix(); o.castShadow = !pass; o.receiveShadow = true; root.add(o); }
    root.parent?.traverse((o) => { if (o instanceof THREE.DirectionalLight) o.shadow.needsUpdate = true; });
  }).catch((e) => console.warn(map.id, e));
  const face = (s: Solid, f: number[]) => {
    const v = f.map((i) => s.verts[i]), n = normalize(cross(sub(v[1], v[0]), sub(v[2], v[0])));
    if (n.y < -0.9 && Math.max(...v.map((q) => q.y)) < 0.05) return;
    let b = bins.get(s.mat); if (!b) bins.set(s.mat, (b = { p: [], n: [], u: [], c: [] }));
    const T = tileSize(s.mat); col.set(s.tint);
    const put = (p: Vec3, uu: number, vv: number, k: number) => {
      b.p.push(p.x, p.y, p.z); b.n.push(n.x, n.y, n.z); b.c.push(col.r * k, col.g * k, col.b * k);
      if (s.uv === 'fit') b.u.push(uu, vv); else if (Math.abs(n.y) > 0.6) b.u.push(p.x / T, -p.z / T); else if (Math.abs(n.x) > Math.abs(n.z)) b.u.push(-p.z * Math.sign(n.x) / T, p.y / T); else b.u.push(p.x * Math.sign(n.z) / T, p.y / T);
    };
    if (v.length === 4) {
      const nu = Math.max(1, Math.min(60, Math.ceil(dist(v[0], v[1]) / 0.8))), nv = Math.max(1, Math.min(60, Math.ceil(dist(v[1], v[2]) / 0.8))), g: { p: Vec3; k: number }[][] = [];
      for (let i = 0; i <= nu; i++) { g[i] = []; for (let j = 0; j <= nv; j++) { const p = lerpV(lerpV(v[0], v[1], i / nu), lerpV(v[3], v[2], i / nu), j / nv); g[i][j] = { p, k: ao(world, p, n) }; } }
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        const q = (a: number, c: number) => put(g[a][c].p, a / nu, c / nv, g[a][c].k);
        if (g[i][j].k + g[i + 1][j + 1].k > g[i + 1][j].k + g[i][j + 1].k) { q(i, j); q(i + 1, j); q(i + 1, j + 1); q(i, j); q(i + 1, j + 1); q(i, j + 1); } else { q(i, j); q(i + 1, j); q(i, j + 1); q(i + 1, j); q(i + 1, j + 1); q(i, j + 1); }
      }
    } else for (let i = 1; i < v.length - 1; i++) for (const k of [0, i, i + 1]) put(v[k], 0.5 + Math.sin(k) * 0.3, 0.5 + Math.cos(k) * 0.3, ao(world, v[k], n));
  };
  for (const s of map.solids) if (s.visible) for (const f of s.faces) face(s, f);
  for (const [m, b] of bins) {
    const g = new THREE.BufferGeometry();
    for (const [n, a, k] of [['position', b.p, 3], ['normal', b.n, 3], ['uv', b.u, 2], ['color', b.c, 3]] as [string, number[], number][]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
    const o = new THREE.Mesh(g, surface(m)); o.userData.mat = m; o.castShadow = o.receiveShadow = true; root.add(o);
  }
  if (map.painted || map.id === 'cais' || map.id === 'azulejo') for (const site of map.sites) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const paint = canvas.getContext('2d')!;
    paint.strokeStyle = paint.fillStyle = map.id === 'mirage' ? '#1c58b4' : '#d14e16';
    paint.lineWidth = 10;
    paint.setLineDash([42, 12]);
    paint.strokeRect(6, 6, 500, 500);
    paint.setLineDash([]);
    paint.beginPath();
    const x = site.name === 'A' ? 324 : 220;
    paint.arc(x, 378, 90, 0, Math.PI*2);
    paint.stroke();
    paint.font = '900 135px "Archivo Variable",sans-serif';
    paint.textAlign = 'center';
    paint.fillText(site.name, x, 423);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const marking = new THREE.Mesh(map.shell ? drape(world, site) : new THREE.PlaneGeometry(site.x1-site.x0, site.z1-site.z0),
      new THREE.MeshLambertMaterial({map:tex, transparent:true, opacity:0.78, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2}));
    marking.position.set((site.x0+site.x1)/2, site.y+0.006, (site.z0+site.z1)/2);
    marking.rotation.x = -Math.PI/2;
    marking.receiveShadow = true;
    root.add(marking);
  }
  root.add(props(map.props), sky(map)); root.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); });
  return root;
}

function leafFan(n: number, L: number, y: number, droop: number): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) { const g = new THREE.PlaneGeometry(0.62, L, 2, 6), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const t = p.getY(k) / L + 0.5, x = p.getX(k) * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1)); p.setXYZ(k, x, y + 0.5 * Math.sin(t * 2.2) - droop * t * t - Math.abs(x) * 0.7, t * L); } g.rotateY((i / n) * Math.PI * 2 + (i % 2) * 0.2); g.computeVertexNormals(); out.push(g); }
  return out;
}

/** Peças de cidade e de horizonte. Devolve falso quando o tipo não é daqui. */
function scenery(k: Kit, p: Prop, r: () => number): boolean {
  const { x, y, z, s } = p, sn = Math.sin(p.rot), cs = Math.cos(p.rot), c = p.color ?? 0x8a9298, at = (a: number, h: number, out: number): [number, number, number] => [x + a * cs + out * sn, y + h, z - a * sn + out * cs];
  const put = (w: number, h: number, d: number, a: number, b: number, out: number, col: number, f: 'matte' | 'metal' | 'glow' = 'matte') => k.box(w, h, d, at(a, b, out), col, f, [0, p.rot, 0]);
  if (p.type === 'cypress') { for (let i = 0; i < 5; i++) k.rod([x, y + 0.7 + i * 1.15, z], [x, y + 2.7 + i * 1.15, z], 0.86 - i * 0.13, i === 4 ? 0.03 : 0.5 - i * 0.08, [0x3a5c33, 0x456b3a, 0x35552f][i % 3], 'matte', 9); }
  else if (p.type === 'bush') { for (let i = 0; i < 4; i++) k.ball((0.42 + r() * 0.2) * s, [x + (r() - 0.5) * 0.8 * s, y + 0.3 * s, z + (r() - 0.5) * 0.8 * s], [0x5b8a45, 0x6f9d50, 0x4a7539][i % 3], [1, 0.8, 1], 'matte', 7); }
  else if (p.type === 'shutter') { put(2.5, 2.7, 0.08, 0, 1.35, 0.03, 0x6d747a, 'metal'); for (let i = 0; i < 9; i++) put(2.2, 0.24, 0.05, 0, 0.18 + i * 0.27, 0.09, i % 2 ? c : new THREE.Color(c).multiplyScalar(0.86).getHex(), 'metal'); put(2.6, 0.32, 0.26, 0, 2.66, 0.13, 0x565d63, 'metal'); }
  else if (p.type === 'grille') { put(1.9, 1.15, 0.08, 0, 0.35, 0.02, 0x6d747a); put(1.7, 0.95, 0.05, 0, 0.35, 0.06, 0x2a363d); for (let i = -2; i < 3; i++) put(0.05, 0.98, 0.05, i * 0.34, 0.35, 0.1, 0x8d959b, 'metal'); put(1.75, 0.05, 0.05, 0, 0.35, 0.11, 0x8d959b, 'metal'); }
  else if (p.type === 'ac') { put(0.85, 0.6, 0.36, 0, 0, 0.2, 0xdfe2e1); put(0.5, 0.5, 0.02, -0.12, 0, 0.39, 0x59626a); put(0.9, 0.05, 0.3, 0, -0.34, 0.16, 0x59626a, 'metal'); }
  else if (p.type === 'pipe') { k.rod(at(0, 0.02, 0.1), at(0, s, 0.1), 0.055, 0.055, c, 'metal', 8); for (let u = 0.6; u < s; u += 1.8) put(0.2, 0.07, 0.16, 0, u, 0.08, c, 'metal'); }
  else if (p.type === 'walllamp') { put(0.12, 0.3, 0.1, 0, 0, 0.04, 0x3b4248, 'metal'); k.rod(at(0, 0.05, 0.05), at(0, 0.18, 0.36), 0.02, 0.02, 0x3b4248, 'metal', 6).ball(0.12, at(0, 0.06, 0.38), 0xffe9b8, [1, 1.1, 1], 'glow', 8).rod(at(0, 0.14, 0.38), at(0, 0.24, 0.38), 0.18, 0.05, 0x3b4248, 'metal', 8); }
  else if (p.type === 'vines') { for (let i = 0; i < 46 * s; i++) k.ball(0.13 + r() * 0.17, at((r() + r() - 1) * 1.5 * s, 0.1 - r() * r() * 2.3, 0.05), [0x4f7d3c, 0x639447, 0x3f6a33][i % 3], [1, 1, 0.35], 'matte', 6); }
  else if (p.type === 'flowerbox') { put(1.3, 0.24, 0.3, 0, 0, 0.18, 0x9a5a3c); for (let i = 0; i < 7; i++) k.ball(0.13, at(-0.54 + i * 0.18, 0.2, 0.18 + (i % 2) * 0.08), [0xd9432f, 0xf2f0e6, 0x5b8a45, 0xe88aa0][i % 4], [1, 1, 1], 'matte', 6); }
  else if (p.type === 'cask') { const n = 7; for (let i = 0; i < n; i++) { const a = i / n * 2 - 1, b = (i + 1) / n * 2 - 1, R = (q: number) => 0.5 * s * (1 - q * q * 0.18); k.rod(at(0, 0.5 * s, a * 0.62 * s), at(0, 0.5 * s, b * 0.62 * s), R(a), R(b), 0x8a5a34, 'matte', 14); } for (const q of [-0.5, -0.22, 0.22, 0.5]) k.rod(at(0, 0.5 * s, q * s - 0.03), at(0, 0.5 * s, q * s + 0.03), 0.5 * s, 0.5 * s, 0x4a4d50, 'metal', 14); }
  else if (p.type === 'cloth' && p.to) {
    // toldo de tecido estendido entre dois prédios
    const t = p.to, n = 8, w = 1.5 * s, L = Math.hypot(t.x - x, t.z - z), a = Math.atan2(-(t.z - z), t.x - x), q = (i: number): [number, number, number] => [x + (t.x - x) * i / n, y + (t.y - y) * i / n - Math.sin(Math.PI * i / n) * L * 0.09, z + (t.z - z) * i / n], shade = new THREE.Color(c).multiplyScalar(0.82).getHex();
    for (let i = 0; i < n; i++) { const A = q(i), B = q(i + 1), dl = Math.hypot(B[0] - A[0], B[2] - A[2]); k.box(Math.hypot(dl, B[1] - A[1]) + 0.02, 0.03, w * 2, [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2], i % 2 ? c : shade, 'matte', [0, 0, Math.atan2(B[1] - A[1], dl)]); const g = k.last(); g.translate(-(A[0] + B[0]) / 2, 0, -(A[2] + B[2]) / 2).rotateY(a).translate((A[0] + B[0]) / 2, 0, (A[2] + B[2]) / 2); }
  }
  else if (p.type === 'wire' && p.to) { const t = p.to, n = 9, L = Math.hypot(t.x - x, t.z - z), q = (i: number): [number, number, number] => [x + (t.x - x) * i / n, y + (t.y - y) * i / n - Math.sin(Math.PI * i / n) * L * 0.05, z + (t.z - z) * i / n]; for (let i = 0; i < n; i++) k.rod(q(i), q(i + 1), 0.018, 0.018, 0x2f3437, 'matte', 5); }
  else if (p.type === 'antenna') { k.rod([x, y, z], [x, y + 2.6 * s, z], 0.03, 0.02, 0x7d858b, 'metal', 6); for (let i = 0; i < 4; i++) k.box(1.1 - i * 0.2, 0.03, 0.03, [x, y + (1.5 + i * 0.3) * s, z], 0x7d858b, 'metal', [0, p.rot, 0]); }
  else if (p.type === 'dome') { k.rod([x, y, z], [x, y + 1.4 * s, z], 3 * s, 3 * s, p.color ?? 0xe8d6b0, 'matte', 20).ball(3 * s, [x, y + 1.4 * s, z], 0x3f8f8c, [1, 0.95, 1], 'matte', 24).rod([x, y + 4 * s, z], [x, y + 5.6 * s, z], 0.1 * s, 0.03, 0xd9b44a, 'metal', 8); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; k.box(0.5 * s, 0.9 * s, 0.16, [x + Math.sin(a) * 3 * s, y + 0.7 * s, z + Math.cos(a) * 3 * s], 0x2b4a55, 'matte', [0, a, 0]); } }
  else if (p.type === 'minaret') { const W = p.color ?? 0xe6cfa2; k.box(4 * s, 9 * s, 4 * s, [x, y + 4.5 * s, z], W).box(4.7 * s, 0.6 * s, 4.7 * s, [x, y + 9.2 * s, z], 0xcaa873).rod([x, y + 9.4 * s, z], [x, y + 15 * s, z], 1.6 * s, 1.35 * s, W, 'matte', 10).rod([x, y + 15 * s, z], [x, y + 15.5 * s, z], 2.1 * s, 2.2 * s, 0xcaa873, 'matte', 10).rod([x, y + 15.5 * s, z], [x, y + 17.4 * s, z], 1 * s, 1 * s, W, 'matte', 10).ball(1.25 * s, [x, y + 17.6 * s, z], 0x3f8f8c, [1, 1.25, 1], 'matte', 16).rod([x, y + 19 * s, z], [x, y + 20.4 * s, z], 0.07, 0.03, 0xd9b44a, 'metal', 6); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; k.box(1.1 * s, 2.4 * s, 0.1, [x + Math.sin(a) * 2.02 * s, y + 6 * s, z + Math.cos(a) * 2.02 * s], 0x3a4a4e, 'matte', [0, a, 0]).box(4.1 * s, 0.5 * s, 0.1, [x + Math.sin(a) * 2.02 * s, y + 8 * s, z + Math.cos(a) * 2.02 * s], 0x3f8f8c, 'matte', [0, a, 0]); } }
  else if (p.type === 'hill') k.ball(20 * s, [x, y - 4 * s, z], c, [1.5, 0.62, 1], 'matte', 18);
  else if (p.type === 'chimney') { for (let i = 0; i < 8; i++) k.rod([x, y + i * 4 * s, z], [x, y + (i + 1) * 4 * s, z], (1.9 - i * 0.12) * s, (1.78 - i * 0.12) * s, i > 4 ? (i % 2 ? 0xc23a2c : 0xece6da) : 0xb9b2a6, 'matte', 16); }
  else if (p.type === 'cooling') { const R = (q: number) => (9 - 3.6 * Math.sin(Math.min(1, q * 1.28) * Math.PI / 2) + Math.max(0, q - 0.78) * 4) * s, n = 10; for (let i = 0; i < n; i++) k.rod([x, y + i * 2.6 * s, z], [x, y + (i + 1) * 2.6 * s, z], R(i / n), R((i + 1) / n), i === n - 1 ? 0xa9aaa5 : [0xc6c6c0, 0xbdbeb8][i % 2], 'matte', 28); k.rod([x, y + 26 * s - 0.4, z], [x, y + 26 * s, z], R(1) * 0.93, R(1) * 0.93, 0x3c4246, 'matte', 28); }
  else if (p.type === 'well') { for (const a of [-1, 1]) k.box(0.14, 2.1, 0.14, [x + a * 0.95, y + 1.05, z], 0x7a5330); k.rod([x - 1, y + 1.75, z], [x + 1, y + 1.75, z], 0.07, 0.07, 0x7a5330, 'matte', 8).box(2.5, 0.08, 1, [x, y + 2.28, z - 0.42], 0xb4583a, 'matte', [0.5, 0, 0]).box(2.5, 0.08, 1, [x, y + 2.28, z + 0.42], 0xa84f34, 'matte', [-0.5, 0, 0]).rod([x, y + 1.7, z], [x, y + 1.1, z], 0.02, 0.02, 0x4a4038, 'matte', 5).rod([x, y + 0.85, z], [x, y + 1.1, z], 0.13, 0.17, 0x6f7377, 'metal', 8); }
  else return false; return true;
}

function props(list: Prop[]): THREE.Group {
  const k = new Kit(), leaf: THREE.BufferGeometry[] = [], r = rng(9);
  for (const p of list) {
    const { x, y, z } = p;
    if (p.type === 'palm') { for (let i = 0; i < 7; i++) k.rod([x + i * i * 0.012, y + i * 0.85, z], [x + (i + 1) ** 2 * 0.012, y + (i + 1) * 0.85, z], 0.2 - i * 0.012, 0.16 - i * 0.012, i % 2 ? 0x8b6a45 : 0x9a7750); leafFan(11, 2.7, 0, 1.7).forEach((q) => leaf.push(q.toNonIndexed().translate(x + 0.59, y + 5.9, z))); }
    else if (p.type === 'tree') { const cs = [0x4f8a3e, 0x67a24c, 0x3f7635]; for (let i = 0; i < 9; i++) k.ball(0.75 + r() * 0.35, [x + (r() - 0.5) * 1.7, y + 3.3 + r() * 1.3, z + (r() - 0.5) * 1.7], cs[i % 3], [1, 0.82, 1], 'matte', 9); }
    else if (p.type === 'awning') { const d = Math.cos(p.rot), c = p.color ?? 0xc4553a; for (let i = 0; i < 6; i++) k.box(1.3, 0.05, 0.5, [x + d * 0.62, y, z - 1.25 + i * 0.5], i % 2 ? 0xf0e4cc : c, 'matte', [0, 0, -0.32 * d]); }
    else if (p.type === 'fountain') { k.rod([x, y - 0.12, z], [x, y - 0.02, z], 1.85, 1.85, 0x6fc3cf, 'metal', 24).ball(0.8, [x, y + 1.75, z], 0xe9e3d6, [1, 0.3, 1]).rod([x, y + 1.9, z], [x, y + 2.05, z], 0.62, 0.62, 0x6fc3cf, 'metal', 18); }
    else if (p.type === 'lamp') { k.rod([x, y, z], [x, y + 6, z], 0.09, 0.06, 0x3b4248, 'metal').box(1, 0.12, 0.3, [x + 0.4, y + 6, z], 0x3b4248, 'metal').box(0.7, 0.04, 0.22, [x + 0.45, y + 5.92, z], 0xfff1c9, 'glow'); }
    else if (p.type === 'window' || p.type === 'door') {
      // moldura, vidro e folhas; `rot` gira a peça para fora da parede
      const door = p.type === 'door', c = p.color ?? 0x3d7f8a, sn = Math.sin(p.rot), cs = Math.cos(p.rot), at = (a: number, h: number, out: number): [number, number, number] => [x + a * cs + out * sn, y + h, z - a * sn + out * cs], put = (w: number, h: number, d: number, a: number, b: number, out: number, col: number, f: 'matte' | 'metal' = 'matte') => k.box(w, h, d, at(a, b, out), col, f, [0, p.rot, 0]);
      if (door) { put(1.5, 2.5, 0.1, 0, 1.25, 0.03, 0xe6dcc8); put(1.2, 2.3, 0.1, 0, 1.15, 0.06, c); for (const a of [-0.28, 0.28]) { put(0.42, 0.85, 0.05, a, 1.68, 0.11, c); put(0.42, 0.7, 0.05, a, 0.6, 0.11, c); } put(0.06, 0.16, 0.08, 0.48, 1.1, 0.13, 0xd9c27a, 'metal'); }
      else { put(1.3, 1.6, 0.1, 0, 0, 0.03, 0xe6dcc8); put(1.02, 1.32, 0.06, 0, 0, 0.07, 0x26343c); put(0.06, 1.32, 0.05, 0, 0, 0.1, 0xe6dcc8); put(1.02, 0.06, 0.05, 0, 0.1, 0.1, 0xe6dcc8); put(1.5, 0.1, 0.24, 0, -0.84, 0.1, 0xe6dcc8); for (const a of [-0.86, 0.86]) put(0.4, 1.4, 0.06, a, 0, 0.06, c); }
    }
    else if (p.type === 'cable' && p.to) {
      // varal de bandeirinhas atravessando a rua
      const t = p.to, L = Math.hypot(t.x - x, t.z - z), n = Math.round(L / 0.55), at = (i: number): [number, number, number] => [x + (t.x - x) * i / n, y + (t.y - y) * i / n - Math.sin(Math.PI * i / n) * L * 0.05, z + (t.z - z) * i / n], c = [0xd9432f, 0xf2c230, 0x2f7fb8, 0x3c9a5a, 0xf4efe4], a = Math.atan2(-(t.z - z), t.x - x);
      for (let i = 0; i < n; i++) { k.rod(at(i), at(i + 1), 0.012, 0.012, 0x4a4038); if (i) { const q = at(i); k.box(0.26, 0.24, 0.012, [q[0], q[1] - 0.13, q[2]], c[i % 5], 'matte', [0, a, 0]); for (const o of [-0.085, 0.085]) k.box(0.09, 0.1, 0.012, [q[0] + Math.cos(a) * o, q[1] - 0.29, q[2] - Math.sin(a) * o], c[i % 5], 'matte', [0, a, 0]); } }
    }
    else if (scenery(k, p, r)) continue;
    else if (p.type === 'crane') { const c = 0xd2572e; for (const a of [-9, 9]) for (const b of [-4, 4]) k.box(1, 26, 1, [x + a, 12, z + b], c); k.box(20, 1.4, 1.4, [x, 24, z + 4], c).box(20, 1.4, 1.4, [x, 24, z - 4], c).box(2.4, 2.2, 62, [x, 27, z + 6], c).box(1, 13, 1, [x, 33, z], c).box(5, 4, 6, [x, 29, z - 12], 0xe9e5da).rod([x, 27, z + 14], [x, 12, z + 14], 0.1, 0.1, 0x33383d).box(6, 2.5, 2.4, [x, 11, z + 14], 0x2f6f9f); }
  }
  const g = k.build(); g.traverse((o) => { o.receiveShadow = true; });
  for (const p of list) if (p.type === 'sign') {
    // letra do ponto e seta pintadas na parede com estêncil
    const c = document.createElement('canvas'), q = c.getContext('2d')!, arrow = p.color ?? 0; c.width = arrow ? 256 : 128; c.height = 128; q.fillStyle = '#b3261c'; q.font = '900 118px "Archivo Variable",sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(p.text ?? 'A', arrow > 0 ? 64 : c.width - 64, 70);
    if (arrow) { q.save(); q.translate(arrow > 0 ? 180 : 76, 64); q.scale(arrow, 1); q.beginPath(); q.moveTo(-52, -13); q.lineTo(8, -13); q.lineTo(8, -40); q.lineTo(56, 0); q.lineTo(8, 40); q.lineTo(8, 13); q.lineTo(-52, 13); q.fill(); q.restore(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.Mesh(new THREE.PlaneGeometry((c.width / 128) * 1.1 * p.s, 1.1 * p.s), new THREE.MeshLambertMaterial({ map: t, transparent: true, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.set(p.x + Math.sin(p.rot) * 0.02, p.y, p.z + Math.cos(p.rot) * 0.02); m.rotation.y = p.rot; m.receiveShadow = true; g.add(m);
  }
  if (leaf.length) { leaf.forEach((q) => q.deleteAttribute('uv')); const m = new THREE.Mesh(mergeGeometries(leaf)!, new THREE.MeshLambertMaterial({ color: 0x7fae52, emissive: 0x24380f, side: THREE.DoubleSide })); m.castShadow = true; g.add(m); }
  return g;
}

function sky(map: GameMap): THREE.Mesh {
  const t = map.theme, m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { zen: { value: new THREE.Color(t.zenith) }, hor: { value: new THREE.Color(t.horizon) }, haze: { value: new THREE.Color(t.haze) }, sun: { value: new THREE.Vector3(t.sunDir.x, t.sunDir.y, t.sunDir.z).normalize() }, cl: { value: t.clouds }, sea: { value: t.sea ?? 0 }, time: { value: 0 } }, defines: t.sea === undefined ? {} : { MAR: 1 },
    vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 d;uniform vec3 zen,hor,haze,sun;uniform float cl,sea,time;
      float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
      void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(hor,zen,pow(y,.55));vec2 p=v.xz/(y+.18)*1.3;float f=n(p)*.5+n(p*2.1+3.)*.3+n(p*4.3)*.2;
      c=mix(c,vec3(1.),smoothstep(1.-cl-.2,1.-cl+.25,f)*smoothstep(.02,.3,y)*.75);float s=max(dot(v,sun),0.);c+=haze*(pow(s,900.)*2.+pow(s,14.)*.18);
      #ifdef MAR
      if(v.y<0.){
        // plano do mar visto da câmera: ondas pequenas perto, faixa lisa no horizonte
        float t=max(cameraPosition.y-sea,2.)/max(-v.y,.0015);vec2 w=cameraPosition.xz+v.xz*t;float far=smoothstep(30.,420.,t);
        float q=n(w*.55+time*vec2(.25,.12))*.5+n(w*1.4-time*vec2(.2,.35))*.3+n(w*3.1+time*.4)*.2;float swell=n(w*.05+time*.03);
        vec3 deep=vec3(.004,.075,.27),light=vec3(.012,.2,.46);c=mix(deep,light,smoothstep(.25,.8,q)*.55*(1.-far)+swell*.25+far*.22);
        vec3 R=normalize(vec3(v.x+(q-.5)*.35,-v.y,v.z+(q-.5)*.35));c+=vec3(1.,.95,.85)*pow(max(dot(R,sun),0.),90.)*.9*(1.-far*.5);
        c=mix(c,hor*.8,smoothstep(500.,5000.,t)*.55);
      }
      #endif
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), m); o.frustumCulled = false; o.renderOrder = -1; if (t.sea !== undefined) o.onBeforeRender = () => { m.uniforms.time.value = (performance.now() / 1000) % 3600; }; return o;
}

export function lights(scene: THREE.Scene, map: GameMap): THREE.DirectionalLight {
  const t = map.theme, sun = new THREE.DirectionalLight(t.sun, t.sunI), d = normalize(t.sunDir), R = Math.max(map.bounds[2], map.bounds[3]) + 5;
  sun.position.set(d.x * 90, d.y * 90, d.z * 90); Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 5, far: 190 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.035;
  scene.add(sun, new THREE.HemisphereLight(t.sky, t.ground, t.ambI * 1.5)); scene.fog = new THREE.Fog(t.fog, t.fogNear, t.fogFar);
  applyVideo(scene, sun); return sun;
}
