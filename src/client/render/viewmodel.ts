import * as THREE from 'three';
import { Kit } from './kit.ts';
import { studio } from './env.ts';
import { weaponModel, type WeaponModel } from './weapons.ts';
import { KnifeRig, gunHand } from './knives.ts';
import type { Pipeline } from './pipeline.ts';
import { settings as S } from '../settings.ts';
import { WEAPONS } from '../../shared/weapons.ts';
import { activeGun, activeId, type PlayerState } from '../../shared/player.ts';
import { angDiff, clamp, DEG, smooth, lerp } from '../../shared/math.ts';
import { U } from '../../shared/constants.ts';

type V3 = [number, number, number];
/** Mão direita no punho da arma, com o indicador no gatilho. */
const grip = (sleeve: number, cuff: number, side = 1): THREE.Group => gunHand(sleeve, cuff, side, [0.001 * side, -0.044, 0.012], [Math.PI / 2 - 0.2, 0, 0], [0.62, 0.12, 0.08, 0.06], 0.45, [0.13 * side, -0.26, 0.42]);
/** Mão esquerda por baixo do guarda-mão; `open` abre os dedos nos canos grossos. */
const support = (sleeve: number, cuff: number, open: number): THREE.Group => gunHand(sleeve, cuff, -1, [0.004, -0.002, 0], [0, 0.38, Math.PI / 2 + 0.12], [open, open, open, open + 0.04], 0.3, [-0.2, -0.27, 0.36]);

/** Sobe de 0 a 1 entre a e b e volta entre c e d. */
const hump = (t: number, a: number, b: number, c: number, d: number): number => smooth(clamp((t - a) / (b - a), 0, 1)) * (1 - smooth(clamp((t - c) / (d - c), 0, 1)));

/** Tamanho da arma e das mãos na tela. A faca encolhe em torno do ponto onde a mão fica. */
const SLIM = new Set(['ak47', 'm4a1s', 'm4a4']); // guarda-mão fino: a mão fecha mais
const SIZE = 0.9, GRIP: V3 = [0.1, -0.12, -0.36];
/** Balanço da arma do CS:GO, em unidades Source: cl_bobcycle, cl_bobup, cl_bobamt_vert, cl_bobamt_lat, cl_bob_lower_amt, cl_viewmodel_shift_*, cl_wpn_sway_*. */
const BOB = { cycle: 0.98, up: 0.5, vert: 0.25, lat: 0.4, lower: 21, left: 1.5, right: 0.75 }, SWAY = { lag: 0.1, scale: 1.6 };
/** Uma volta do balanço: `t` é o relógio, que anda mais devagar quando a velocidade cai. */
function wave(t: number, period: number): number { const c = (t % period) / period; return Math.sin(c < BOB.up ? (Math.PI * c) / BOB.up : Math.PI + (Math.PI * (c - BOB.up)) / (1 - BOB.up)); }
/** Mola de amortecimento crítico, exata em qualquer FPS: a posição e a velocidade nunca saltam. `w` é a rapidez. */
class Spring {
  x = 0; v = 0; w: number;
  constructor(w: number) { this.w = w; }
  to(target: number, dt: number): number { const d = this.x - target, j = (this.v + this.w * d) * dt, e = Math.exp(-this.w * dt); this.x = target + (d + j) * e; this.v = (this.v - this.w * j) * e; return this.x; }
  /** Empurrão que sozinho leva a mola até `peak`. */
  hit(peak: number): void { this.v += peak * this.w * Math.E; }
  set(x = 0): void { this.x = x; this.v = 0; }
}
/** Coice de uma pistola: graus que o cano sobe, recuo em metros, segundos para subir e para assentar, e quanto o punho torce (graus). */
interface Coice { up: number; back: number; rise: number; fall: number; twist: number }
const coice = (up: number, back: number, rise: number, fall: number, twist: number): Coice => ({ up, back, rise, fall, twist });
const COICE: Record<string, Coice> = {
  deagle: coice(31, 0.03, 0.05, 0.62, 6), r8: coice(27, 0.026, 0.05, 0.6, 5),
  usp: coice(10, 0.012, 0.03, 0.34, 2.4), p2000: coice(10.5, 0.012, 0.03, 0.34, 2.6), glock: coice(8.5, 0.011, 0.028, 0.3, 2.6), p250: coice(13, 0.014, 0.03, 0.36, 3), fiveseven: coice(9, 0.012, 0.028, 0.32, 2.2),
  dualies: coice(13, 0.014, 0.03, 0.34, 2.5), tec9: coice(9, 0.012, 0.026, 0.28, 2.4), cz75: coice(8, 0.011, 0.024, 0.26, 2.2), zeus: coice(5, 0.008, 0.04, 0.35, 1),
};
/** O estalo do coice: sobe rápido, fica um instante em cima, cai passando um pouco do ponto e assenta. Só mexe na arma da tela, nunca na mira. */
class Flip {
  private t = 9; private from = 0; private peak = 0; private side = 1; private c = COICE.usp; v = 0; w = 0;
  hit(c: Coice): void { this.c = c; this.from = this.v; this.peak = 1 + clamp(this.v, 0, 1) * 0.22; this.side = Math.random() < 0.7 ? 1 : -0.6; this.t = 0; }
  stop(): void { this.t = 9; this.v = this.w = 0; }
  step(dt: number): void {
    this.t += dt; const { rise, fall } = this.c, u = (this.t - rise) / fall;
    if (u < 0) this.v = lerp(this.from, this.peak, 1 - (1 - this.t / rise) ** 3); else this.v = u > 2.5 ? 0 : this.peak * Math.exp(-3.8 * u) * (Math.cos(4.6 * u) + (3.8 / 4.6) * Math.sin(4.6 * u));
    // balanço do punho para os lados, que morre junto com a volta
    this.w = this.t / fall > 3 ? 0 : this.side * this.peak * Math.sin((this.t / fall) * 7.5) * Math.exp((-this.t / fall) * 3.2);
  }
  /** Gira `o` em torno do punho, somando ao que ele já tem. */
  apply(o: THREE.Object3D): void {
    if (!this.v && !this.w) return; const { up, back, twist } = this.c, a = this.v * up * DEG, y = -0.075, z = 0.055, c = Math.cos(a), s = Math.sin(a);
    o.rotation.x += a; o.rotation.z += this.w * twist * DEG; o.rotation.y -= this.w * twist * 0.35 * DEG;
    o.position.x += this.w * twist * 0.0006; o.position.y += y - (y * c - z * s); o.position.z += z - (y * s + z * c) + this.v * back;
  }
}
/** Para onde o jogador aponta, em radianos e sem o recuo: como em viewmodel_recoil 0, a arma não sobe com a rajada. */
export interface View { yaw: number; pitch: number }

/** Arma e mãos em primeira pessoa: cena própria, sem atravessar paredes. */
/** Clarão pequeno da boca do cano: miolo claro e pontas curtas, que somem antes da borda. */
function muzzleStar(): THREE.CanvasTexture {
  const N = 64, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d')!, d = x.createImageData(N, N);
  for (let i = 0; i < N * N; i++) { const u = ((i % N) + 0.5) / N * 2 - 1, v = (Math.floor(i / N) + 0.5) / N * 2 - 1, r = Math.hypot(u, v), a = Math.atan2(v, u), R = 0.42 + 0.5 * Math.pow(Math.abs(Math.cos(a * 2.5)), 5) * (0.75 + 0.25 * Math.sin(a * 2 + 1)), k = Math.max(0, 1 - r / R); d.data.set([255, 150 + 105 * Math.min(1, k * 1.6), 60 + 195 * Math.min(1, k * k * 1.8), 255 * Math.min(1, k * 1.7)], i * 4); }
  x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class ViewModel {
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(50, 1, 0.01, 5);
  muzzle = new THREE.Vector3();
  private knife: KnifeRig; private held = new THREE.Group();
  private rig = new THREE.Group(); private flip = new THREE.Group(); private pivot = new THREE.Group();
  private keypad: THREE.Group;
  private r: THREE.Group; private l: THREE.Group; private r2: THREE.Group; private lw: THREE.Group; private ls: THREE.Group;
  private gun!: WeaponModel; private twin: WeaponModel | null = null; private id = '';
  private kick = 0; private roll = 0; private shots = 0; private slideT = 9; private bobT = 0; private bobV = 0; private shift = 0; private clock = 0; private trail: { t: number; yaw: number; pitch: number }[] = []; private ads = 0; private look = 99; private wasGround = true;
  private sun = new THREE.DirectionalLight(0xfff2dd, 2.6);
  private hemi = new THREE.HemisphereLight(0xdcebff, 0xa8987a, 1);
  private flash: THREE.Sprite; private flashT = 0; private star = 0.09;

  constructor(pipe: Pipeline, team: number) {
    const c = team ? [0x415771, 0x272f36] : [0xd4b78a, 0x674535];
    this.r = grip(c[0], c[1]); this.r2 = grip(c[0], c[1], -1); this.l = new THREE.Group(); this.lw = support(c[0], c[1], 0.4); this.ls = support(c[0], c[1], 0.24); this.l.add(this.lw, this.ls);
    // Indicador estendido. Ponta da luva a (-73,-62,33) mm do pulso nesta pose.
    this.keypad = gunHand(c[0], c[1], 1, [0.073, 0.13, -0.033], [0, Math.PI, 0.85], [1, 0.12, 0.12, 0.1], 0.18, [0.34, -0.08, 0.37]);
    this.rig.add(this.r, this.l, this.keypad); this.knife = new KnifeRig(c[0], c[1]); this.held.add(this.knife.root); this.flip.add(this.rig, this.held); this.pivot.add(this.flip); this.scene.add(this.pivot, this.sun, this.hemi); this.sun.position.set(-0.6, 1, 0.5); this.scene.environment = studio(pipe.renderer);
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: muzzleStar(), color: 0xffffff, transparent: true, depthWrite: false })); this.scene.add(this.flash); this.video();
  }
  /** O ajuste usa a escala do CS (campo horizontal em 4:3). */
  video(): void { this.cam.fov = (2 * Math.atan(Math.tan((S.vmFov * Math.PI) / 360) * 0.75) * 180) / Math.PI; this.flip.scale.x = S.leftHand ? -1 : 1; }
  /** Passa a mostrar a arma de outra pessoa, sem animação de saque. */
  swap(): void { this.id = ''; this.trail.length = 0; }
  /** Tecla F: vira a arma para olhar os dois lados. */
  inspect(): void { if (this.look > 3) this.look = 0; if (this.id === 'knife') this.knife.inspect(); }

  private equip(id: string, p: PlayerState): void {
    if (this.gun) this.rig.remove(this.gun.root);
    if (this.twin) { this.rig.remove(this.twin.root, this.r2); this.twin = null; }
    this.gun = weaponModel(id); this.rig.add(this.gun.root); this.id = id; this.shots = p.shots; this.kick = 0; this.kickS.set(); this.rollS.set(); this.coice.stop(); this.coice2.stop(); this.look = 99; if (id === 'knife') this.knife.equip(p.knife);
    if (id === 'dualies') { this.twin = weaponModel(id); this.rig.add(this.twin.root, this.r2); }
  }

  /** A arma persegue a câmera com 100 ms de atraso (CalcViewModelLag). */
  private follow(v: View, dt: number): void {
    this.clock += dt; const h = this.trail, at = this.clock - SWAY.lag; h.push({ t: this.clock, yaw: v.yaw, pitch: v.pitch }); while (h.length > 2 && h[1].t <= at) h.shift();
    const a = h[0], b = h[1] ?? a, k = b.t > a.t ? clamp((at - a.t) / (b.t - a.t), 0, 1) : 0, s = SWAY.scale * U;
    // o mouse chega aos solavancos; a mola tira o serrilhado e deixa a arma assentar quando ele para
    const y = this.swayX.to(angDiff(v.yaw, a.yaw + angDiff(b.yaw, a.yaw) * k), dt), q = this.swayY.to(v.pitch - lerp(a.pitch, b.pitch, k), dt);
    this.pivot.position.set(Math.sin(y) * Math.cos(q) * s, -Math.sin(q) * s, -(1 - Math.cos(y) * Math.cos(q)) * s);
  }

  /** `lead`: quanto o quadro está longe do último tick (negativo), para as animações correrem no tempo da tela e não em degraus de 1/64 s. */
  update(p: PlayerState, dt: number, speed: number, view: View, lit: number, lead = 0, plant = -1): void {
    this.follow(view, dt); const now = p.t + lead;
    const id = plant >= 0 ? 'c4' : activeId(p), w = WEAPONS[id], gunState = activeGun(p), bare = w.alt === 'silencer' && !!gunState?.alt;
    if (id !== this.id || (id === 'knife' && this.knife.id !== p.knife)) this.equip(id, p);
    if (p.shots !== this.shots) {
      this.shots = p.shots; this.look = 99;
      if (w.cls === 'knife') this.knife.attack(p.nextFire - p.t > 0.7);
      else if (w.cls !== 'nade') { this.kickS.hit(0.95); this.rollS.hit((Math.random() - 0.5) * 0.6); this.slideT = 0; if (COICE[id]) (this.twin && p.shots % 2 === 0 ? this.coice2 : this.coice).hit(COICE[id]); this.star = 0.105 + Math.random() * 0.035; this.flash.material.rotation = Math.random() * 6.3; this.flashT = (w.silenced && !bare) || w.cls === 'taser' ? 0 : 0.032; }
    }
    const e = (r: number) => 1 - Math.exp(-dt * r), pistol = w.cls === 'pistol' || w.cls === 'taser', pump = id === 'nova' || id === 'sawedoff' || id === 'mag7', dual = !!this.twin;
    const heavy = w.cls === 'sniper' || w.cls === 'heavy' ? (w.auto ? 0.8 : 1.7) : pistol ? 0.4 : 0.75;
    this.kick = Math.min(1.6, this.kickS.to(0, dt)); this.roll = this.rollS.to(0, dt); this.slideT += dt; this.look += dt;
    if (p.onGround && !this.wasGround) this.landS.hit(0.8); this.wasGround = p.onGround; const land = this.landS.to(0, dt), air = this.airS.to(p.onGround ? 0 : clamp(p.vel.y * 0.004, -0.02, 0.014), dt), crouch = this.crouchS.to(p.crouch, dt);
    // cl_bob: a velocidade do balanço muda no máximo 640 u/s por segundo, então ele entra e sai macio
    // no ar o ciclo continua, como no jogo original
    const vel = Math.min(320, speed / U); this.bobV += clamp(vel - this.bobV, -640 * dt, 640 * dt); this.bobT += dt * (this.bobV / 320);
    const bobA = this.bobS.to(this.bobV, dt), amt = 0.00625 * bobA * (S.vmBob / 100) * (1 - this.ads * 0.85), swing = (k: number, n: number) => { const x = amt * k; return clamp(x * 0.3 + x * 0.7 * wave(this.bobT, BOB.cycle * n), -7, 4); }, bv = swing(BOB.vert, 1), bl = swing(BOB.lat, 2);
    // correndo a arma desce e abre um pouco; agachada e parada, chega mais perto do centro
    const run = clamp(bobA / 250, 0, 1) * (S.vmBob / 100); this.shift = this.shiftS.to((run * BOB.right - crouch * (1 - run) * BOB.left) * 0.4, dt);
    this.ads += ((p.zoom > 0 && w.scope === 'optic' ? 1 : 0) - this.ads) * e(18);
    const a = this.ads, free = 1 - a;
    // silenciador trocando de estado: a animação dura o mesmo que a trava do jogo
    const dur = pistol ? 2.6 : 2; if (this.screwId === id && this.wasBare !== bare) this.screw = dur; else if (this.screwId !== id) this.screw = 0;
    this.screwId = id; this.wasBare = bare; this.screw = Math.max(0, this.screw - dt);
    const st = this.screw > 0 ? 1 - this.screw / dur : 0, tw = st ? hump(st, 0, 0.2, 0.82, 1) : 0;
    const draw = this.screw > 0 ? 0 : 1 - smooth(clamp(1 - (p.drawEnd - now) / Math.max(0.01, w.draw), 0, 1)), small = w.cls === 'knife' || w.cls === 'nade' || id === 'c4';
    const base: V3 = id==='c4' ? [0.04,-0.17,-0.39] : dual ? [0.0, -0.15, -0.46] : pistol ? [0.105, -0.148, -0.47] : small ? [0.13, -0.13, -0.34] : [0.105, -0.142, -0.36];
    base[1] -= this.gun.low; base[0] += S.vmX * 0.012; base[1] += (S.vmZ - 1) * 0.012; base[2] -= S.vmY * 0.014;
    const rl = p.reloadEnd > 0 ? (w.shellReload ? 0.5 : clamp(1 - (p.reloadEnd - now) / w.reload, 0, 1)) : 0, tilt = rl ? smooth(clamp(Math.min(rl / 0.15, (1 - rl) / 0.15), 0, 1)) : tw * 0.8;
    const ins = hump(this.look, 0, 0.45, 2.3, 2.8) * (rl || p.zoom ? 0 : 1), turn = this.look < 3 ? hump(this.look, 0.1, 0.6, 1.15, 1.6) - hump(this.look, 1.15, 1.6, 2.2, 2.7) : 0;
    this.rig.position.set(lerp(base[0], 0, a) + (bl * 0.8 + this.shift * free) * U - ins * 0.05, lerp(base[1], -this.gun.sight - 0.001, a) + (bv * 0.1 - (run * BOB.lower) / 40) * U * free - draw * 0.2 - land * 0.022 - air + tilt * 0.022 - crouch * 0.006 * (1 - a) + ins * 0.03, lerp(base[2], -0.25, a) - bv * 0.4 * U + this.kick * 0.028 * heavy * (1 - a * 0.4));
    this.rig.scale.setScalar(lerp(SIZE, 1, a)); // na mira óptica volta ao tamanho cheio, para a mira ficar alinhada
    this.rig.rotation.set(this.kick * 0.006 * heavy * (1 - a * 0.75) + bv * 0.4 * DEG - draw * 0.7 + tilt * 0.3 + ins * 0.12, -bl * 0.3 * DEG + free * 0.035 + turn * 0.75, this.roll * this.kick * 0.09 - bv * 0.5 * DEG + tilt * 0.42 + turn * 0.7);
    this.coice.step(dt); this.coice2.step(dt); if (!dual) this.coice.apply(this.rig);
    // a faca tem mãos e poses próprias; do resto usa só o balanço
    const kn = w.cls === 'knife' && id !== 'c4'; this.held.visible = kn && p.alive;
    if (kn) { this.held.scale.setScalar(SIZE); this.held.position.set((bl * 0.8 + this.shift) * U + S.vmX * 0.012 + GRIP[0] * (1 - SIZE), GRIP[1] * (1 - SIZE) + (bv * 0.1 - (run * BOB.lower) / 40) * U - land * 0.022 - air - crouch * 0.006 + (S.vmZ - 1) * 0.012, GRIP[2] * (1 - SIZE) - bv * 0.4 * U - S.vmY * 0.014); this.held.rotation.set(bv * 0.4 * DEG, -bl * 0.3 * DEG, -bv * 0.5 * DEG); this.knife.update(dt); }
    if (w.cls === 'nade' && (p.pin || p.throwAt)) { const q = p.throwAt ? clamp(1 - (p.throwAt - now) / 0.12, 0, 1) : 0, low = 1 - p.nadeStr; this.rig.rotation.x += (0.5 - q * 1.5) * (1 - low * 0.6); this.rig.position.z += 0.05 - q * 0.22; this.rig.position.y -= low * 0.05; }

    // recarga: a mão esquerda tira e devolve o pente e puxa o ferrolho no fim
    const g = this.gun, fore = g.fore, m = g.mag, bull = w.id === 'famas' || w.id === 'aug'; let lx = fore.x, ly = fore.y, lz = fore.z, rack = 0; m.position.set(0, 0, 0); m.rotation.set(0, 0, 0);
    if (rl && w.shellReload) { const c = (now * (1 / Math.max(0.3, w.reload))) % 1, k = Math.sin(c * Math.PI); lx = -0.01; ly = -0.02 - k * 0.12; lz = -0.06 + k * 0.08; }
    else if (rl) {
      const o = hump(rl, 0.14, 0.3, 0.42, 0.6), h = hump(rl, 0, 0.12, 0.62, 0.74); rack = pistol ? hump(rl, 0.78, 0.84, 0.86, 0.9) : hump(rl, 0.76, 0.83, 0.85, 0.9);
      if (id === 'p90') m.position.set(-o * 0.12, o * 0.2, o * 0.1); else if (id === 'r8') { m.position.set(-o * 0.045, -o * 0.01, 0); } else m.position.set(-o * 0.05, -o * 0.27, bull ? o * 0.14 : o * 0.05);
      const mz = pistol ? 0.03 : bull ? 0.1 : -0.1, my = id === 'p90' ? 0.07 : pistol ? -0.08 : -0.07; lx = lerp(lx, -0.05 * o, h); ly = lerp(ly, my + (id === 'p90' ? o * 0.2 : -o * 0.27), h); lz = lerp(lz, mz + o * 0.08, h);
      const reach = hump(rl, 0.7, 0.78, 0.88, 0.96); lx = lerp(lx, 0.01, reach); ly = lerp(ly, pistol ? 0.03 : 0.045, reach); lz = lerp(lz, (pistol ? 0.03 : 0.05) + rack * 0.05, reach);
    }
    // silenciador: gira, sai e volta
    g.sil.visible = st ? (bare ? st < 0.62 : st > 0.3) : !bare; g.sil.position.z = st ? -(bare ? smooth(clamp((st - 0.3) / 0.3, 0, 1)) : 1 - smooth(clamp((st - 0.3) / 0.3, 0, 1))) * 0.16 : 0; g.sil.rotation.z = st ? st * 14 : 0;
    if (tw) { lx = lerp(lx, 0, tw); ly = lerp(ly, g.bare.y - 0.01, tw); lz = lerp(lz, g.bare.z - 0.07 + g.sil.position.z, tw); }
    this.l.position.set(lx, ly, lz); this.ls.visible = SLIM.has(id); this.lw.visible = !this.ls.visible; this.l.visible = !small && !dual; this.r.visible = true;
    if (pistol && !rl && !tw) { this.l.position.set(-0.012, -0.045, 0.004); this.l.rotation.set(0.25, 0, 0.5); } else this.l.rotation.set(0, 0, 0);

    // ferrolho, telha e tambor
    const sl = g.slide, manual = w.bolt || pump, cyc = manual ? clamp((this.slideT - 0.28) / 0.62, 0, 1) : clamp(this.slideT / (id === 'deagle' ? 0.11 : 0.075), 0, 1), trav = pump ? 0.08 : w.bolt ? 0.07 : id === 'deagle' ? 0.044 : pistol ? 0.035 : 0.03, empty = pistol && gunState?.mag === 0 && !w.alt?.startsWith('fan') ? 0.03 : 0;
    const zs = id === 'r8' ? 0 : Math.max(Math.sin(cyc * Math.PI) * trav, empty * (rack || rl > 0.8 ? 0 : 1), rack * trav);
    const alt = this.shots % 2 === 1; sl.position.z = dual && !alt ? empty : zs; sl.rotation.z = 0;
    if (id === 'r8') { const c = p.cock ? clamp((now - p.cock) / 0.2, 0, 1) : 0; sl.position.set(0, -c * 0.006, c * 0.012); }
    if (w.bolt) { const k = Math.sin(cyc * Math.PI); this.r.position.set(k * 0.03, k * 0.075, -k * 0.03); } else this.r.position.set(0, 0, 0);
    this.keypad.visible = id === 'c4' && plant >= 0;
    if (id==='c4') {
      this.l.visible=this.r.visible=true;
      this.l.position.set(-0.082,-0.018,0.05);
      this.r.visible = !this.keypad.visible;
      this.r.position.set(0.107, 0.026, 0.045);
      this.rig.rotation.x += 0.42;
      if (this.keypad.visible) {
        const code = [6, 2, 7, 4, 1, 8, 5];
        const time = clamp((plant - 0.1) / 0.73, 0, 1) * code.length;
        const i = Math.min(Math.floor(time), code.length - 1), phase = time - i;
        const from = code[Math.max(0, i - 1)], to = code[i];
        const travel = smooth(clamp(phase * 2.5, 0, 1));
        const tap = Math.sin(Math.PI * clamp((phase - 0.4) / 0.6, 0, 1)) ** 2;
        const reach = smooth(clamp(Math.min(plant, 1 - plant) * 10, 0, 1));
        const x = -0.026 + 0.022 * lerp(from % 3, to % 3, travel);
        const z = -0.064 + 0.015 * lerp(Math.floor(from / 3), Math.floor(to / 3), travel);
        this.keypad.position.set(lerp(0.12, x, reach), 0.016 * (1 - tap), lerp(0.03, z, reach));
        this.rig.position.y += 0.025 * reach - 0.14 * smooth(clamp((plant - 0.86) / 0.14, 0, 1));
      }
    }
    if (pump) this.l.position.z += sl.position.z;
    if (this.twin) {
      const y = rl ? Math.sin(clamp(rl, 0, 1) * Math.PI) * -0.12 : 0; g.root.position.set(0.12, y, 0); this.r.position.set(0.12, y, 0); this.twin.root.position.set(-0.12, y, 0); this.r2.position.set(-0.12, y, 0);
      this.twin.slide.position.z = alt ? empty : zs; g.root.rotation.set(0, 0.03, 0); this.twin.root.rotation.set(0, -0.03, 0); g.mag.position.set(0, 0, 0);
      this.r.rotation.set(0, 0, 0); this.r2.rotation.set(0, 0, 0); this.coice.apply(g.root); this.coice.apply(this.r); this.coice2.apply(this.twin.root); this.coice2.apply(this.r2);
    }

    this.sun.intensity += (lerp(0.35, 2.6, lit) - this.sun.intensity) * e(8); this.hemi.intensity = lerp(0.7, 1, lit); this.scene.environmentIntensity = lerp(0.55, 0.95, lit);
    this.pivot.updateMatrixWorld(true); const from = this.twin && !alt ? this.twin : g; this.muzzle.copy(bare ? from.bare : from.muzzle).applyMatrix4(from.root.matrixWorld);
    this.flash.visible = this.flashT > 0; this.flashT -= dt; this.flash.position.copy(this.muzzle); if (this.flash.visible) this.flash.scale.setScalar(this.star * (a > 0.5 ? 0.6 : 1));
    this.rig.visible = p.alive && !kn && !(w.scope === 'full' && p.zoom > 0) && this.ads < 0.6;
  }
  private coice = new Flip(); private coice2 = new Flip();
  private swayX = new Spring(60); private swayY = new Spring(60); private kickS = new Spring(38); private rollS = new Spring(24); private landS = new Spring(12); private airS = new Spring(16); private crouchS = new Spring(22); private bobS = new Spring(16); private shiftS = new Spring(12);
  private screw = 0; private screwId = ''; private wasBare = false;
}
