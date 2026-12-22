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
  { cloth: 0xd4b78a, pants: 0x545444, vest: 0x674535, strap: 0x372f28, boot: 0x473528, skin: 0xb47d58, accent: 0xc35632 },
  { cloth: 0x415771, pants: 0x344659, vest: 0x272f36, strap: 0x161e27, boot: 0x22282f, skin: 0xc99171, accent: 0x8faec2 },
];

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const DOWN = V(0, -1, 0);

export interface CharView { yaw: number; pitch: number; crouch: number; speed: number; moveX: number; moveZ: number; ground: boolean; blinded?: boolean; weapon: string; knife?: string; alt?: boolean; reloading: boolean; kick: number; alive: boolean; deadT: number; deadDir: number }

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
  private gait = 0;
  private shield = 0; private landing = 0; private airborne = false;
  private lateral = 0;
  private forward = 0;
  private relT = 0;
  private kh: KnifeHands | null = null;
  private skin: Skin;

  readonly side: number;
  constructor(team: number) {
    this.side = team;
    const s = this.skin = SKINS[team];
    const part = (n: string, k: Kit) => { this.p[n] = k.build(); this.body.add(this.p[n]); };
    const head = new Kit().ball(0.108, [0, 0, 0], s.skin, [0.9, 1.12, 1]).rod([0, -0.17, 0.01], [0, -0.05, 0], 0.062, 0.058, s.skin);
    if (team === 0) {
      // Gorro de lã, óculos escuros e lenço dobrado.
      head.ball(0.117,[0,0.056,0.008],0x46352b,[0.95,0.84,1])
        .rod([0,0.032,0],[0,0.068,0],0.116,0.114,0x322821,'matte',18)
        .box(0.16,0.012,0.025,[0,0.012,-0.097],0x211b19);
      for (const k of [-1,1]) head.ball(0.044,[k*0.045,0.003,-0.093],0x222021,[1,0.68,0.45],'metal')
        .box(0.015,0.012,0.11,[k*0.087,0.01,-0.042],0x262221);
      for (let i=0;i<4;i++) head.ball(0.106+i*0.006,[0,-0.056-i*0.031,-0.012],i%2?0x873824:0x9e492f,[1,0.44,1.06]);
    } else {
      // Capacete com trilhos, abafadores, viseira dupla e respirador.
      head.ball(0.118,[0,-0.025,0],s.strap,[0.92,1,1])
        .ball(0.135,[0,0.046,0.012],0x36424c,[0.98,0.87,1.08])
        .box(0.23,0.022,0.086,[0,0.055,-0.1],s.vest)
        .box(0.054,0.054,0.025,[0,0.096,-0.11],s.strap)
        .ball(0.068,[0,-0.069,-0.099],0x33393a,[1,0.86,0.77]);
      for(const k of [-1,1]) {
        head.box(0.025,0.037,0.134,[0.121*k,0.056,0.01],s.strap)
          .ball(0.054,[0.119*k,-0.013,0.01],s.vest,[0.54,1.16,0.9])
          .ball(0.057,[k*0.05,0.002,-0.103],0x101418,[1,0.86,0.55])
          .ball(0.046,[k*0.05,0.004,-0.116],0x485a61,[1,0.82,0.47],'metal')
          .rod([k*0.045,-0.072,-0.108],[k*0.082,-0.085,-0.138],0.037,0.034,s.strap);
      }
    }
    if (team) {
      for (const k of [-1,1]) {
        head.box(0.022,0.02,0.083,[0.129*k,0.062,0.012],0x53616b)
          .box(0.025,0.034,0.064,[0.104*k,0.087,0.029],0x293438);
      }
      head.rod([-0.132,-0.046,0],[-0.12,-0.089,-0.087],0.006,0.006,s.strap)
        .rod([-0.12,-0.089,-0.087],[-0.047,-0.092,-0.163],0.006,0.008,s.strap);
    } else {
      head.box(0.043,0.022,0.009,[0.019,0.051,-0.114],0x926f49);
      for (let i=0;i<3;i++) head.ball(0.111+i*0.004,[0,-0.10-i*0.027,-0.009],0x542d25,[1,0.15,1.08]);
    }
    part('head', head);
    const t = new Kit().ball(0.17, [0, 0.05, 0], s.cloth, [1.22, 1, 0.76], 'matte', 18).rod([0, -0.24, 0], [0, 0.06, 0], 0.132, 0.17, s.cloth, 'matte', 16).box(0.33, 0.3, 0.255, [0, -0.02, -0.005], s.vest).box(0.27, 0.06, 0.235, [0, 0.15, 0], s.vest).box(0.26, 0.08, 0.23, [0, -0.2, 0], s.vest);
    for (const k of [-1, 1]) t.box(0.055, 0.17, 0.25, [0.105 * k, 0.13, 0], s.strap).ball(0.082, [0.205 * k, 0.085, 0], s.cloth, [1, 1, 1]);
    for (const k of [-1, 0, 1]) t.box(0.078, 0.12, 0.05, [k * 0.092, -0.1, -0.15], s.strap).box(0.08, 0.035, 0.054, [k * 0.092, -0.045, -0.151], s.cloth);
    t.box(0.24, 0.27, 0.11, [0, -0.01, 0.175], s.strap).box(0.2, 0.07, 0.04, [0, 0.05, 0.24], s.cloth).box(0.09, 0.04, 0.02, [0, 0.055, -0.137], s.accent);
    for (let i=0; i<4; i++) t.box(0.215,0.013,0.014,[0,-0.11+0.04*i,0.232],s.vest);
    if (team===1) {
      t.box(0.064,0.136,0.06,[-0.144,0.02,0.137],s.strap)
        .rod([-0.153,0.08,0.143],[-0.153,0.248,0.154],0.006,0.004,s.strap);
      for(const k of [-1,1]) t.ball(0.094,[0.206*k,0.117,0],s.vest,[1,0.8,1.15]);
    } else {
      t.box(0.058,0.409,0.036,[0,0.017,-0.154],s.strap,'matte',[0,0,-0.69]);
      for(const k of [-1,1]) t.box(0.07,0.16,0.12,[k*0.182,-0.107,0.034],0x83573a);
    }
    for (const k of [-1,1]) {
      t.box(0.058,0.052,0.022,[k*0.104,0.114,-0.129],s.strap)
        .box(0.039,0.026,0.024,[k*0.104,0.114,-0.132],team?0x626c70:0x9a8054,'metal');
      for (let j=0;j<3;j++) t.box(0.079,0.009,0.007,[k*0.092,-0.09-j*0.024,-0.177],s.vest);
    }
    part('torso', t);
    part('waist', new Kit().rod([0, -0.02, 0], [0, 0.3, 0], 0.142, 0.135, s.cloth, 'matte', 16).ball(0.142, [0, 0, 0], s.cloth, [1.08, 0.7, 0.84]));
    part('pelvis', new Kit().ball(0.15, [0, 0, 0], s.pants, [1.12, 0.86, 0.84], 'matte', 16).box(0.33, 0.055, 0.25, [0, 0.075, 0], s.strap).box(0.07, 0.15, 0.1, [0.17, -0.05, 0.01], s.strap).box(0.08, 0.1, 0.09, [-0.165, 0, 0.02], s.strap));
    for (const n of ['L', 'R']) {
      part('ua' + n, new Kit().rod([0, 0, 0], [0, -0.27, 0], 0.068, 0.054, s.cloth).ball(0.068, [0, 0, 0], s.cloth).ball(0.056, [0, -0.27, 0], s.cloth).box(0.055, 0.09, 0.115, [n === 'L' ? -0.045 : 0.045, -0.08, 0], s.accent));
      part('fa' + n, new Kit().rod([0, 0, 0], [0, -0.21, 0], 0.054, 0.042, team ? s.cloth : s.skin).rod([0, -0.18, 0], [0, -0.23, 0], 0.047, 0.044, s.strap).ball(0.058, [0, 0, 0.012], s.strap, [0.9, 1, 0.8]));
      { const h = stillGlove(n === 'L' ? -1 : 1,team===0); h.scale.setScalar(1.12); h.position.set(n === 'L' ? 0.018 : -0.018, -0.292, -0.002); const g = this.p['ha' + n] = new THREE.Group(); g.add(h); this.body.add(g); }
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
      this.gunId = v.weapon; this.hold.clear(); this.gun = weaponModel(v.weapon, true); if (!knife) this.hold.add(this.gun.root); if (v.weapon === 'dualies') { const t = weaponModel(v.weapon, true).root; t.position.set(-0.17, 0, 0); this.hold.add(t); }
    }
    if (knife) { if (!this.kh) this.body.add((this.kh = new KnifeHands(this.skin.cloth, this.skin.strap)).root); this.kh.set(v.knife ?? 'padrao'); }
    this.shield = lerp(this.shield,v.blinded && v.alive ? 1 : 0,1-Math.exp(-dt*19));
    if (this.kh) this.kh.root.visible = knife && this.shield<0.12;
    this.p.haL.visible = this.p.haR.visible = !knife || this.shield>=0.12;
    if (v.ground && this.airborne) this.landing=0.068;
    this.airborne=!v.ground;
    this.landing*=Math.exp(-dt*10);
    const gun = this.gun!; gun.sil.visible = !v.alt; const w = WEAPONS[v.weapon], j = joints(v.crouch), blend = 1-Math.exp(-14*dt);
    this.gait = lerp(this.gait,v.ground ? clamp(v.speed/5,0,1) : 0,blend);
    this.lateral = lerp(this.lateral,v.moveX,blend);
    this.forward = lerp(this.forward,v.moveZ,blend);
    const moving = this.gait, sway = Math.sin(this.walk)*moving;
    if (v.ground) this.walk += dt*(5+v.speed*1.65)*Math.min(1,v.speed*2);
    this.relT = v.reloading ? this.relT + dt : 0;
    const bob = this.landing + (1-Math.cos(2*this.walk)) * 0.016 * moving, breathe = Math.sin(performance.now() / 700) * 0.004;
    const pel = V(0.023*sway, j.pelvis - bob, -j.pelvisF), chest = V(0.012*sway+0.026*this.lateral*moving, j.chest - bob + breathe, -j.chestF);
    const P = this.p, pitch = clamp(v.pitch, -1.2, 1.2);
    P.pelvis.position.copy(pel); P.pelvis.rotation.set(0, 0.14*sway, 0.048*sway);
    P.torso.position.copy(chest); P.torso.rotation.set(pitch * 0.3 - v.crouch * 0.22 - 0.05 - this.forward*moving*0.1, -0.12 - sway*0.09, -0.115*this.lateral*moving - this.shield*0.14);
    P.waist.position.copy(pel).add(V(0, 0.06, 0)); P.waist.quaternion.setFromUnitVectors(V(0, 1, 0), chest.clone().sub(pel).normalize());
    P.head.position.set(0, j.head - bob + breathe, -j.headF); P.head.rotation.set(pitch * 0.75 - this.shield*0.32, -0.27*this.shield, this.shield*0.16);

    // pernas
    for (const [n, k, ph] of [['L', -1, 0], ['R', 1, Math.PI]] as [string, number, number][]) {
      const c = 0.74*Math.sin(this.walk+ph)+0.26*Math.asin(Math.sin(this.walk+ph))*2/Math.PI, up = Math.max(0, Math.cos(this.walk + ph)), st = 0.36 * moving * (1 - v.crouch * 0.4);
      const hip = V(pel.x + 0.095 * k, pel.y - 0.04, pel.z), base = lerp(0, v.crouch, 1);
      let foot = V(0.13 * k + this.lateral * c * st * 0.52, 0.09 + up * 0.15 * moving, (k > 0 ? 0.1 : -0.1) * (1 - moving) + (k > 0 ? 0.16 : -0.12) * base - this.forward * c * st);
      if (!v.ground) foot = V(0.13 * k, 0.22 + (k > 0 ? 0.1 : 0), 0.12);
      const knee = this.bend(hip, foot, 0.44, 0.43, V(0.12 * k, 0, -1));
      this.limb(P['th' + n], hip, knee); this.limb(P['sh' + n], knee, foot);
      P['ft' + n].position.set(foot.x, foot.y - 0.09, foot.z); P['ft' + n].rotation.set(v.ground ? -c * up * 0.55 * moving : 0.5, -0.1 * k, 0);
    }

    // arma e braços
    const pistol = w?.cls === 'pistol' || w?.cls === 'taser', small = pistol || w?.cls === 'knife' || w?.cls === 'nade';
    const rel = v.reloading ? Math.sin(Math.min(1, this.relT * 3) * Math.PI * 0.5) : 0;
    const f = V(0, Math.sin(pitch), -Math.cos(pitch)), sh = V(0, chest.y + 0.15, chest.z);
    const at = sh.clone().addScaledVector(f, small ? 0.44 : 0.25).add(V(small ? 0.03 : 0.085, small ? -0.02 : -0.045, 0)); at.addScaledVector(f, -v.kick * 0.05);
    at.x -= 0.014*sway; at.y -= this.shield*0.27; at.z+=this.shield*0.12;
    if (v.weapon==='c4') at.y-=0.14;
    this.hold.position.copy(at); this.hold.rotation.set(pitch - this.shield*0.67 - rel * 0.35 + v.kick * 0.06, small ? 0 : 0.06, rel * 0.3);
    this.hold.updateMatrix();
    const kw = knife ? this.kh!.pose(sh, pitch * 0.7, dt) : null, grip = kw ? kw[0] : V(0, -0.03, 0.015).applyMatrix4(this.hold.matrix), fore = kw ? kw[1] : w?.cls === 'nade' ? V(-0.2, chest.y - 0.12, chest.z - 0.24) : gun.fore.clone().add(v.weapon === 'dualies' ? V(-0.17, 0, 0.02) : V(-0.012, -0.03, 0)).applyMatrix4(this.hold.matrix);
    if (v.weapon==='c4') { grip.x+=0.08; fore.x-=0.07; }
    if (rel) fore.lerp(V(0.02, at.y - 0.18, at.z - 0.06), Math.abs(Math.sin(this.relT * 3.2)));
    // A mão cobre a viseira mesmo quando a faca usa um rig próprio.
    fore.lerp(V(-0.046,P.head.position.y-0.028,-j.headF-0.185),this.shield);
    if (knife) grip.lerp(V(0.22,chest.y-0.18,-0.24),this.shield);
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
