import * as THREE from 'three';
import { Kit } from './kit.ts';
import { weaponModel, type WeaponModel } from './weapons.ts';
import { WEAPONS } from '../../shared/weapons.ts';
import { activeId, type PlayerState } from '../../shared/player.ts';
import { clamp, smooth, lerp } from '../../shared/math.ts';

type V3 = [number, number, number];
const GLOVE = 0x4d545b, KNUCKLE = 0x6b747c;

function hand(right: boolean, sleeve: number, cuff: number): THREE.Group {
  const k = new Kit();
  if (right) {
    k.ball(0.034, [0.012, -0.036, 0.026], GLOVE, [0.72, 1.25, 0.95]).box(0.014, 0.05, 0.034, [0.034, -0.034, 0.02], KNUCKLE);
    for (let i = 0; i < 3; i++) { const y = -0.028 - i * 0.021, z = 0.004 + i * 0.008; k.limb([0.027, y, z], [0.022, y - 0.002, z - 0.034], 0.0105, GLOVE).limb([0.022, y - 0.002, z - 0.034], [-0.014, y - 0.002, z - 0.035], 0.01, KNUCKLE); }
    k.limb([0.026, -0.006, 0.006], [0.021, -0.003, -0.044], 0.0098, GLOVE).limb([-0.004, -0.004, 0.03], [-0.021, 0.002, -0.014], 0.0115, GLOVE);
    k.rod([0.018, -0.05, 0.045], [0.034, -0.082, 0.1], 0.032, 0.036, cuff).rod([0.034, -0.082, 0.1], [0.12, -0.24, 0.42], 0.041, 0.068, sleeve, 'matte', 16);
  } else {
    k.ball(0.034, [-0.006, -0.034, 0], GLOVE, [1.05, 0.66, 1.25]);
    for (let i = 0; i < 4; i++) { const z = -0.031 + i * 0.021; k.limb([0.012, -0.032, z], [0.034, -0.014, z], 0.0105, GLOVE).limb([0.034, -0.014, z], [0.031, 0.014, z + 0.002], 0.0098, KNUCKLE); }
    k.limb([-0.026, -0.026, 0.012], [-0.034, 0.008, -0.022], 0.0115, GLOVE).rod([-0.014, -0.044, 0.026], [-0.03, -0.068, 0.07], 0.033, 0.036, cuff).rod([-0.03, -0.068, 0.07], [-0.17, -0.25, 0.36], 0.04, 0.068, sleeve, 'matte', 16);
  }
  return k.build();
}

/** Arma e mãos em primeira pessoa: cena própria, sem atravessar paredes. */
export class ViewModel {
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(56, 1, 0.01, 5);
  muzzle = new THREE.Vector3();
  private rig = new THREE.Group();
  private r: THREE.Group;
  private l: THREE.Group;
  private gun!: WeaponModel;
  private id = '';
  private kick = 0; private roll = 0; private shots = 0; private slideT = 9; private bob = 0; private sx = 0; private sy = 0; private ads = 0; private swing = 9; private land = 0;
  private sun = new THREE.DirectionalLight(0xfff2dd, 3);
  private hemi = new THREE.HemisphereLight(0xdcebff, 0xa8987a, 1.9);
  private flash: THREE.Group; private flashT = 0;

  constructor(team: number) {
    const c = team ? [0x3478a0, 0xd4dadd] : [0xc9653a, 0x4a3d31];
    this.r = hand(true, c[0], c[1]); this.l = hand(false, c[0], c[1]); this.rig.add(this.r, this.l); this.scene.add(this.rig, this.sun, this.hemi); this.sun.position.set(-0.6, 1, 0.5);
    const f = new Kit(); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28; f.rod([0, 0, 0], [Math.cos(a) * 0.05, Math.sin(a) * 0.05, -0.05], 0.012, 0.001, 0xffd98a, 'glow', 5); }
    this.flash = f.rod([0, 0, 0.01], [0, 0, -0.14], 0.02, 0.002, 0xfff3cf, 'glow', 6).build(); this.scene.add(this.flash);
  }
  onKnife(): void { this.swing = 0; }
  onLand(): void { this.land = 1; }

  update(p: PlayerState, dt: number, speed: number, dx: number, dy: number, lit: number): void {
    const id = p.bomb && p.using ? 'c4' : activeId(p), w = WEAPONS[activeId(p)];
    if (id !== this.id) { if (this.gun) this.rig.remove(this.gun.root); this.gun = weaponModel(id); this.gun.root.traverse((o) => { o.castShadow = false; }); this.rig.add(this.gun.root); this.id = id; this.shots = p.shots; this.kick = 0; }
    if (p.shots !== this.shots) { this.shots = p.shots; if (w.cls === 'knife') this.swing = 0; else if (w.cls !== 'nade') { this.kick = Math.min(1.5, this.kick + 1); this.roll = (Math.random() - 0.5) * 0.6; this.slideT = 0; this.flashT = w.silenced ? 0 : 0.045; } }
    const e = (r: number) => 1 - Math.exp(-dt * r), pistol = w.cls === 'pistol', heavy = w.cls === 'sniper' || w.cls === 'shotgun' ? 1.7 : pistol ? 1.3 : 0.75;
    this.kick += -this.kick * e(16); this.slideT += dt; this.swing += dt; this.land += -this.land * e(7); this.bob += speed * dt * 1.55;
    this.sx += (clamp(dx * 0.0011, -0.045, 0.045) - this.sx) * e(11); this.sy += (clamp(dy * 0.0011, -0.04, 0.04) - this.sy) * e(11);
    this.ads += ((p.zoom > 0 && w.scope === 'ads' ? 1 : 0) - this.ads) * e(18);
    const a = this.ads, mv = clamp(speed / 6, 0, 1) * (1 - a * 0.85) * (p.onGround ? 1 : 0.15);
    const draw = 1 - smooth(clamp(1 - (p.drawEnd - p.t) / Math.max(0.01, w.draw), 0, 1)), small = w.cls === 'knife' || w.cls === 'nade' || id === 'c4';
    const base: V3 = pistol ? [0.105, -0.148, -0.47] : small ? [0.13, -0.13, -0.34] : [0.105, -0.142, -0.36];
    const rl = p.reloadEnd > 0 ? (w.shellReload ? 0.5 : clamp(1 - (p.reloadEnd - p.t) / w.reload, 0, 1)) : 0, tilt = rl ? smooth(Math.min(rl / 0.15, (1 - rl) / 0.15)) : 0;
    this.rig.position.set(lerp(base[0], 0, a) + Math.sin(this.bob) * 0.0075 * mv - this.sx, lerp(base[1], -this.gun.sight - 0.001, a) - Math.abs(Math.cos(this.bob)) * 0.0075 * mv + this.sy - draw * 0.2 - this.land * 0.022 + tilt * 0.022 - p.crouch * 0.006, lerp(base[2], -0.25, a) + this.kick * 0.028 * heavy * (1 - a * 0.4));
    this.rig.rotation.set(this.kick * 0.045 * heavy * (1 - a * 0.75) - draw * 0.7 + tilt * 0.3 + this.sy * 1.4, this.sx * 2 + (1 - a) * 0.035, this.roll * this.kick * 0.09 + tilt * 0.42 + this.sx * 1.4 - mv * 0.02);
    if (w.cls === 'knife') { const s = clamp(this.swing / 0.34, 0, 1), q = Math.sin(s * Math.PI); this.rig.rotation.y += q * 1.05; this.rig.rotation.x -= q * 0.5; this.rig.position.x -= q * 0.16; this.rig.position.z -= q * 0.12; }
    if (w.cls === 'nade' && (p.pin || p.throwAt)) { const q = p.throwAt ? clamp(1 - (p.throwAt - p.t) / 0.12, 0, 1) : 0; this.rig.rotation.x += 0.5 - q * 1.5; this.rig.position.z += 0.05 - q * 0.22; }
    // recarga: a mão esquerda tira e devolve o pente
    const g = this.gun, fore = g.fore, m = g.mag!; let lx = fore.x, ly = fore.y, lz = fore.z; m.position.set(0, 0, 0);
    if (rl && w.shellReload) { const c = (p.t * 2.2) % 1, k = Math.sin(c * Math.PI); lx = -0.01; ly = -0.02 - k * 0.12; lz = -0.06 + k * 0.08; } else if (rl) {
      const o = smooth(clamp((rl - 0.14) / 0.2, 0, 1)) * (1 - smooth(clamp((rl - 0.46) / 0.2, 0, 1))), h = smooth(clamp(rl / 0.12, 0, 1)) * (1 - smooth(clamp((rl - 0.72) / 0.14, 0, 1)));
      m.position.set(-o * 0.05, -o * 0.27, o * 0.08); const mz = pistol ? 0.03 : -0.1, my = pistol ? -0.08 : -0.07; lx = lerp(lx, -0.05 * o, h); ly = lerp(ly, my - o * 0.27, h); lz = lerp(lz, mz + o * 0.08, h);
    }
    this.l.position.set(lx, ly, lz); this.l.visible = !small; this.r.visible = id !== 'c4'; if (pistol && !rl) { this.l.position.set(-0.012, -0.045, 0.004); this.l.rotation.set(0.25, 0, 0.5); } else this.l.rotation.set(0, 0, 0);
    const s = g.slide!, cyc = w.bolt || w.cls === 'shotgun' ? clamp((this.slideT - 0.28) / 0.62, 0, 1) : clamp(this.slideT / 0.075, 0, 1), trav = w.cls === 'shotgun' ? 0.08 : w.bolt ? 0.07 : pistol ? 0.035 : 0.03;
    s.position.z = w.id === 'delegado' ? 0 : Math.sin(cyc * Math.PI) * trav + (pistol && p.guns[1]?.mag === 0 ? 0.03 : 0); if (w.bolt) { const k = Math.sin(cyc * Math.PI); this.r.position.set(k * 0.03, k * 0.075, -k * 0.03); } else this.r.position.set(0, 0, 0);
    if (w.cls === 'shotgun') this.l.position.z += s.position.z;
    this.sun.intensity += (lerp(0.5, 3, lit) - this.sun.intensity) * e(8); this.hemi.intensity = lerp(1.55, 1.95, lit);
    this.rig.updateMatrixWorld(true); this.muzzle.copy(g.muzzle).applyMatrix4(g.root.matrixWorld);
    this.flashT -= dt; this.flash.visible = this.flashT > 0; this.flash.position.copy(this.muzzle); this.flash.rotation.set(this.rig.rotation.x, this.rig.rotation.y, Math.random() * 6); this.flash.scale.setScalar(0.8 + Math.random() * 0.6);
    this.rig.visible = p.alive && !(w.scope === 'full' && p.zoom > 0);
  }
}
