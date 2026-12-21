import * as THREE from 'three';
import { Btn, DT, VIEW_TRACK } from '../shared/constants.ts';
import { angDiff, clamp, DEG, dirFrom, lerp, lerpAngle, len2d, mad, normalize, v3, type Vec3 } from '../shared/math.ts';
import { traceBullet } from '../shared/combat.ts';
import { activeWeapon, eyeHeight, type Cmd, type PlayerState } from '../shared/player.ts';
import { WEAPONS } from '../shared/weapons.ts';
import { MATS } from '../shared/materials.ts';
import { World } from '../shared/world.ts';
import { Nav } from '../shared/nav.ts';
import { Match, type Client } from '../shared/match.ts';
import { Bot, botName, type Difficulty } from '../shared/bot.ts';
import type { ModeId } from '../shared/modes.ts';
import type { GameMap } from '../shared/maps/builder.ts';
import type { ClientAction, GameEvent, Snapshot } from '../shared/protocol.ts';
import { buildWorld, lights } from './render/world.ts';
import { Character } from './render/character.ts';
import { ViewModel } from './render/viewmodel.ts';
import { Effects } from './render/effects.ts';
import { weaponModel } from './render/weapons.ts';
import { Hud } from './ui/hud.ts';
import { settings } from './settings.ts';
import { sound } from './audio.ts';

const FOV = 73.74;
const KEYS: Record<string, number> = { KeyW: Btn.FWD, KeyS: Btn.BACK, KeyA: Btn.LEFT, KeyD: Btn.RIGHT, Space: Btn.JUMP, ControlLeft: Btn.CROUCH, KeyC: Btn.CROUCH, ShiftLeft: Btn.WALK, KeyR: Btn.RELOAD, KeyE: Btn.USE };
interface Puppet { c: Character; shots: number; kick: number; deadT: number; deadDir: number; stride: number }

/** Partida local: roda a simulação autoritativa no próprio navegador e desenha os snapshots. */
export class Game {
  map: GameMap; world: World; match: Match; snap: Snapshot; prev: Snapshot; cam = new THREE.PerspectiveCamera(FOV, 1, 0.05, 220); scene = new THREE.Scene();
  yaw = 0; pitch = 0; held = 0; paused = true; done = false; foeSeen = false; icons: Record<string, string>;
  private rd: THREE.WebGLRenderer; private vm: ViewModel; private fx = new Effects(); private hud: Hud; private self: Client; private pup = new Map<number, Puppet>(); private sun: THREE.DirectionalLight;
  private acc = 0; private seq = 0; private sel = ''; private tap = 0; private dx = 0; private dy = 0; private px = 0; private py = 0; private stride = 0; private killer = -1; private lit = 1; private beep = 0; private drops = new Map<number, THREE.Object3D>(); private nades = new Map<number, THREE.Object3D>(); private bomb: THREE.Object3D; private shake = 0;
  private onEvent: (e: GameEvent) => void;

  constructor(rd: THREE.WebGLRenderer, map: GameMap, mode: ModeId, diff: Difficulty, icons: Record<string, string>, hudEl: HTMLElement, onEvent: (e: GameEvent) => void) {
    this.rd = rd; this.map = map; this.icons = icons; this.onEvent = onEvent; this.world = new World(map.solids); const nav = new Nav(this.world, map), seed = (Math.random() * 1e9) | 0;
    this.match = new Match({ map, mode, world: this.world, seed }); this.self = this.match.addPlayer(settings.name.slice(0, 16) || 'Você', 0); this.match.addPlayer(botName(), 1, new Bot(nav, diff, seed));
    this.snap = this.prev = this.shotOf(); this.sun = lights(this.scene, map, settings.quality !== 'baixa'); this.sun.shadow.autoUpdate = settings.quality === 'alta'; this.sun.shadow.needsUpdate = true;
    this.bomb = weaponModel('c4').root; this.bomb.visible = false; this.scene.add(buildWorld(map, this.world), this.fx.root, this.bomb); this.vm = new ViewModel(0); this.hud = new Hud(this, hudEl); this.events(this.snap.ev); this.yaw = this.me.yaw;
  }
  get me(): PlayerState { return this.snap.you!; }
  private shotOf(): Snapshot { return JSON.parse(JSON.stringify(this.match.snapshot(this.self.p.id))) as Snapshot; }
  act(v: ClientAction): void { this.match.action(this.self.p.id, v); this.snap = { ...this.shotOf(), ev: this.snap.ev }; }

  key(code: string, down: boolean): boolean {
    const b = KEYS[code];
    if (b) { if (down) { this.held |= b; this.tap |= b; } else this.held &= ~b; return true; }
    if (!down) return false;
    if (/^Digit[1-4]$/.test(code)) this.sel = code[5]; else if (code === 'KeyQ') this.sel = 'last'; else if (code === 'KeyG') this.act({ a: 'drop' }); else if (code === 'Enter') this.act({ a: 'ready' }); else return false;
    return true;
  }
  button(b: number, down: boolean): void {
    const f = b === 0 ? Btn.FIRE : b === 2 ? Btn.ALT : 0; if (!f) return;
    if (down) { this.held |= f; this.tap |= f; } else { this.held &= ~f; if (f === Btn.ALT && settings.holdAds && activeWeapon(this.me).scope === 'ads' && this.me.zoom) this.tap |= f; }
  }
  wheel(d: number): void { const o = [this.me.guns[0] ? '1' : '', this.me.guns[1] ? '2' : '', '3', Object.values(this.me.nades).some(Boolean) ? '4' : ''].filter(Boolean), i = o.indexOf(String(this.me.slot)); this.sel = o[(i + (d > 0 ? 1 : o.length - 1)) % o.length]; }
  look(mx: number, my: number): void {
    const z = this.me.zoom ? 1 / (activeWeapon(this.me).zoom?.[this.me.zoom - 1] ?? 1) : 1, k = 0.022 * DEG * settings.sens * z; this.yaw -= mx * k; this.pitch = clamp(this.pitch - my * k, -1.55, 1.55); this.dx += mx; this.dy += my;
  }
  releaseAll(): void { this.held = this.tap = 0; }

  private step(): void {
    const c: Cmd = { seq: ++this.seq, b: this.held | this.tap, yaw: this.yaw, pitch: this.pitch, sel: this.sel, rt: this.match.tickN }; this.tap = 0; this.sel = '';
    this.match.pushCmds(this.self.p.id, [c]); this.match.tick(); this.prev = this.snap; this.snap = this.shotOf(); this.events(this.snap.ev);
  }
  private muffled(p: Vec3): boolean { return !this.world.clear(v3(this.cam.position.x, this.cam.position.y, this.cam.position.z), v3(p.x, p.y + 0.4, p.z)); }

  private events(list: GameEvent[]): void {
    const me = this.me.id;
    for (const e of list) {
      if (this.hud) this.hud.event(e); this.onEvent(e);
      if (e.k === 'shot') {
        const w = WEAPONS[e.w], own = e.p === me, from = own ? this.muzzleWorld() : this.pup.get(e.p)?.c.muzzle.clone() ?? new THREE.Vector3(e.o.x, e.o.y, e.o.z); sound.shot(w, own ? undefined : e.o, !own && this.muffled(e.o)); if (!w.silenced) this.fx.flash(from);
        const tg = this.snap.players.filter((p) => p.id !== e.p && p.alive).map((p) => ({ id: p.id, pose: p })); for (const d of e.d) { const r = traceBullet(this.world, e.o, d, w, tg); for (const i of r.impacts) this.fx.impact(i.pos, i.normal, i.mat); this.fx.tracer(from, r.end); }
        if (own && w.bolt) sound.click('bolt', undefined, 0.45); if (own && w.cls === 'shotgun') sound.click('bolt', undefined, 0.35);
      } else if (e.k === 'hit') { if (e.v !== me) this.fx.blood(e.pos, e.hs); if (e.a === me && e.v !== me) sound.tone(e.hs ? 'head' : 'hit'); else if (e.v === me) sound.tone(e.hs ? 'head' : 'hit'); }
      else if (e.k === 'kill') { const p = this.pup.get(e.v); if (p) { p.deadT = 0; const q = this.snap.players.find((x) => x.id === e.v)!; p.deadDir = Math.cos(q.yaw - Math.atan2(-e.dir.x, -e.dir.z)) > 0 ? -1 : 1; } if (e.v === me) this.killer = e.a; else if (e.a === me) sound.tone('kill'); }
      else if (e.k === 'boom') { this.fx.boom(e.kind, e.pos); sound.boom(e.kind, e.pos); if (e.kind === 'he' || e.kind === 'bomb') this.shake = e.kind === 'bomb' ? 1 : Math.max(0, 0.5 - Math.hypot(e.pos.x - this.me.pos.x, e.pos.z - this.me.pos.z) / 30); }
      else if (e.k === 'bounce') sound.click('bounce', e.pos); else if (e.k === 'reload') { const o = e.p === me ? undefined : this.snap.players.find((p) => p.id === e.p)?.pos; sound.click('mag', o, 0.25); sound.click('mag', o, 1.1); } else if (e.k === 'dry' && e.p === me) sound.click('dry'); else if (e.k === 'throw') sound.click('pin'); else if (e.k === 'knife') { if (e.hit === 2) this.fx.impact(e.pos, v3(0, 1, 0), 'metal'); sound.click(e.hit ? 'mag' : 'draw', e.p === me ? undefined : e.pos); }
      else if (e.k === 'spawn') { if (e.p === me) { this.yaw = this.me.yaw; this.pitch = 0; this.killer = -1; this.prev = this.snap; } } else if (e.k === 'phase') { if (e.phase === 'freeze') this.fx.clear(); if (e.phase === 'live') sound.tone('go'); } else if (e.k === 'planted') sound.tone('plant'); else if (e.k === 'round' || e.k === 'over') sound.tone(e.winner === this.me.team ? 'win' : 'lose');
    }
  }
  /** Boca do cano da primeira pessoa levada para a cena do mundo. */
  private muzzleWorld(): THREE.Vector3 { const m = this.vm.muzzle.clone(); m.x *= 0.9; m.y *= 0.9; return m.applyMatrix4(this.cam.matrixWorld); }

  frame(dt: number): void {
    dt = Math.min(dt, 0.1); if (!this.paused) { this.acc += dt; while (this.acc >= DT) { this.acc -= DT; this.step(); } }
    const a = clamp(this.acc / DT, 0, 1), s = this.snap, p = this.me, q = this.prev.you ?? p, m = s.m, jump = Math.hypot(p.pos.x - q.pos.x, p.pos.z - q.pos.z) > 1.5 ? 1 : a, P = v3(lerp(q.pos.x, p.pos.x, jump), lerp(q.pos.y, p.pos.y, jump), lerp(q.pos.z, p.pos.z, jump)), w = activeWeapon(p), sp = len2d(p.vel);
    const e = 1 - Math.exp(-dt * 26); this.px += (p.px * VIEW_TRACK - this.px) * e; this.py += (p.py * VIEW_TRACK - this.py) * e; this.shake *= Math.exp(-dt * 4);
    if (p.alive) { this.cam.position.set(P.x, P.y + lerp(eyeHeight(q), eyeHeight(p), a), P.z); this.cam.rotation.set(this.pitch + this.py * DEG + (Math.random() - 0.5) * this.shake * 0.05, this.yaw - this.px * DEG, 0, 'YXZ'); }
    else { const k = s.players.find((o) => o.id === this.killer), f = dirFrom(this.yaw, -0.3), o = v3(p.pos.x, p.pos.y + 1.5, p.pos.z), back = this.world.sweep(o, mad(o, f, -2.4), 0.2, 0.2, 0.2, false).pos; this.cam.position.lerp(new THREE.Vector3(back.x, back.y, back.z), 1 - Math.exp(-dt * 5)); if (k && k.id !== p.id) { const t = Math.atan2(-(k.pos.x - this.cam.position.x), -(k.pos.z - this.cam.position.z)); this.yaw += angDiff(t, this.yaw) * (1 - Math.exp(-dt * 4)); } this.cam.rotation.set(-0.22, this.yaw, 0, 'YXZ'); }
    const z = p.alive && p.zoom ? w.zoom![p.zoom - 1] : 1, fov = (2 * Math.atan(Math.tan((FOV * DEG) / 2) / z)) / DEG; this.cam.fov += (fov - this.cam.fov) * (w.scope === 'full' ? 1 : 1 - Math.exp(-dt * 20)); this.cam.aspect = innerWidth / innerHeight; this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld(true);
    const eye = v3(this.cam.position.x, this.cam.position.y, this.cam.position.z); sound.listener(eye, dirFrom(this.yaw, this.pitch));

    // outros jogadores (e o próprio corpo, depois de morto)
    this.foeSeen = false;
    for (const o of s.players) {
      let u = this.pup.get(o.id); if (!u) { u = { c: new Character(o.team), shots: o.shots, kick: 0, deadT: 9, deadDir: 1, stride: 0 }; this.pup.set(o.id, u); this.scene.add(u.c.root); }
      const l = this.prev.players.find((x) => x.id === o.id) ?? o, tp = Math.hypot(o.pos.x - l.pos.x, o.pos.z - l.pos.z) > 1.5 ? 1 : a; if (o.shots !== u.shots) { u.shots = o.shots; u.kick = 1; } u.kick *= Math.exp(-dt * 15); u.deadT += dt;
      u.c.root.visible = o.id !== p.id || (!p.alive && m.phase !== 'freeze'); u.c.root.position.set(lerp(l.pos.x, o.pos.x, tp), lerp(l.pos.y, o.pos.y, tp), lerp(l.pos.z, o.pos.z, tp)); const v = len2d(o.vel), n = v > 0.1 ? normalize(v3(o.vel.x, 0, o.vel.z)) : v3(), cy = Math.cos(o.yaw), sy = Math.sin(o.yaw);
      if (u.c.root.visible) u.c.update({ yaw: lerpAngle(l.yaw, o.yaw, a), pitch: lerp(l.pitch, o.pitch, a), crouch: lerp(l.crouch, o.crouch, a), speed: v, moveX: n.x * cy - n.z * sy, moveZ: -n.x * sy - n.z * cy, ground: o.ground, weapon: o.w, reloading: o.reloading, kick: u.kick, alive: o.alive, deadT: u.deadT, deadDir: u.deadDir }, dt);
      if (o.id === p.id || !o.alive) continue; if (o.ground && v > 3.5) { u.stride += v * dt; if (u.stride > 1.9 && !this.paused) { u.stride = 0; this.foot(o.pos, true); } }
      const h = v3(o.pos.x, o.pos.y + 1.4, o.pos.z), f = dirFrom(this.yaw, this.pitch), d = normalize(v3(h.x - eye.x, h.y - eye.y, h.z - eye.z)); if (p.alive && d.x * f.x + d.y * f.y + d.z * f.z > 0.6 && this.world.clear(eye, h) && !this.match.smoked(eye, h)) this.foeSeen = true;
    }
    if (p.alive && p.onGround && sp > 3.5 && !this.paused) { this.stride += sp * dt; if (this.stride > 1.9) { this.stride = 0; this.foot(p.pos, false); } }

    // objetos soltos
    const sync = <T extends { id: number; pos: Vec3 }>(list: T[], pool: Map<number, THREE.Object3D>, make: (t: T) => THREE.Object3D, move: (t: T, o: THREE.Object3D) => void) => { for (const t of list) { let o = pool.get(t.id); if (!o) { o = make(t); pool.set(t.id, o); this.scene.add(o); } move(t, o); } for (const [i, o] of pool) if (!list.some((t) => t.id === i)) { this.scene.remove(o); pool.delete(i); } };
    sync(s.drops, this.drops, (d) => weaponModel(d.gun?.id ?? 'c4').root, (d, o) => { o.position.set(d.pos.x, d.pos.y + 0.03, d.pos.z); o.rotation.set(0, d.yaw, d.gun ? Math.PI / 2 : 0); }); sync(s.nades, this.nades, (n) => weaponModel(n.kind).root, (n, o) => { o.position.set(n.pos.x, n.pos.y, n.pos.z); o.rotation.x += dt * 9; o.rotation.z += dt * 5; });
    this.bomb.visible = m.bomb.state === 'planted' || m.bomb.state === 'defused'; this.bomb.position.set(m.bomb.pos.x, m.bomb.pos.y, m.bomb.pos.z); if (m.bomb.state === 'planted' && !this.paused) { this.beep -= dt; if (this.beep <= 0) { this.beep = clamp((m.bomb.end - m.time) / 26, 0.11, 1); sound.tone('beep', m.bomb.pos); } }
    this.fx.setZones(s.zones, m.time); this.fx.update(dt); const d = normalize(this.map.theme.sunDir); this.lit += ((this.world.clear(eye, mad(eye, d, 40)) ? 1 : 0) - this.lit) * (1 - Math.exp(-dt * 8)); this.vm.update(p, dt, sp, this.dx, this.dy, this.lit); this.dx = this.dy = 0;
    this.rd.autoClear = true; this.rd.render(this.scene, this.cam); if (p.alive && m.phase !== 'over') { this.vm.cam.aspect = this.cam.aspect; this.vm.cam.updateProjectionMatrix(); this.rd.autoClear = false; this.rd.clearDepth(); this.rd.render(this.vm.scene, this.vm.cam); } this.hud.update(dt);
  }
  private foot(at: Vec3, far: boolean): void { const h = this.world.ray(v3(at.x, at.y + 0.3, at.z), v3(0, -1, 0), 1)[0], m = h ? MATS[h.brush.mat].step : 'stone'; sound.step(m, far ? at : undefined, far && this.muffled(v3(at.x, at.y + 1, at.z))); }
  dispose(): void { this.done = true; this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry.attributes.uv && m.parent?.type === 'Group') m.geometry.dispose(); }); this.sun.shadow.map?.dispose(); }
}
