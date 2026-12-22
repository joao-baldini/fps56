import * as THREE from 'three';
import { softDot } from './textures.ts';
import { MATS, type MatId } from '../../shared/materials.ts';
import type { Vec3 } from '../../shared/math.ts';
import type { ZoneInfo } from '../../shared/protocol.ts';
import { settings } from '../settings.ts';

const AMOUNT = { baixo: 0.35, medio: 0.7, alto: 1 };
/** Quantas partículas soltar, conforme o detalhe de efeitos. */
const some = (n: number): number => Math.max(1, Math.round(n * (AMOUNT[settings.fx] ?? 1)));

interface Bit { s: THREE.Sprite; v: THREE.Vector3; t: number; life: number; g: number; grow: number; a: number; size: number }
const DECALS = 160, TRACERS = 24;

/** Partículas, rastros e marcas de tiro com reservas fixas: nada é alocado no meio do tiroteio. */
export class Effects {
  root = new THREE.Group();
  private dot = softDot(); private puff = softDot(true);
  private bits: Bit[] = []; private bi = 0;
  private decal: THREE.InstancedMesh; private di = 0;
  private tr: { m: THREE.Mesh; t: number; a: THREE.Vector3; d: THREE.Vector3; L: number }[] = []; private ti = 0;
  private zones = new Map<number, { g: THREE.Group; z: ZoneInfo }>();
  private light = new THREE.PointLight(0xffc36a, 0, 14, 1.6);

  constructor() {
    for (let i = 0; i < 180; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dot, transparent: true, depthWrite: false })); s.visible = false; this.root.add(s); this.bits.push({ s, v: new THREE.Vector3(), t: 0, life: 0, g: 0, grow: 0, a: 1, size: 1 }); }
    this.decal = new THREE.InstancedMesh(new THREE.CircleGeometry(0.035, 8), new THREE.MeshBasicMaterial({ color: 0x1c1a18, transparent: true, opacity: 0.8, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }), DECALS); this.decal.count = 0; this.decal.frustumCulled = false;
    const tg = new THREE.CylinderGeometry(0.0035, 0.0035, 1, 4).rotateX(Math.PI / 2);
    for (let i = 0; i < TRACERS; i++) { const m = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.62, depthWrite: false })); m.visible = false; this.root.add(m); this.tr.push({ m, t: 0, a: new THREE.Vector3(), d: new THREE.Vector3(), L: 0 }); }
    this.root.add(this.decal, this.light);
  }
  bit(p: Vec3, v: [number, number, number], color: number, size: number, life: number, o: { g?: number; grow?: number; a?: number; add?: boolean; puff?: boolean } = {}): void {
    const b = this.bits[this.bi++ % this.bits.length], m = b.s.material; b.s.visible = true; b.s.position.set(p.x, p.y, p.z); b.v.set(...v); b.t = 0; b.life = life; b.g = o.g ?? 0; b.grow = o.grow ?? 0; b.a = o.a ?? 1; b.size = size;
    const map = o.puff ? this.puff : this.dot; if (m.map !== map) m.map = map; m.color.set(color); m.blending = o.add ? THREE.AdditiveBlending : THREE.NormalBlending; b.s.scale.setScalar(size); m.opacity = b.a;
  }
  impact(p: Vec3, n: Vec3, mat: MatId): void {
    const c = MATS[mat].dust, r = () => Math.random() - 0.5, metal = MATS[mat].step === 'metal';
    const o = new THREE.Object3D(); o.position.set(p.x + n.x * 0.006, p.y + n.y * 0.006, p.z + n.z * 0.006); o.lookAt(p.x + n.x, p.y + n.y, p.z + n.z); o.updateMatrix(); this.decal.setMatrixAt(this.di++ % DECALS, o.matrix); this.decal.count = Math.min(DECALS, this.di); this.decal.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < some(3); i++) this.bit(p, [n.x * 1.4 + r(), n.y * 1.4 + r() + 0.3, n.z * 1.4 + r()], c, 0.12, 0.5, { grow: 0.7, a: 0.5, puff: true });
    for (let i = 0; i < some(4); i++) this.bit(p, [n.x * 3 + r() * 4, n.y * 3 + r() * 4 + 1, n.z * 3 + r() * 4], metal ? 0xffd489 : c, 0.035, 0.35, { g: 9, add: metal });
  }
  blood(p: Vec3, hs: boolean): void { const r = () => (Math.random() - 0.5) * 2.4; for (let i = 0; i < some(hs ? 9 : 5); i++) this.bit(p, [r(), r() + 0.8, r()], hs && i < 4 ? 0xfff0c0 : 0xa3231c, 0.07, 0.4, { g: 7, a: 0.85 }); }
  tracer(a: THREE.Vector3, b: Vec3): void { const t = this.tr[this.ti++ % TRACERS]; t.a.copy(a); t.d.set(b.x - a.x, b.y - a.y, b.z - a.z); t.L = t.d.length(); if (t.L < 3) return; t.d.divideScalar(t.L); t.t = 0; t.m.visible = true; t.m.lookAt(0, 0, 0); }
  /** Tiro dos outros: só um brilho curto na boca do cano. O próprio é desenhado junto da arma. */
  flash(p: THREE.Vector3): void { this.bit(p, [0, 0, 0], 0xffd07a, 0.26, 0.04, { add: true }); }
  boom(kind: string, p: Vec3): void {
    const r = () => Math.random() - 0.5; if (kind === 'smoke') return; if (kind === 'decoy') { for (let i = 0; i < 6; i++) this.bit(p, [r() * 3, Math.random() * 2, r() * 3], 0x8a857c, 0.4, 0.7, { grow: 1, a: 0.5, puff: true }); return; } const big = kind === 'bomb' ? 4 : 1; this.light.position.set(p.x, p.y + 0.5, p.z); this.light.intensity = 90 * big;
    if (kind === 'flash') { this.bit(p, [0, 0, 0], 0xffffff, 4, 0.12, { add: true }); return; }
    for (let i = 0; i < some(16); i++) this.bit(p, [r() * 9 * big, Math.random() * 5 * big, r() * 9 * big], i % 2 ? 0xffa23e : 0xffe19a, 0.9 * big, 0.35, { add: true, grow: 3 }); for (let i = 0; i < some(16); i++) this.bit(p, [r() * 4 * big, Math.random() * 2.4 * big, r() * 4 * big], 0x57524c, 1.1 * big, 1.6, { grow: 1.6, a: 0.6, puff: true });
  }
  /** Descarga do Zeus: linha quebrada azulada. */
  zap(a: THREE.Vector3, d: Vec3, L: number): void { const r = () => (Math.random() - 0.5) * 0.12; for (let i = 0; i < 26; i++) { const k = (i / 26) * L; this.bit({ x: a.x + d.x * k + r(), y: a.y + d.y * k + r(), z: a.z + d.z * k + r() }, [0, 0, 0], i % 3 ? 0x8ad4ff : 0xffffff, 0.07, 0.12 + Math.random() * 0.12, { add: true }); } this.light.position.copy(a); this.light.intensity = 10; }
  /** Fumacinha dos chamarizes no chão. */
  setDecoys(list: Vec3[]): void { for (const p of list) if (Math.random() < 0.08) this.bit(p, [0, 0.5, 0], 0x9a958c, 0.08, 0.7, { grow: 0.3, a: 0.35, puff: true }); }
  setZones(list: ZoneInfo[], time: number): void {
    for (const z of list) {
      let e = this.zones.get(z.id);
      if (!e) {
        const g = new THREE.Group(); g.position.set(z.pos.x, z.pos.y, z.pos.z); const n = z.kind === 'smoke' ? 34 : 26;
        for (let i = 0; i < n; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: z.kind === 'smoke' ? this.puff : this.dot, color: z.kind === 'smoke' ? new THREE.Color().setHSL(0.56, 0.06, 0.72 + (i % 5) * 0.035) : i % 3 ? 0xff8a2a : 0xffd070, transparent: true, depthWrite: false, blending: z.kind === 'smoke' ? THREE.NormalBlending : THREE.AdditiveBlending })), a = i * 2.4, u = Math.sqrt((i + 0.5) / n); if (z.kind === 'smoke') { const y = 1 - (2 * (i + 0.5)) / n, q = Math.sqrt(1 - y * y); s.position.set(Math.cos(a) * q, y * 0.72, Math.sin(a) * q).multiplyScalar(z.r * 0.62); s.material.rotation = a; } else s.position.set(Math.cos(a) * u * z.r, 0.2, Math.sin(a) * u * z.r); s.userData.b = s.position.clone(); g.add(s); }
        this.root.add(g); e = { g, z }; this.zones.set(z.id, e);
      }
    }
    for (const [id, { g, z }] of this.zones) {
      if (!list.some((q) => q.id === id)) { this.root.remove(g); g.children.forEach((c) => (c as THREE.Sprite).material.dispose()); this.zones.delete(id); continue; }
      const t = time - z.start, k = Math.min(1, t / 0.5), o = Math.min(k, Math.max(0, (z.end - time) / 1.2));
      g.children.forEach((c, i) => { const s = c as THREE.Sprite; s.position.copy(s.userData.b).multiplyScalar(0.2 + 0.8 * k); if (z.kind === 'smoke') { s.scale.setScalar(z.r * 1.35 * k); s.material.opacity = o; } else { const f = 0.7 + 0.3 * Math.sin(time * 14 + i * 2); s.scale.set(0.8 * f, 1.3 * f * k, 1); s.position.y = 0.25 + 0.2 * f; s.material.opacity = 0.75 * o; } });
    }
  }
  clear(): void { this.di = 0; this.decal.count = 0; }
  update(dt: number): void {
    for (const b of this.bits) { if (!b.s.visible) continue; b.t += dt; if (b.t >= b.life) { b.s.visible = false; continue; } b.v.y -= b.g * dt; b.s.position.addScaledVector(b.v, dt); b.s.scale.setScalar(b.size + b.grow * b.t); b.s.material.opacity = b.a * (1 - b.t / b.life); }
    for (const t of this.tr) { if (!t.m.visible) continue; t.t += dt; const h = t.t * 190, l = Math.min(5, t.L * 0.4); if (h - l > t.L) { t.m.visible = false; continue; } const c = Math.min(h, t.L) - l / 2; t.m.position.copy(t.a).addScaledVector(t.d, Math.max(l / 2, c)); t.m.scale.set(1, 1, l); t.m.lookAt(t.a.clone().addScaledVector(t.d, t.L + 9)); }
    this.light.intensity *= Math.exp(-dt * 26);
  }
}
