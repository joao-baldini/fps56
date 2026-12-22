import { rival } from '../shared/modes.ts';
import { Kit } from './render/kit.ts';
import { StairCamera } from './stairCamera.ts';
import * as THREE from 'three';
import { Btn, DT, RUN_SPEED, VIEW_TRACK } from '../shared/constants.ts';
import { angDiff, clamp, DEG, dirFrom, lerp, lerpAngle, len2d, mad, normalize, v3, type Vec3 } from '../shared/math.ts';
import { traceBullet } from '../shared/combat.ts';
import { C4_SLOT, activeWeapon, eyeHeight, type Cmd, type PlayerState } from '../shared/player.ts';
import { NADES, WEAPONS } from '../shared/weapons.ts';
import { MATS } from '../shared/materials.ts';
import type { ClientAction, GameEvent, Snapshot } from '../shared/protocol.ts';
import { applyVideo, buildWorld, lights } from './render/world.ts';
import { Doors } from './render/doors.ts';
import { Character } from './render/character.ts';
import { ViewModel } from './render/viewmodel.ts';
import { Effects } from './render/effects.ts';
import { weaponModel } from './render/weapons.ts';
import type { Pipeline } from './render/pipeline.ts';
import { Hud } from './ui/hud.ts';
import { settings } from './settings.ts';
import { actionOf, btnOf } from './binds.ts';
import { Eyes } from './eyes.ts';
import { sound } from './audio.ts';
import { LocalSession, type Session } from './session.ts';
import { Trainer } from './trainer.ts';

const FOV = 73.74;
/** Acima desta velocidade (m/s) o passo faz barulho. */
const LOUD = RUN_SPEED * 0.54;
interface Puppet { c: Character; shots: number; kick: number; deadT: number; deadDir: number; stride: number }

/** Entrada, câmera e desenho de uma partida; quem simula é a `Session`. */
export class Game {
  cam = new THREE.PerspectiveCamera(FOV, 1, 0.05, 220); scene = new THREE.Scene();
  yaw = 0; pitch = 0; held = 0; paused = true; /** Placar aberto: o minimapa vira o mapa completo. */ board = false; done = false;
  /** Inimigos à vista agora e o nome de quem está sob a mira. */
  seen = new Set<number>(); aim: { name: string; team: number } | null = null; train: Trainer | null = null;
  /** Morto na rodada: companheiro assistido, pelos olhos dele ou de fora (`chase`). */
  watch = -1; focus: Vec3 = v3(); eyes: Eyes | null = null; private chase = false; private lostT = 0; private deadT = 0;
  readonly s: Session; readonly icons: Record<string, string>;
  private pipe: Pipeline; private vm: ViewModel; private uniforms: ViewModel[] = []; private fx = new Effects(); private hud: Hud; private pup = new Map<number, Puppet>(); private sun: THREE.DirectionalLight;
  private acc = 0; private seq = 0; private sel = ''; private tap = 0; private down = new Set<string>(); private pulse = 0; private sent = 0; private px = 0; private py = 0; private stride = 0; private killer = -1; private lit = 1; private beep = 0; private shake = 0;
  private stairs = new StairCamera();
  private drops = new Map<number, THREE.Object3D>(); private nades = new Map<number, THREE.Object3D>(); private bomb: THREE.Object3D;
  private onEvent: (e: GameEvent) => void;

  private doors: Doors;
  constructor(pipe: Pipeline, s: Session, icons: Record<string, string>, hudEl: HTMLElement, onEvent: (e: GameEvent) => void, changed: (k: string) => void = () => {}) {
    this.pipe = pipe; this.s = s; this.icons = icons; this.onEvent = onEvent;
    this.sun = lights(this.scene, s.map);
    this.bomb = weaponModel('c4').root; this.bomb.visible = false;
    this.doors = new Doors(s.map); this.scene.add(buildWorld(s.map, s.world), this.doors.root, this.fx.root, this.bomb);
    const side = s.mode.bomb ? s.snap.m.sides[this.me.team] : this.me.team;
    this.vm = this.uniforms[side] = new ViewModel(pipe,side); this.hud = new Hud(this, hudEl);
    if (s.mode.train && s instanceof LocalSession) { this.train = new Trainer(s, (k) => { if (k === 'knife') this.act({ a: 'knife', item: settings.knife }); changed(k); }); this.scene.add(this.train.root); }
    this.yaw = this.me.yaw; this.act({ a: 'knife', item: settings.knife });
  }
  get me(): PlayerState { return this.s.me; }
  get snap(): Snapshot { return this.s.snap; }
  /** Vendo por dentro dos olhos de alguém, os seus ou os do companheiro. */
  get inside(): boolean { return this.me.alive || (!!this.eyes && !this.chase); }
  /** De quem são a arma, a mira e a vida na tela: suas ou de quem você assiste. */
  get view(): PlayerState { return this.eyes?.p ?? this.me; }
  act(a: ClientAction): void { this.s.act(a); this.events(); }
  /** Reaplica ajustes de vídeo sem recomeçar a partida. */
  video(): void { applyVideo(this.scene, this.sun); this.vm.video(); }

  note(t: string, sub = ''): void { this.hud.say(t, sub, 3); }
  /** No treino, clique ou E sobre um botão da parede mexe nele em vez de atirar. */
  private press(): boolean { return !!this.train?.press(this.cam.position, this.cam.getWorldDirection(new THREE.Vector3())); }

  /** Tecla, botão do mouse ou roda (`once`: aperta e solta na hora). As ações vêm dos ajustes. */
  input(code: string, down: boolean, once = false): void {
    if (!down) { if (this.down.delete(code)) { this.held = 0; for (const c of this.down) this.held |= btnOf(actionOf(c)); } return; }
    const a = actionOf(code), b = btnOf(a); if (!a) return;
    if ((a === 'fire' || a === 'alt') && !this.me.alive && this.watch >= 0) { this.follow(a === 'alt' ? -1 : 1); return; }
    if (a === 'jump' && !this.me.alive && this.watch >= 0) { this.chase = !this.chase; this.pitch = -0.12; return; }
    if ((a === 'fire' || a === 'use') && this.press()) return;
    if (b) { if (once) this.pulse |= b; else { this.down.add(code); this.held |= b; this.tap |= b; } return; }
    if (/^slot\d$/.test(a)) this.sel = a[4];
    else if (a === 'he' || a === 'flash' || a === 'smoke' || a === 'decoy') this.sel = a;
    else if (a === 'burn') this.sel = this.me.nades.inc ? 'inc' : 'molotov';
    else if (a === 'last') this.sel = 'last';
    else if (a === 'next' || a === 'prev') this.cycle(a === 'next' ? 1 : -1);
    else if (a === 'noclip' && this.s.mode.practice) this.sel = 'noclip';
    else if (a === 'inspect') this.vm.inspect();
    else if (a === 'drop') {
      // A ação confiável pode chegar antes do comando de seleção do convidado.
      const bomb = this.me.bomb && (this.sel === '5' || this.me.slot === C4_SLOT);
      if (bomb) this.sel = '';
      this.act({ a: bomb ? 'dropC4' : 'drop' });
    }
    else if (a === 'ready') this.act({ a: 'ready' });
  }
  /** Próximo companheiro vivo para assistir. */
  private follow(d: number): void { const l = this.snap.players.filter((o) => o.alive && o.id !== this.me.id && !rival(this.s.mode, o, this.me)); if (!l.length) { this.watch = -1; return; } const i = l.findIndex((o) => o.id === this.watch), o = l[(i + d + l.length) % l.length]; this.watch = o.id; this.yaw = o.yaw; this.pitch = -0.12; }
  private cycle(d: number): void {
    const p = this.me, o = [p.guns[0] ? '1' : '', p.guns[1] ? '2' : '', '3', ...NADES.filter((n) => p.nades[n]), p.bomb ? '5' : ''].filter(Boolean), i = o.indexOf(p.slot === C4_SLOT ? '5' : p.slot === 4 ? p.nade : p.slot === 5 ? '3' : String(p.slot));
    this.sel = o[(i + d + o.length) % o.length];
  }
  look(mx: number, my: number): void {
    if (this.eyes && !this.chase) return; const z = this.me.zoom ? settings.zoomSens / (activeWeapon(this.me).zoom?.[this.me.zoom - 1] ?? 1) : 1, k = 0.022 * DEG * settings.sens * z;
    this.yaw -= mx * k; this.pitch = clamp(this.pitch - my * k, -1.55, 1.55);
  }
  releaseAll(): void { this.held = this.tap = this.pulse = 0; this.down.clear(); }

  private step(): void {
    // cada giro da roda precisa de um aperto novo: espera a tecla aparecer solta por um tick
    const q = this.pulse & ~this.sent, b = this.held | this.tap | q; this.pulse &= ~(q | this.held); this.sent = b;
    const c: Cmd = { seq: ++this.seq, b, yaw: this.yaw, pitch: this.pitch, sel: this.sel, rt: this.s.rt };
    this.tap = 0; this.sel = ''; this.s.step(c); this.events();
  }
  /** Avança a simulação; roda também com a aba escondida quando a partida é online. */
  pump(dt: number): void {
    if (!this.paused || this.s.online) { this.acc += Math.min(dt, 0.25); while (this.acc >= DT) { this.acc -= DT; this.step(); } }
    this.s.advance(dt, clamp(this.acc / DT, 0, 1)); this.events();
  }
  private muffled(p: Vec3): boolean { const c = this.cam.position; return !this.s.world.clear(v3(c.x, c.y, c.z), v3(p.x, p.y + 0.4, p.z)); }

  private events(): void { for (const e of this.s.drain()) this.event(e); }
  private event(e: GameEvent): void {
    const me = this.me.id, pos = (id: number): Vec3 | undefined => (id === me ? undefined : this.snap.players.find((p) => p.id === id)?.pos);
    this.hud?.event(e); this.train?.event(e); this.onEvent(e);
    switch (e.k) {
      case 'shot': {
        const w = WEAPONS[e.w]; if (!w) break;
        const own = e.p === me || (this.inside && e.p === this.view.id), quiet = e.p === me ? !!w.silenced && !this.gunAlt() : e.quiet;
        const from = own ? this.muzzleWorld() : this.pup.get(e.p)?.c.muzzle.clone() ?? new THREE.Vector3(e.o.x, e.o.y, e.o.z);
        sound.shot(w, quiet, own ? undefined : e.o, !own && this.muffled(e.o));
        if (w.cls === 'taser') { this.fx.zap(from, e.d[0], w.range); break; }
        if (!quiet && !own) this.fx.flash(from);
        const tg = this.snap.players.filter((p) => p.id !== e.p && p.alive).map((p) => ({ id: p.id, pose: p }));
        for (const d of e.d) { const r = traceBullet(this.s.world, e.o, d, w, tg); for (const i of r.impacts) this.fx.impact(i.pos, i.normal, i.mat); if (!quiet) this.fx.tracer(from, r.end); }
        if (own && w.bolt) sound.click('bolt', undefined, 0.45); if (own && (w.id === 'nova' || w.id === 'sawedoff' || w.id === 'mag7')) sound.click('pump', undefined, 0.32);
        break;
      }
      case 'hit': if (e.v !== me) this.fx.blood(e.pos, e.hs); if (e.a === me || e.v === me) sound.tone(e.hs ? 'head' : 'hit'); break;
      case 'kill': {
        const p = this.pup.get(e.v), q = this.snap.players.find((x) => x.id === e.v);
        if (p && q) { p.deadT = 0; p.deadDir = Math.cos(q.yaw - Math.atan2(-e.dir.x, -e.dir.z)) > 0 ? -1 : 1; }
        if (e.v === me) this.killer = e.a; else if (e.a === me) sound.tone('kill');
        break;
      }
      case 'boom':
        this.fx.boom(e.kind, e.pos); sound.boom(e.kind, e.pos);
        if (e.kind === 'he' || e.kind === 'bomb') this.shake = e.kind === 'bomb' ? 1 : Math.max(0, 0.5 - Math.hypot(e.pos.x - this.me.pos.x, e.pos.z - this.me.pos.z) / 30);
        break;
      case 'decoy': if (WEAPONS[e.w]) sound.shot(WEAPONS[e.w], false, e.pos, this.muffled(e.pos)); break;
      case 'bounce': sound.click('bounce', e.pos); break;
      case 'door': sound.door(e.open, e.pos); break;
      case 'reload': { const o = pos(e.p), w = e.p === me ? activeWeapon(this.me) : null; if (w?.shellReload) sound.click('shell', o, 0.2); else { sound.click('mag', o, 0.35); sound.click('mag', o, Math.max(0.9, (w?.reload ?? 2.2) * 0.55)); sound.click('bolt', o, Math.max(1.3, (w?.reload ?? 2.2) * 0.82)); } break; }
      case 'alt': { const w = e.p === me ? activeWeapon(this.me) : null; sound.click(w?.alt === 'silencer' ? 'screw' : 'dry', pos(e.p)); if (w?.alt === 'silencer') sound.click('mag', undefined, 1.5); break; }
      case 'dry': if (e.p === me) sound.click('dry'); break;
      case 'throw': sound.click('pin', pos(e.p)); break;
      case 'knife': this.pup.get(e.p)?.c.stab(e.heavy); if (e.hit === 2) this.fx.impact(e.pos, v3(0, 1, 0), 'metal'); sound.click(e.hit === 1 ? 'stab' : e.hit ? 'mag' : 'swing', e.p === me ? undefined : e.pos); break;
      case 'spawn': if (e.p === me) { this.yaw = e.yaw; this.pitch = 0; this.killer = -1; this.s.prevMe = this.me; } break;
      case 'phase': if (e.phase === 'freeze') this.fx.clear(); if (e.phase === 'live') sound.tone('go'); break;
      case 'planting': sound.plant(pos(e.p)); break;
      case 'defusing': sound.device(this.snap.m.bomb.pos, 'defuse'); break;
      case 'planted': this.beep = 0.35; sound.tone('plant', e.pos); break;
      case 'round': case 'over': sound.tone(e.winner === (this.s.mode.ffa ? this.me.id : this.me.team) ? 'win' : 'lose'); break;
    }
  }
  private gunAlt(): boolean { const p = this.me; return !!(p.slot === 1 ? p.guns[0] : p.slot === 2 ? p.guns[1] : null)?.alt; }
  /** Boca do cano da primeira pessoa levada para a cena do mundo. */
  private muzzleWorld(): THREE.Vector3 { const m = this.vm.muzzle.clone(); m.x *= 0.9; m.y *= 0.9; return m.applyMatrix4(this.cam.matrixWorld); }

  frame(dt: number): void {
    dt = Math.min(dt, 0.1); this.pump(dt);
    const S = this.s, s = S.snap, a = clamp(this.acc / DT, 0, 1), p = S.me, q = S.prevMe, m = s.m, sp = len2d(p.vel);
    const teleported = Math.hypot(p.pos.x - q.pos.x, p.pos.z - q.pos.z) > 1.5;
    const jump = teleported ? 1 : a, P = v3(lerp(q.pos.x, p.pos.x, jump) + S.off.x, lerp(q.pos.y, p.pos.y, jump) + S.off.y, lerp(q.pos.z, p.pos.z, jump) + S.off.z);
    const e = 1 - Math.exp(-dt * 26); const E = this.inside ? this.eyes?.p : undefined; this.px += ((E ? E.px : lerp(q.px, p.px, a)) * VIEW_TRACK - this.px) * e; this.py += ((E ? E.py : lerp(q.py, p.py, a)) * VIEW_TRACK - this.py) * e; this.shake *= Math.exp(-dt * 4);
    this.focus = p.pos; if (p.alive || !S.mode.rounds || m.phase === 'over') { this.watch = -1; this.deadT = this.lostT = 0; } else if ((this.deadT += dt) > 2.5) { if (s.players.some((o) => o.id === this.watch && o.alive)) this.lostT = 0; else if (this.watch < 0 || (this.lostT += dt) > 1.5) this.follow(1); }
    this.spectate(dt); const v = this.view; if (this.eyes) this.focus = v.pos;
    const floorY = S.map.shell
      ? this.stairs.height(P.y, p.alive && q.alive && p.onGround && q.onGround && !teleported, dt)
      : P.y;
    const mate = this.watch >= 0 ? this.pup.get(this.watch)?.c.root.position : undefined;
    if (this.eyes && !this.chase) {
      this.cam.position.set(v.pos.x, v.pos.y + eyeHeight(v), v.pos.z); this.cam.rotation.set(this.pitch + this.py * DEG + (Math.random() - 0.5) * this.shake * 0.05, this.yaw - this.px * DEG, 0, 'YXZ');
    } else if (!p.alive && mate) {
      const f = dirFrom(this.yaw, this.pitch), o = v3(mate.x, mate.y + 1.55, mate.z); this.focus = o; const c = S.world.sweep(o, mad(o, f, -2.2), 0.15, 0.15, 0.15, false).pos;
      this.cam.position.set(c.x, c.y, c.z); this.cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    } else if (p.alive) {
      this.cam.position.set(P.x, floorY + lerp(eyeHeight(q), eyeHeight(p), a), P.z);
      this.cam.rotation.set(this.pitch + this.py * DEG + (Math.random() - 0.5) * this.shake * 0.05, this.yaw - this.px * DEG, 0, 'YXZ');
    } else {
      const k = s.players.find((o) => o.id === this.killer), f = dirFrom(this.yaw, -0.3), o = v3(p.pos.x, p.pos.y + 1.5, p.pos.z), back = S.world.sweep(o, mad(o, f, -2.4), 0.2, 0.2, 0.2, false).pos;
      this.cam.position.lerp(new THREE.Vector3(back.x, back.y, back.z), 1 - Math.exp(-dt * 5));
      if (k && k.id !== p.id) { const t = Math.atan2(-(k.pos.x - this.cam.position.x), -(k.pos.z - this.cam.position.z)); this.yaw += angDiff(t, this.yaw) * (1 - Math.exp(-dt * 4)); }
      this.cam.rotation.set(-0.22, this.yaw, 0, 'YXZ');
    }
    const w = activeWeapon(v), z = this.inside && v.zoom ? w.zoom?.[v.zoom - 1] ?? 1 : 1, fov = (2 * Math.atan(Math.tan((FOV * DEG) / 2) / z)) / DEG;
    this.cam.fov += (fov - this.cam.fov) * (1 - Math.exp(-dt * (w.scope === 'full' ? 60 : 22))); this.cam.aspect = this.pipe.aspect; this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld(true);
    const eye = v3(this.cam.position.x, this.cam.position.y, this.cam.position.z); sound.listener(eye, dirFrom(this.yaw, this.pitch));

    this.puppets(dt, eye);
    const res = this.train?.update(this.cam.position, this.cam.getWorldDirection(new THREE.Vector3())); if (res) { this.note(`${res.kills} eliminações em 60 segundos`, res.record ? 'Novo recorde' : `Recorde: ${res.best}`); sound.tone('win'); }
    if (p.alive && p.onGround && sp > LOUD && !this.paused) { this.stride += sp * dt; if (this.stride > 1.9) { this.stride = 0; this.foot(p.pos, false); } }
    this.objects(dt);

    this.fx.setZones(s.zones, m.time); this.fx.update(dt);
    const d = normalize(S.map.theme.sunDir); this.lit += ((S.world.clear(eye, mad(eye, d, 40)) ? 1 : 0) - this.lit) * (1 - Math.exp(-dt * 8));
    const side = S.mode.bomb ? m.sides[p.team] : p.team;
    if (this.vm !== this.uniforms[side]) {
      this.vm = this.uniforms[side] ??= new ViewModel(this.pipe,side);
      this.vm.video();
    }
    const act = m.act;
    const plant = act?.type === 'plant' && act.pid === v.id && v.alive && v.using && v.bomb && v.onGround && S.siteAt(v.pos)
      ? clamp((m.time - act.start) / (act.end - act.start), 0, 1) : -1;
    this.vm.update(v, dt, v.noclip ? 0 : len2d(v.vel), { yaw: this.yaw, pitch: this.pitch }, this.lit, this.eyes ? 0 : (a - 1) * DT, plant);
    const show = this.inside && m.phase !== 'over'; if (show) { this.vm.cam.aspect = this.cam.aspect; this.vm.cam.updateProjectionMatrix(); }
    this.pipe.render(this.scene, this.cam, show ? this.vm : null); this.hud.update(dt);
  }

  /** Entra e sai dos olhos do companheiro e acompanha a mira dele. */
  private spectate(dt: number): void {
    const S = this.s, o = this.watch >= 0 ? S.to.players.find((x) => x.id === this.watch && x.alive) : undefined, had = this.eyes;
    if (!o) this.eyes = null; else { if (had?.p.id !== o.id) this.eyes = new Eyes(o); this.eyes!.update(S.from.players.find((x) => x.id === o.id) ?? o, o, S.frac, dt); if (!this.chase) { this.yaw = this.eyes!.yaw; this.pitch = this.eyes!.pitch; } }
    if (this.eyes !== had) { this.vm.swap(); if (had && !this.eyes) this.pitch = -0.12; }
  }
  /** Outros jogadores (e o próprio corpo, depois de morto). */
  private puppets(dt: number, eye: Vec3): void {
    const S = this.s, me = this.me, a = S.frac, m = S.snap.m, f = dirFrom(this.yaw, this.pitch); this.seen.clear(); this.aim = null;
    for (const [i, u] of this.pup) if (!S.to.players.some((o) => o.id === i)) { this.scene.remove(u.c.root); this.pup.delete(i); }
   
    for (const o of S.to.players) {
      let u = this.pup.get(o.id);
      const uniform = S.mode.bomb ? m.sides[o.team] : o.team;
      if (u && u.c.side !== uniform) { this.scene.remove(u.c.root); u = undefined; }
      if (!u) { u = { c: new Character(uniform), shots: o.shots, kick: 0, deadT: 9, deadDir: 1, stride: 0 }; this.pup.set(o.id, u); this.scene.add(u.c.root); }
      const l = S.from.players.find((x) => x.id === o.id) ?? o, tp = Math.hypot(o.pos.x - l.pos.x, o.pos.z - l.pos.z) > 1.5 ? 1 : a;
      if (o.shots !== u.shots) { u.shots = o.shots; u.kick = 1; } u.kick *= Math.exp(-dt * 15); u.deadT += dt;
      u.c.root.visible = o.id === this.eyes?.p.id ? this.chase : o.id !== me.id || (!me.alive && m.phase !== 'freeze');
      const at = v3(lerp(l.pos.x, o.pos.x, tp), lerp(l.pos.y, o.pos.y, tp), lerp(l.pos.z, o.pos.z, tp)); u.c.root.position.set(at.x, at.y, at.z);
      const v = len2d(o.vel), n = v > 0.1 ? normalize(v3(o.vel.x, 0, o.vel.z)) : v3(), cy = Math.cos(o.yaw), sy = Math.sin(o.yaw);
      if (u.c.root.visible) u.c.update({ yaw: lerpAngle(l.yaw, o.yaw, a), pitch: lerp(l.pitch, o.pitch, a), crouch: lerp(l.crouch, o.crouch, a), speed: v, moveX: n.x * cy - n.z * sy, moveZ: -n.x * sy - n.z * cy, ground: o.ground, blinded:o.blinded, weapon: o.bomb && o.using ? 'c4' : o.w, knife: o.knife, alt: o.alt, reloading: o.reloading, kick: u.kick, alive: o.alive, deadT: u.deadT, deadDir: u.deadDir }, dt);
      if (o.id === me.id || !o.alive) continue;
      if (o.ground && v > LOUD) { u.stride += v * dt; if (u.stride > 1.9 && !(this.paused && !S.online)) { u.stride = 0; this.foot(at, true); } }
      const h = v3(at.x, at.y + 1.4, at.z), d = normalize(v3(h.x - eye.x, h.y - eye.y, h.z - eye.z));
      const dot = d.x * f.x + d.y * f.y + d.z * f.z; if (o.id === this.eyes?.p.id || !this.view.alive || dot < 0.6 || (!rival(S.mode, o, me) && dot < 0.99) || !S.world.clear(eye, h) || S.smoked(eye, h)) continue;
      if (rival(S.mode, o, me)) this.seen.add(o.id);
      // nome de quem está sob a mira: distância lateral menor que a largura do corpo
      const R = Math.hypot(at.x - eye.x, at.z - eye.z), fh = Math.hypot(f.x, f.z), side = Math.abs((at.x - eye.x) * f.z - (at.z - eye.z) * f.x) / (fh || 1), y = eye.y + (f.y / (fh || 1)) * R; if (!this.train && side < 0.35 && y > at.y && y < at.y + 1.85) this.aim = { name: o.name, team: o.team };
    }
  }
  /** Armas no chão, granadas no ar e a bomba. */
  private objects(dt: number): void {
    const { to } = this.s, b = this.snap.m.bomb, time = this.snap.m.time;
    const sync = <T extends { id: number; pos: Vec3 }>(list: T[], pool: Map<number, THREE.Object3D>, make: (t: T) => THREE.Object3D, move: (t: T, o: THREE.Object3D) => void) => {
      for (const t of list) { let o = pool.get(t.id); if (!o) { o = make(t); pool.set(t.id, o); this.scene.add(o); } move(t, o); }
      for (const [i, o] of pool) if (!list.some((t) => t.id === i)) { this.scene.remove(o); pool.delete(i); }
    };
    sync(to.drops, this.drops, (d) => {
      if (d.kit) return new Kit()
        .box(.32,.11,.22,[0,.055,0],0x29465c,'poly')
        .box(.26,.012,.045,[0,.115,0],0xe4bd62,'poly')
        .box(.04,.012,.18,[0,.116,0],0xe4bd62,'poly').build();
      const g = weaponModel(d.gun?.id ?? 'c4', true); g.sil.visible = !d.gun?.alt; return g.root; }, (d, o) => { o.position.set(d.pos.x, d.pos.y + 0.03, d.pos.z); o.rotation.set(0, d.yaw, d.gun ? Math.PI / 2 : 0); });
    sync(to.nades, this.nades, (n) => weaponModel(n.kind).root, (n, o) => {
      const l = this.s.from.nades.find((x) => x.id === n.id) ?? n, k = this.s.frac, sp = Math.hypot(n.vel.x, n.vel.y, n.vel.z);
      o.position.set(lerp(l.pos.x, n.pos.x, k), lerp(l.pos.y, n.pos.y, k), lerp(l.pos.z, n.pos.z, k)); o.rotation.x += dt * Math.min(9, sp * 1.4); o.rotation.z += dt * Math.min(5, sp);
    });
    this.fx.setDecoys(to.decoys); if (this.doors.update(this.snap.m.doors, dt)) this.sun.shadow.needsUpdate = true;
    this.bomb.visible = b.state === 'planted' || b.state === 'defused'; this.bomb.position.set(b.pos.x, b.pos.y, b.pos.z);
    if (b.state === 'planted' && !(this.paused && !this.s.online)) { this.beep -= dt; if (this.beep <= 0) { this.beep = clamp((b.end - time) / 26, 0.11, 1); sound.device(b.pos, b.end-time < 5 ? 'urgent' : 'pulse'); } }
  }
  private foot(at: Vec3, far: boolean): void {
    const h = this.s.world.ray(v3(at.x, at.y + 0.3, at.z), v3(0, -1, 0), 1)[0], m = h ? MATS[h.brush.mat].step : 'stone';
    sound.step(m, far ? at : undefined, far && this.muffled(v3(at.x, at.y + 1, at.z)), this.s.map.id === 'mirage');
  }
  dispose(): void {
    this.done = true; this.s.leave(); this.train?.dispose();
    this.scene.traverse((o) => { if (o.userData.mat) (o as THREE.Mesh).geometry.dispose(); }); this.sun.shadow.map?.dispose();
  }
}
