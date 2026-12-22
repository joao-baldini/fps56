import * as THREE from 'three';
import type { World } from '../../shared/world.ts';
import { point } from '../../shared/maps/mirage.ts';
import { rng, v3 } from '../../shared/math.ts';
import { Kit } from './kit.ts';
import { vilaDeco } from './vilaDeco.ts';

type P = [number, number, number];
const WHITE = 0xfbfaf5, CREAM = 0xf3dcae, BLUE = 0x1d62c4, DOME = 0x1f74d0, TILE = 0xb9643f, IRON = 0x2b3a4a, LEAF = [0x3f7a35, 0x57913f, 0x2f6430];
const PINK = [0xd81b72, 0xe23a8a, 0xb8125c], RED = [0xd4182c, 0xe8413a, 0xb30f26], LILAC = [0x9a78d6, 0xb79be6, 0x8160bf];

/** Buganvílias: de onde se olha (x, y, chão), para que lado (graus), altura da copa e largura em metros, cor. */
export const CLIMB: number[][] = [
  [1250, 60, -168, 0, 3.4, 1.7, 0], [1250, -330, -168, 0, 3.6, 1.4, 1], [1290, 330, -210, 0, 4.2, 2.2, 0],
  [-500, -650, -264, 90, 3.2, 2.2, 0], [-150, -650, -250, 270, 3.4, 1.8, 1], [-600, -1850, -178, 180, 2.8, 1.8, 0], [-600, -2230, -178, 180, 2.8, 1.5, 1],
  [-480, -1750, -178, 90, 3.6, 1.5, 0], [-1600, -1600, -264, 180, 3, 2.3, 0], [-1550, -2050, -264, 0, 3.6, 1.7, 1], [-2100, 420, -168, 90, 3.4, 1.7, 0],
  [-1900, -100, -168, 270, 3.6, 1.7, 1], [-2150, 40, -168, 180, 3.6, 1.8, 0], [-1150, 100, -168, 90, 3.6, 1.7, 0], [650, -1000, -230, 180, 3.8, 1.8, 0], [250, -300, -160, 180, 3.6, 1.7, 1], [900, 620, -245, 90, 2.4, 1.6, 0], [-700, -1000, -264, 180, 3.8, 1.6, 0],
];
export const DRAPE: number[][] = [[1250, -200, -20, 0, 1.6], [-1650, -1850, -90, 0, 1.6], [-1750, 200, 60, 0, 2.6], [-1750, -100, 60, 0, 1.6], [650, -800, -10, 0, 2], [300, -650, 10, 180, 2]];

/** Folhas e flores: losangos soltos, com a normal da planta para a luz ficar macia. */
class Foliage {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private col = new THREE.Color();
  add(at: P, n: P, size: number, color: number, r: () => number): void {
    const a = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), b = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).cross(a).normalize(), k = 0.8 + r() * 0.4; this.col.set(color);
    const q = [[-1, 0], [0, -0.62], [1, 0], [0, 0.62]].map(([u, v]) => [0, 1, 2].map((i) => at[i] + (a.getComponent(i) * u + b.getComponent(i) * v) * size));
    for (const i of [0, 1, 2, 0, 2, 3]) { this.p.push(...q[i]); this.n.push(...n); this.c.push(this.col.r * k, this.col.g * k, this.col.b * k); }
  }
  build(): THREE.Mesh {
    const g = new THREE.BufferGeometry(); for (const [k, l] of [['position', this.p], ['normal', this.n], ['color', this.c]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(l, 3));
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; return m;
  }
}

/** Tudo o que transforma a vila em Cíclades: igrejas, moinho, buganvílias, mirantes e ilhas. Nada aqui colide. */
export function cyclades(world: World): THREE.Group {
  const k = new Kit(), f = new Foliage(), r = rng(41), at = (x: number, y: number, h: number): P => { const q = point(x, y, h); return [q.x, q.y, q.z]; };
  /** Do ponto, olha na direção (graus, 0 = leste, 90 = norte) e devolve onde a parede começa. */
  const wall = (x: number, y: number, h: number, deg: number): { p: P; n: P } | null => {
    const a = deg * Math.PI / 180, d = v3(Math.cos(a), 0, -Math.sin(a)), o = point(x, y, h + 44), hit = world.ray(o, d, 14)[0]; if (!hit) return null;
    return { p: [o.x + d.x * hit.enter, o.y - 44 * 0.0254, o.z + d.z * hit.enter], n: [hit.normal.x, 0, hit.normal.z] };
  };

  // ------------------------------------------------------------- plantas
  /** Buganvília: tronco subindo a parede e copa caindo para os lados. `top` e `w` em metros. */
  const climb = (x: number, y: number, h: number, deg: number, top: number, w: number, tone = PINK, trunk = true): void => {
    const q = wall(x, y, h, deg); if (!q) return; const [px, py, pz] = q.p, n = q.n, sx = -n[2], sz = n[0], on = (a: number, u: number, o: number): P => [px + sx * a + n[0] * o, py + u, pz + sz * a + n[2] * o];
    if (trunk) for (let i = 0; i < 5; i++) for (const s of [0, 0.07]) k.rod(on(Math.sin(i * 1.7) * 0.09 + s, i * top / 5, 0.05), on(Math.sin((i + 1) * 1.7) * 0.09 + s, (i + 1) * top / 5, 0.06), 0.035 - i * 0.004, 0.03 - i * 0.004, 0x6d5844, 'matte', 6);
    const bunch = Math.round(w * 21);
    for (let b = 0; b < bunch; b++) { const a = (r() + r() - 1) * w, u = top + (r() - 0.45) * 1.1 - Math.abs(a) * (0.1 + r() * 0.75), flower = r() < 0.78, R = 0.16 + r() * 0.2; k.ball(R * 0.45, on(a, u, 0.06), flower ? tone[2] : LEAF[2], [Math.abs(n[0]) > 0.7 ? 0.4 : 1, 1.05, Math.abs(n[2]) > 0.7 ? 0.4 : 1], 'matte', 5); for (let i = 0; i < 40; i++) { const an = r() * 6.28, d = Math.sqrt(r()) * R * 1.25; f.add(on(a + Math.cos(an) * d, u + Math.sin(an) * d * 1.15, 0.05 + r() * 0.2 * (1 - d / R * 0.6)), [n[0] * 0.8, 0.6, n[2] * 0.8], 0.06 + r() * 0.035, flower && i % 6 ? tone[i % 3] : LEAF[i % 3], r); } }
  };
  /** Cachos de glicínia pendurados numa parede alta. */
  const drape = (x: number, y: number, h: number, deg: number, w: number, tone = LILAC): void => {
    const q = wall(x, y, h, deg); if (!q) return; const [px, py, pz] = q.p, n = q.n, sx = -n[2], sz = n[0];
    for (let i = 0; i < 6; i++) { const u = (j: number): P => { const a = (j / 3 - 1) * w, d = Math.sin(j * 2.3) * 0.07; return [px + sx * a + n[0] * 0.06, py + d, pz + sz * a + n[2] * 0.06]; }; k.rod(u(i), u(i + 1), 0.03, 0.03, 0x6d5844, 'matte', 6); }
    for (let b = 0; b < w * 17; b++) { const a = (r() - 0.5) * 2 * w, L = 0.35 + r() * 0.75; for (let i = 0; i < 32; i++) { const t = r(), g = (1 - t) * 0.12 + 0.02; f.add([px + sx * (a + (r() - 0.5) * g * 2) + n[0] * (0.08 + r() * 0.12), py - t * L, pz + sz * (a + (r() - 0.5) * g * 2) + n[2] * (0.08 + r() * 0.12)], [n[0] * 0.8, 0.6, n[2] * 0.8], 0.062, t < 0.16 ? LEAF[i % 3] : tone[i % 3], r); } }
  };
  const flowers = (c: P, R: number, h: number, tone: number[], n = 90): void => { for (let i = 0; i < n; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * R, u = r(); f.add([c[0] + Math.cos(a) * d, c[1] + u * h * (1.1 - d / R * 0.6), c[2] + Math.sin(a) * d], [Math.cos(a) * 0.4, 0.8, Math.sin(a) * 0.4], 0.05, u > 0.45 && i % 3 ? tone[i % 3] : LEAF[i % 3], r); } };
  const pot = (c: P, s: number, tone: number[]): void => { k.rod(c, [c[0], c[1] + 0.42 * s, c[2]], 0.15 * s, 0.24 * s, TILE, 'matte', 14).rod([c[0], c[1] + 0.4 * s, c[2]], [c[0], c[1] + 0.48 * s, c[2]], 0.27 * s, 0.27 * s, 0xc87450, 'matte', 14); flowers([c[0], c[1] + 0.44 * s, c[2]], 0.32 * s, 0.42 * s, tone); };

  // ------------------------------------------------------------- arquitetura
  const cross = (c: P, s: number): void => { k.box(0.09 * s, 0.8 * s, 0.09 * s, [c[0], c[1] + 0.4 * s, c[2]], WHITE).box(0.46 * s, 0.09 * s, 0.09 * s, [c[0], c[1] + 0.52 * s, c[2]], WHITE); };
  /** Igreja de cúpula azul: base em cubo, tambor com janelas, cúpula com gomos e cruz. */
  const church = (x: number, y: number, h: number, s: number, base = 3): void => {
    const c = at(x, y, h), T = c[1] + base; k.box(6.4 * s, base, 6.4 * s, [c[0], c[1] + base / 2, c[2]], WHITE).box(6.8 * s, 0.25 * s, 6.8 * s, [c[0], T, c[2]], WHITE).rod([c[0], T, c[2]], [c[0], T + 1.7 * s, c[2]], 2.75 * s, 2.75 * s, WHITE, 'matte', 8).rod([c[0], T + 1.7 * s, c[2]], [c[0], T + 1.95 * s, c[2]], 2.95 * s, 2.95 * s, WHITE, 'matte', 32).ball(2.72 * s, [c[0], T + 1.85 * s, c[2]], DOME, [1, 0.96, 1], 'matte', 40);
    k.rod([c[0], T + 4.3 * s, c[2]], [c[0], T + 4.75 * s, c[2]], 0.34 * s, 0.26 * s, WHITE, 'matte', 12); cross([c[0], T + 4.7 * s, c[2]], 1.5 * s);
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4 + Math.PI / 8 * 0, sn = Math.sin(a), cs = Math.cos(a), d = 2.75 * s * Math.cos(Math.PI / 8); k.box(0.5 * s, 0.95 * s, 0.06, [c[0] + sn * d, T + 0.8 * s, c[2] + cs * d], 0x274f7d, 'matte', [0, a, 0]).rod([c[0] + sn * (d - 0.02), T + 1.27 * s, c[2] + cs * (d - 0.02)], [c[0] + sn * (d + 0.04), T + 1.27 * s, c[2] + cs * (d + 0.04)], 0.25 * s, 0.25 * s, 0x274f7d, 'matte', 14); }
  };
  /** Campanário de empena: dois arcos embaixo, um em cima, sinos de bronze. */
  const belfry = (x: number, y: number, h: number, s: number, rot: number): void => {
    const c = at(x, y, h), arch = (sh: THREE.Shape, a: number, b: number, w: number, top: number) => { const p = new THREE.Path(); p.moveTo(a - w, b); p.lineTo(a - w, top); p.absarc(a, top, w, Math.PI, 0, true); p.lineTo(a + w, b); p.closePath(); sh.holes.push(p); };
    const sh = new THREE.Shape(); sh.moveTo(-1.9, 0); sh.lineTo(1.9, 0); sh.lineTo(1.9, 3.5); sh.lineTo(1.05, 3.7); sh.lineTo(1.05, 5.9); sh.absarc(0, 5.9, 1.05, 0, Math.PI, false); sh.lineTo(-1.05, 3.7); sh.lineTo(-1.9, 3.5); sh.closePath(); arch(sh, -0.88, 1.1, 0.55, 2.3); arch(sh, 0.88, 1.1, 0.55, 2.3); arch(sh, 0, 4.1, 0.5, 5.4);
    const turn = (g: THREE.BufferGeometry) => g.scale(s, s, s).rotateY(rot).translate(...c), put = (a: number, b: number): P => { const q = new THREE.Vector3(a * s, b * s, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), rot); return [c[0] + q.x, c[1] + q.y, c[2] + q.z]; };
    k.add(turn(new THREE.ExtrudeGeometry(sh, { depth: 0.8, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 14 }).translate(0, 0, -0.4)), WHITE).add(turn(new THREE.BoxGeometry(4.1, 0.16, 1.05).translate(0, 3.55, 0)), BLUE).add(turn(new THREE.BoxGeometry(4, 0.16, 1).translate(0, 0.95, 0)), BLUE);
    for (const [a, b] of [[-0.88, 2.55], [0.88, 2.55], [0, 5.6]]) k.rod(put(a, b - 0.55), put(a, b - 0.05), 0.27 * s, 0.13 * s, 0xb08a3a, 'metal', 14).rod(put(a, b - 0.05), put(a, b + 0.25), 0.03 * s, 0.03 * s, IRON, 'metal', 6);
    cross(put(0, 6.95), 1.1 * s);
  };
  /** Moinho com teto de palha e doze varas com cordame; `rot` vira as pás. */
  const mill = (x: number, y: number, h: number, s: number, rot: number): void => {
    const c = at(x, y, h); k.rod(c, [c[0], c[1] + 6.4 * s, c[2]], 2.7 * s, 2.35 * s, WHITE, 'matte', 28).rod([c[0], c[1] + 6.3 * s, c[2]], [c[0], c[1] + 9 * s, c[2]], 2.75 * s, 0.12 * s, 0x9b8768, 'matte', 28).ball(0.16 * s, [c[0], c[1] + 9.05 * s, c[2]], 0x6b5a42);
    const fx = Math.sin(rot), fz = Math.cos(rot), hub: P = [c[0] + fx * 3.3 * s, c[1] + 6.7 * s, c[2] + fz * 3.3 * s], tip = (i: number, R: number): P => { const a = i / 12 * Math.PI * 2 + 0.13; return [hub[0] + fz * Math.cos(a) * R, hub[1] + Math.sin(a) * R, hub[2] - fx * Math.cos(a) * R]; };
    k.rod([c[0], c[1] + 6.7 * s, c[2]], [hub[0] + fx * 0.5 * s, hub[1], hub[2] + fz * 0.5 * s], 0.16 * s, 0.13 * s, 0x7a3a2a, 'matte', 8);
    for (let i = 0; i < 12; i++) { k.rod(hub, tip(i, 4.6 * s), 0.07 * s, 0.045 * s, 0xb98a4e, 'matte', 6).rod(tip(i, 4.55 * s), tip(i + 1, 4.55 * s), 0.014, 0.014, 0x6b6f73, 'matte', 4).rod(tip(i, 4.55 * s), [hub[0] + fx * 1.3 * s, hub[1], hub[2] + fz * 1.3 * s], 0.012, 0.012, 0x6b6f73, 'matte', 4); }
    for (const [a, u] of [[0.5, 3.6], [-0.7, 4.8], [2.4, 3.4]]) k.box(0.55 * s, 0.8 * s, 0.12, [c[0] + Math.sin(rot + a) * 2.52 * s, c[1] + u * s, c[2] + Math.cos(rot + a) * 2.52 * s], BLUE, 'matte', [0, rot + a, 0]);
  };
  /** Casinha de fundo, para a encosta e as ilhas. */
  const house = (c: P, w: number, h: number, d: number, rot: number, tint = WHITE): void => {
    const q = (a: number, u: number, o: number): P => [c[0] + a * Math.cos(rot) + o * Math.sin(rot), c[1] + u, c[2] - a * Math.sin(rot) + o * Math.cos(rot)], R: P = [0, rot, 0];
    k.box(w, h, d, q(0, h / 2, 0), tint, 'matte', R).box(w + 0.25, 0.3, d + 0.25, q(0, h, 0), WHITE, 'matte', R);
    for (const s of [-1, 1]) { k.box(0.9, 2, 0.1, q(-w * 0.24, 1, s * d / 2), BLUE, 'matte', R); for (let a = 0; a < w / 3; a++) k.box(0.75, 1, 0.1, q(w * 0.1 + a * 1.5 - (w > 5 ? 0 : 0.4), h * 0.62, s * d / 2), BLUE, 'matte', R); }
  };
  const umbrella = (c: P): void => { k.rod(c, [c[0], c[1] + 2.5, c[2]], 0.03, 0.03, 0xd9cbb0, 'matte', 6).rod([c[0], c[1] + 2.05, c[2]], [c[0], c[1] + 2.6, c[2]], 1.45, 0.05, 0xfff8ea, 'matte', 8).rod([c[0], c[1] + 0.7, c[2]], [c[0], c[1] + 0.75, c[2]], 0.42, 0.42, BLUE, 'matte', 16); for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4, x = c[0] + Math.cos(a) * 0.85, z = c[2] + Math.sin(a) * 0.85; k.box(0.4, 0.05, 0.4, [x, c[1] + 0.45, z], BLUE, 'matte', [0, a, 0]).box(0.05, 0.5, 0.4, [x + Math.cos(a) * 0.2, c[1] + 0.7, z + Math.sin(a) * 0.2], BLUE, 'matte', [0, -a, 0]); for (const u of [-0.16, 0.16]) for (const v of [-0.16, 0.16]) k.rod([x + u, c[1], z + v], [x + u, c[1] + 0.45, z + v], 0.018, 0.018, BLUE, 'matte', 5); } };
  /** Mureta caiada com topo redondo, entre dois pontos. */
  const parapet = (a: P, b: P, h: number, t = 0.42): void => { const L = Math.hypot(b[0] - a[0], b[2] - a[2]), rot = Math.atan2(-(b[2] - a[2]), b[0] - a[0]), y = Math.min(a[1], b[1]), m: P = [(a[0] + b[0]) / 2, y + h / 2, (a[2] + b[2]) / 2]; k.box(L, h, t, m, WHITE, 'matte', [0, rot, 0]).rod([a[0], y + h, a[2]], [b[0], y + h, b[2]], t / 2, t / 2, WHITE, 'matte', 14); };
  const star = (x: number, y: number, h: number, R: number, turn: number): void => {
    const sh = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = turn + i * Math.PI / 5, q = i % 2 ? R * 0.42 : R; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
    const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshLambertMaterial({ color: 0xfdfbf4, polygonOffset: true, polygonOffsetFactor: -3 })), c = at(x, y, h), disc = new THREE.Mesh(new THREE.RingGeometry(0, R * 1.18, 40), new THREE.MeshLambertMaterial({ color: 0x9aa3a8, polygonOffset: true, polygonOffsetFactor: -2 })); disc.rotation.x = -Math.PI / 2; disc.position.set(c[0], c[1] + 0.005, c[2]); disc.receiveShadow = true; group.add(disc); m.rotation.x = -Math.PI / 2; m.position.set(c[0], c[1] + 0.008, c[2]); m.receiveShadow = true; group.add(m);
  };

  const group = new THREE.Group();
  place(); vilaDeco(k);
  const props = k.build(); props.traverse((o) => { o.receiveShadow = true; }); group.add(props, f.build());
  return group;

  function place(): void {
    // cúpulas, sinos e moinho por cima dos telhados, para se achar de qualquer lugar
    church(-1125, -1960, 232, 0.95, 1.2); belfry(-1010, -2130, 88, 1.05, Math.PI / 2 + 0.1); church(-190, 60, 208, 0.9, 0.8);
    church(-1310, -70, 272, 0.85, 0.8); belfry(-1500, 330, 176, 0.95, Math.PI / 2); church(-1125, 640, 240, 0.95, 1.4); belfry(-2330, -480, 176, 0.9, 1.2);
    mill(560, -980, 250, 0.9, -2.2); church(790, -70, 216, 0.85, 0.8);
    const m = at(-864, 408, 740); k.rod(m, [m[0], m[1] + 1.1, m[2]], 2.1, 2.1, WHITE, 'matte', 20).ball(2.05, [m[0], m[1] + 1.1, m[2]], DOME, [1, 1.05, 1], 'matte', 28); cross([m[0], m[1] + 3.2, m[2]], 1.6);
    // mirante da base CT
    parapet(at(-2030, -1752, -296), at(-2030, -2028, -304), 1.35); umbrella(at(-1930, -2130, -190)); umbrella(at(-1780, -2160, -190));
    village(-1760, -2760, -420, [[0, 0, 5.2], [230, -120, 6.4], [-260, -60, 4.4], [60, -330, 7.4], [-180, -380, 6], [380, -420, 8.6]], 3); church(-2060, -2700, -560, 0.8, 9);
    // arrimo e casas sob os fundos do bomb B, vistos do mirante
    const s0 = at(-2500, -330, -560), s1 = at(-2115, -640, -170); k.box(s1[0] - s0[0], s1[1] - s0[1], s1[2] - s0[2], [(s0[0] + s1[0]) / 2, (s0[1] + s1[1]) / 2, (s0[2] + s1[2]) / 2], WHITE);
    village(-2360, -760, -560, [[0, 0, 9.2], [-230, 60, 7.4], [170, -120, 8], [-60, -230, 6.2], [-330, -160, 5.4]], 11);
    // mirante da base TR
    parapet(at(792, 704, -250), at(1000, 704, -250), 1.6);
    // fundos da casa da TV: só por fora das paredes, porque o corredor para o B passa por dentro
    for (const [x0, x1, y0, y1, h0, h1] of [[680, 783, 722, 950, -272, 71], [470, 680, 912, 950, -272, 71], [470, 680, 722, 912, 30, 71]]) { const a = at(x0, y1, h0), b = at(x1, y0, h1); k.box(b[0] - a[0], b[1] - a[1], b[2] - a[2], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], WHITE); }
    village(980, 1500, -520, [[-60, 0, 8], [220, 140, 9.4], [500, -60, 7.2], [760, 160, 8.2], [120, 420, 11], [430, 460, 12.4]], 7); church(700, 1560, -560, 1.05, 10.5);
    plants();
    // ilhas, vilas e barcos
    islands();
  }
  /** Casas na encosta logo abaixo da mureta: [leste, norte, altura]. */
  function village(x: number, y: number, h: number, l: number[][], seed: number): void { const q = rng(seed); for (const [a, b, H] of l) house(at(x + a, y + b, h), 4.6 + q() * 2.4, H, 4.2 + q() * 1.6, (q() - 0.5) * 0.7, q() < 0.25 ? CREAM : WHITE); }
  function plants(): void {
    for (const [x, y, h, d, top, w, tone] of CLIMB) climb(x, y, h, d, top, w, [PINK, RED, LILAC][tone]);
    for (const [x, y, h, d, w] of DRAPE) drape(x, y, h, d, w);
    for (const [x, y] of [[-2030, -1790], [-2030, -1990]]) pot([at(x, y, 0)[0], at(0, 0, -304)[1] + 1.5, at(x, y, 0)[2]], 1, PINK); for (const x of [830, 960]) pot([at(x, 0, 0)[0], at(0, 0, -250)[1] + 1.8, at(0, 704, 0)[2]], 1, RED);
    star(1190, -330, -167, 1.1, 0.3); star(-420, -1840, -176, 1.3, 0.6); star(-1800, -1800, -266, 1.2, 0.2);
  }
  function islands(): void {
    const isle = (x: number, z: number, R: number, h: number, seed: number, homes: number): void => {
      const g = new THREE.PlaneGeometry(2, 2, 26, 26).rotateX(-Math.PI / 2), p = g.attributes.position, q = rng(seed), ph = [q() * 6, q() * 6, q() * 6];
      const height = (a: number, b: number) => { const d = Math.hypot(a, b), w = 0.6 + 0.22 * Math.sin(a * 5 + ph[0]) + 0.18 * Math.sin(b * 7 + ph[1]) + 0.12 * Math.sin((a + b) * 11 + ph[2]); return Math.max(-0.1, (1 - d ** 3) * w); };
      for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getZ(i); p.setXYZ(i, x + a * R, -14.5 + (height(a, b) + (q() - 0.5) * 0.05) * h, z + b * R * 0.7); }
      const flat = g.toNonIndexed(); flat.computeVertexNormals(); k.add(flat, 0x8f8476);
      for (let i = 0; i < homes; i++) { const a = (q() - 0.5) * 0.9, b = (q() - 0.5) * 0.9, s = 1.2 + q() * 0.8, c: P = [x + a * R, -15 + height(a, b) * h, z + b * R * 0.7]; if (c[1] < -11) continue; house(c, 4 * s, 3.2 * s, 3.4 * s, q() * 3, q() < 0.2 ? CREAM : WHITE); if (i % 6 === 0) k.rod([c[0], c[1] + 3 * s, c[2]], [c[0], c[1] + 4.4 * s, c[2]], 1.7 * s, 1.7 * s, WHITE, 'matte', 10).ball(1.65 * s, [c[0], c[1] + 4.4 * s, c[2]], DOME, [1, 1, 1], 'matte', 14); }
    };
    isle(-175, 45, 46, 26, 3, 34); isle(-165, 120, 40, 15, 8, 12); isle(-120, 165, 34, 18, 5, 18); isle(60, -150, 44, 22, 12, 34); isle(130, -130, 36, 14, 17, 10); isle(-10, -175, 30, 12, 21, 8);
    const boat = (x: number, z: number, s: number, rot: number, sail: number): void => { const c = Math.cos(rot), n = Math.sin(rot), q = (a: number, u: number): P => [x + a * c * s, -14 + u * s, z - a * n * s]; k.box(4.4 * s, 0.9 * s, 1.5 * s, q(0, 0.35), WHITE, 'matte', [0, rot, 0]).box(4.5 * s, 0.18 * s, 1.56 * s, q(0, 0.7), BLUE, 'matte', [0, rot, 0]).rod(q(0, 0.6), q(0, 6.4), 0.07 * s, 0.05 * s, 0x8a6a45, 'matte', 6); const sh = new THREE.Shape(); sh.moveTo(0.15, 1.3); sh.lineTo(2.2, 1.4); sh.lineTo(0.15, 6); sh.closePath(); k.add(new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false }).scale(s, s, s).rotateY(rot).translate(x, -14, z), sail); };
    boat(-105, 28, 1.3, 0.4, 0xfffaf0); boat(-130, 62, 1.2, 2.2, 0xfffaf0); boat(-92, 74, 1, 1.2, 0xf0b84a); boat(28, -92, 1.3, 0.2, 0xfffaf0); boat(52, -108, 1.1, 2.6, 0xe06a4a);
  }
}
