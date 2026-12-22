import * as THREE from 'three';
import { Kit } from './kit.ts';
import { weaponModel, type WeaponModel } from './weapons.ts';
import { KnifeHands } from './knives.ts';
import { stillGlove } from './glove.ts';
import { joints } from '../../shared/combat.ts';
import { WEAPONS } from '../../shared/weapons.ts';
import { clamp, lerp } from '../../shared/math.ts';

export const TEAM_COLOR = [0xe2683a, 0x2f8fc0];
export const TEAM_NAME = ['Brasa', 'Maré'];

interface Skin { cloth: number; pants: number; vest: number; strap: number; boot: number; skin: number; accent: number }
const SKINS: Skin[] = [
  { cloth: 0xc9653a, pants: 0x8b7554, vest: 0x4a3d31, strap: 0x2f2822, boot: 0x3b2d22, skin: 0xb27a55, accent: 0xf2b04a },
  { cloth: 0x3478a0, pants: 0x3b4856, vest: 0xd4dadd, strap: 0x26323d, boot: 0x22282f, skin: 0xd9a582, accent: 0x5fd0d6 },
];

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const DOWN = V(0, -1, 0);

export interface CharView { yaw: number; pitch: number; crouch: number; speed: number; moveX: number; moveZ: number; ground: boolean; weapon: string; knife?: string; alt?: boolean; reloading: boolean; kick: number; alive: boolean; deadT: number; deadDir: number }

/** Boneco articulado por IK. As juntas usam os mesmos números das hitboxes do servidor. */
export class Character {
  root = new THREE.Group();
  body = new THREE.Group();
  muzzle = V();
  private p: Record<string, THREE.Group> = {};
  private gun: WeaponModel | null = null;
  private gunId = '';
  private hold = new THREE.Group();
  private walk = 0;
  private relT = 0;
  private kh: KnifeHands | null = null;
  private skin: Skin;

  constructor(team: number) {
    const s = this.skin = SKINS[team];
    const part = (n: string, k: Kit) => { this.p[n] = k.build(); this.body.add(this.p[n]); };
    const head = new Kit().ball(0.108, [0, 0, 0], s.skin, [0.9, 1.12, 1]).rod([0, -0.17, 0.01], [0, -0.05, 0], 0.062, 0.058, s.skin);
    if (team === 0) {
      head.ball(0.119, [0, -0.045, 0], s.strap, [0.92, 0.82, 1]).ball(0.121, [0, 0.03, 0.012], s.cloth, [0.93, 0.98, 1.02]).box(0.17, 0.018, 0.09, [0, 0.055, -0.125], s.cloth, 'matte', [0.14, 0, 0]);
      head.box(0.15, 0.05, 0.05, [0, 0.012, -0.098], 0x1d1f22).box(0.128, 0.032, 0.02, [0, 0.012, -0.122], s.accent, 'glow').box(0.225, 0.03, 0.2, [0, 0.014, 0.01], s.strap);
    } else {
      head.ball(0.132, [0, 0.03, 0.012], s.vest, [0.95, 1, 1.06]).box(0.2, 0.024, 0.06, [0, 0.055, -0.115], s.cloth).box(0.17, 0.07, 0.035, [0, 0.005, -0.1], 0x20282f, 'metal').box(0.15, 0.02, 0.02, [0, 0.012, -0.12], s.accent, 'glow');
      for (const k of [-1, 1]) head.rod([0.108 * k, -0.01, 0.02], [0.138 * k, -0.01, 0.02], 0.043, 0.038, s.strap).rod([0, -0.07, 0.005], [0.04 * k, -0.085, -0.075], 0.03, 0.03, s.strap);
    }
    part('head', head);
    const t = new Kit().ball(0.17, [0, 0.05, 0], s.cloth, [1.22, 1, 0.76], 'matte', 18).rod([0, -0.24, 0], [0, 0.06, 0], 0.132, 0.17, s.cloth, 'matte', 16).box(0.33, 0.3, 0.255, [0, -0.02, -0.005], s.vest).box(0.27, 0.06, 0.235, [0, 0.15, 0], s.vest).box(0.26, 0.08, 0.23, [0, -0.2, 0], s.vest);
    for (const k of [-1, 1]) t.box(0.055, 0.17, 0.25, [0.105 * k, 0.13, 0], s.strap).ball(0.082, [0.205 * k, 0.085, 0], s.cloth, [1, 1, 1]);
    for (const k of [-1, 0, 1]) t.box(0.078, 0.12, 0.05, [k * 0.092, -0.1, -0.15], s.strap).box(0.08, 0.035, 0.054, [k * 0.092, -0.045, -0.151], s.cloth);
    t.box(0.24, 0.27, 0.11, [0, -0.01, 0.175], s.strap).box(0.2, 0.07, 0.04, [0, 0.05, 0.24], s.cloth).box(0.09, 0.04, 0.02, [0, 0.055, -0.137], s.accent, 'glow');
    part('torso', t);
    part('waist', new Kit().rod([0, -0.02, 0], [0, 0.3, 0], 0.142, 0.135, s.cloth, 'matte', 16).ball(0.142, [0, 0, 0], s.cloth, [1.08, 0.7, 0.84]));
    part('pelvis', new Kit().ball(0.15, [0, 0, 0], s.pants, [1.12, 0.86, 0.84], 'matte', 16).box(0.33, 0.055, 0.25, [0, 0.075, 0], s.strap).box(0.07, 0.15, 0.1, [0.17, -0.05, 0.01], s.strap).box(0.08, 0.1, 0.09, [-0.165, 0, 0.02], s.strap));
    for (const n of ['L', 'R']) {
      part('ua' + n, new Kit().rod([0, 0, 0], [0, -0.27, 0], 0.068, 0.054, s.cloth).ball(0.068, [0, 0, 0], s.cloth).ball(0.056, [0, -0.27, 0], s.cloth).box(0.055, 0.09, 0.115, [n === 'L' ? -0.045 : 0.045, -0.08, 0], s.accent));
      part('fa' + n, new Kit().rod([0, 0, 0], [0, -0.21, 0], 0.054, 0.042, s.cloth).rod([0, -0.18, 0], [0, -0.23, 0], 0.047, 0.044, s.strap).ball(0.058, [0, 0, 0.012], s.strap, [0.9, 1, 0.8]));
      { const h = stillGlove(n === 'L' ? -1 : 1); h.scale.setScalar(1.12); h.position.set(n === 'L' ? 0.018 : -0.018, -0.292, -0.002); const g = this.p['ha' + n] = new THREE.Group(); g.add(h); this.body.add(g); }
      part('th' + n, new Kit().rod([0, 0, 0], [0, -0.44, 0], 0.096, 0.07, s.pants).ball(0.096, [0, 0, 0], s.pants).ball(0.07, [0, -0.44, 0], s.pants).box(0.045, 0.14, 0.12, [n === 'L' ? -0.08 : 0.08, -0.2, 0], s.pants));
      part('sh' + n, new Kit().rod([0, 0, 0], [0, -0.3, 0], 0.07, 0.056, s.pants).box(0.105, 0.13, 0.05, [0, 0, -0.062], s.strap).rod([0, -0.24, 0], [0, -0.42, 0], 0.064, 0.06, s.boot));
      part('ft' + n, new Kit().box(0.1, 0.07, 0.25, [0, 0.035, -0.05], s.boot).box(0.106, 0.025, 0.262, [0, 0.0125, -0.05], 0x17181a).ball(0.052, [0, 0.055, -0.13], s.boot, [0.95, 0.75, 1]));
    }
    this.body.add(this.hold); this.root.add(this.body);
  }

  /** Golpe de faca. */
  stab(heavy: boolean): void { this.kh?.attack(heavy); }
  private limb(g: THREE.Group, a: THREE.Vector3, b: THREE.Vector3): void {
    g.position.copy(a); g.quaternion.setFromUnitVectors(DOWN, b.clone().sub(a).normalize());
  }
  private bend(a: THREE.Vector3, b: THREE.Vector3, l0: number, l1: number, pole: THREE.Vector3): THREE.Vector3 {
    const d = b.clone().sub(a), L = Math.min(d.length(), (l0 + l1) * 0.999); d.normalize();
    const x = (l0 * l0 - l1 * l1 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l0 * l0 - x * x));
    return a.clone().addScaledVector(d, x).addScaledVector(pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), h);
  }

  update(v: CharView, dt: number): void {
    const knife = v.weapon === 'knife'; if (v.weapon !== this.gunId) {
      this.gunId = v.weapon; this.hold.clear(); this.gun = weaponModel(v.weapon); if (!knife) this.hold.add(this.gun.root); if (v.weapon === 'dualies') { const t = weaponModel(v.weapon).root; t.position.set(-0.17, 0, 0); this.hold.add(t); }
    }
    if (knife) { if (!this.kh) this.body.add((this.kh = new KnifeHands(this.skin.cloth, this.skin.strap)).root); this.kh.set(v.knife ?? 'padrao'); }
    if (this.kh) this.kh.root.visible = knife; this.p.haL.visible = this.p.haR.visible = !knife;
    const gun = this.gun!; gun.sil.visible = !v.alt; const w = WEAPONS[v.weapon], j = joints(v.crouch), moving = clamp(v.speed / 5, 0, 1);
    this.walk += v.speed * dt * 2.35;
    this.relT = v.reloading ? this.relT + dt : 0;
    const bob = Math.abs(Math.sin(this.walk)) * 0.03 * moving, breathe = Math.sin(performance.now() / 700) * 0.004;
    const pel = V(0, j.pelvis - bob, -j.pelvisF), chest = V(0, j.chest - bob + breathe, -j.chestF);
    const P = this.p, pitch = clamp(v.pitch, -1.2, 1.2);
    P.pelvis.position.copy(pel); P.pelvis.rotation.set(0, 0, Math.sin(this.walk) * 0.04 * moving);
    P.torso.position.copy(chest); P.torso.rotation.set(pitch * 0.3 - v.crouch * 0.22 - 0.05, -0.12, 0);
    P.waist.position.copy(pel).add(V(0, 0.06, 0)); P.waist.quaternion.setFromUnitVectors(V(0, 1, 0), chest.clone().sub(pel).normalize());
    P.head.position.set(0, j.head - bob + breathe, -j.headF); P.head.rotation.set(pitch * 0.75, 0, 0);

    // pernas
    for (const [n, k, ph] of [['L', -1, 0], ['R', 1, Math.PI]] as [string, number, number][]) {
      const c = Math.sin(this.walk + ph), up = Math.max(0, Math.cos(this.walk + ph)), st = 0.36 * moving * (1 - v.crouch * 0.4);
      const hip = V(0.095 * k, pel.y - 0.04, pel.z), base = lerp(0, v.crouch, 1);
      let foot = V(0.13 * k + v.moveX * c * st, 0.09 + up * 0.15 * moving, (k > 0 ? 0.1 : -0.1) * (1 - moving) + (k > 0 ? 0.16 : -0.12) * base - v.moveZ * c * st);
      if (!v.ground) foot = V(0.13 * k, 0.22 + (k > 0 ? 0.1 : 0), 0.12);
      const knee = this.bend(hip, foot, 0.44, 0.43, V(0.12 * k, 0, -1));
      this.limb(P['th' + n], hip, knee); this.limb(P['sh' + n], knee, foot);
      P['ft' + n].position.set(foot.x, foot.y - 0.09, foot.z); P['ft' + n].rotation.set(v.ground ? -c * 0.25 * moving : 0.5, -0.1 * k, 0);
    }

    // arma e braços
    const pistol = w?.cls === 'pistol' || w?.cls === 'taser', small = pistol || w?.cls === 'knife' || w?.cls === 'nade';
    const rel = v.reloading ? Math.sin(Math.min(1, this.relT * 3) * Math.PI * 0.5) : 0;
    const f = V(0, Math.sin(pitch), -Math.cos(pitch)), sh = V(0, chest.y + 0.15, chest.z);
    const at = sh.clone().addScaledVector(f, small ? 0.44 : 0.25).add(V(small ? 0.03 : 0.085, small ? -0.02 : -0.045, 0)); at.addScaledVector(f, -v.kick * 0.05);
    this.hold.position.copy(at); this.hold.rotation.set(pitch - rel * 0.35 + v.kick * 0.06, small ? 0 : 0.06, rel * 0.3);
    this.hold.updateMatrix();
    const kw = knife ? this.kh!.pose(sh, pitch * 0.7, dt) : null, grip = kw ? kw[0] : V(0, -0.03, 0.015).applyMatrix4(this.hold.matrix), fore = kw ? kw[1] : w?.cls === 'nade' ? V(-0.2, chest.y - 0.12, chest.z - 0.24) : gun.fore.clone().add(v.weapon === 'dualies' ? V(-0.17, 0, 0.02) : V(-0.012, -0.03, 0)).applyMatrix4(this.hold.matrix);
    if (rel) fore.lerp(V(0.02, at.y - 0.18, at.z - 0.06), Math.abs(Math.sin(this.relT * 3.2)));
    for (const [n, k, hand] of [['R', 1, grip], ['L', -1, fore]] as [string, number, THREE.Vector3][]) {
      const s = V(0.205 * k, chest.y + 0.09, chest.z), d = hand.clone().sub(s); if (d.length() > 0.53) hand.copy(s).addScaledVector(d.normalize(), 0.53);
      const elbow = this.bend(s, hand, 0.27, 0.265, V(0.55 * k, -1, 0.2));
      this.limb(P['ua' + n], s, elbow); this.limb(P['fa' + n], elbow, hand); P['ha' + n].position.copy(elbow); P['ha' + n].quaternion.copy(P['fa' + n].quaternion);
    }

    this.root.rotation.y = v.yaw;
    if (!v.alive) {
      const t = clamp(v.deadT / 0.55, 0, 1), e = t * t * (3 - 2 * t);
      this.body.rotation.set(v.deadDir * 1.5 * e, 0, 0.12 * e); this.body.position.set(0, 0.13 * e, v.deadDir * 0.25 * e);
    } else { this.body.rotation.set(0, 0, 0); this.body.position.set(0, 0, 0); }
    this.root.updateMatrixWorld(true); this.muzzle.copy(v.alt ? gun.bare : gun.muzzle).applyMatrix4(gun.root.matrixWorld);
  }
}
