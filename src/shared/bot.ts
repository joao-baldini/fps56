import { Btn, DT, U } from './constants.ts';
import { type Vec3, v3, angDiff, anglesTo, clamp, clone, dirFrom, dist, dist2d, dot, len2d, mad, normalize, rng, scale, sub, DEG } from './math.ts';
import { joints } from './combat.ts';
import { activeGun, activeWeapon, eyePos, inaccuracy, type Cmd } from './player.ts';
import type { NadeId } from './weapons.ts';
import { stepNade, throwNade } from './nades.ts';
import type { Brain, Client, Match } from './match.ts';
import type { Nav } from './nav.ts';

export type Difficulty = 'facil' | 'medio' | 'dificil' | 'pro';

interface Skill {
  name: string;
  /** Tempo até reagir a um alvo novo (s). */
  react: number;
  /** Erro médio de mira (graus) e velocidade de correção. */
  err: number; gain: number; turn: number;
  head: number;
  recoil: number;
  hear: number;
  nade: number;
  stop: number;
}

export const SKILLS: Record<Difficulty, Skill> = {
  facil: { name: 'Fácil', react: 0.55, err: 2.6, gain: 5, turn: 200, head: 0.12, recoil: 0.25, hear: 0.6, nade: 0.1, stop: 0.35 },
  medio: { name: 'Médio', react: 0.36, err: 1.5, gain: 8, turn: 320, head: 0.35, recoil: 0.55, hear: 0.85, nade: 0.35, stop: 0.75 },
  dificil: { name: 'Difícil', react: 0.25, err: 0.85, gain: 12, turn: 480, head: 0.6, recoil: 0.8, hear: 1, nade: 0.55, stop: 0.95 },
  pro: { name: 'Profissional', react: 0.175, err: 0.45, gain: 17, turn: 700, head: 0.82, recoil: 0.94, hear: 1.1, nade: 0.7, stop: 1 },
};

const NAMES = ['Zeca', 'Tonho', 'Bia', 'Caju', 'Nina', 'Dudu', 'Preta', 'Juca', 'Lia', 'Baiano', 'Rafa', 'Mandi'];
/** Nome que ninguém na partida usa. */
export function botName(used: string[] = []): string { const l = NAMES.filter((n) => !used.includes(n)); return l[Math.floor(Math.random() * l.length)] ?? `Bot ${used.length}`; }

export class Bot implements Brain {
  private nav: Nav;
  private sk: Skill;
  private r: () => number;
  private seq = 0;
  private yaw = 0;
  private pitch = 0;
  private prevB = 0;

  private seen = 0;
  private lost = 9;
  private known: Vec3 | null = null;
  private knownAt = -99;
  private track: Vec3[] = [];
  private aimHead = true;
  private ex = 0; private ey = 0; private tx = 0; private ty = 0; private errAt = 0;

  private path: Vec3[] = [];
  private pi = 0;
  private goal: Vec3 | null = null;
  private repathAt = 0;
  private holdUntil = 0;
  private holdLook: Vec3 | null = null;
  private strafe = 1;
  private strafeAt = 0;
  private burst = 0;
  private pauseUntil = 0;
  private crouchFight = false;
  private stuckPos = v3();
  private stuckAt = 0;
  private jumpAt = 0;
  private site = 0;
  private buyAt = 0;
  private bought = true;
  private throwing: { yaw: number; pitch: number; kind: NadeId; until: number } | null = null;
  private nadeCheck = 0;
  private slow = false;
  private hurtFrom: Vec3 | null = null;

  constructor(nav: Nav, diff: Difficulty, seed = 1) {
    this.nav = nav; this.sk = SKILLS[diff]; this.r = rng(seed * 7717 + 13);
  }

  onRound(m: Match, c: Client): void {
    this.yaw = c.p.yaw; this.pitch = 0; this.seen = 0; this.lost = 9; this.known = null; this.path = []; this.goal = null; this.holdUntil = 0;
    this.throwing = null; this.track = []; this.burst = 0; this.pauseUntil = 0; this.hurtFrom = null;
    this.site = Math.floor(this.r() * Math.max(1, m.map.sites.length));
    this.buyAt = m.time + 0.6 + this.r() * 1.5; this.bought = false;
    this.slow = this.r() < 0.25;
    if (m.free) {
      const pick = (l: string[]) => l[Math.floor(this.r() * l.length)];
      c.pref.guns = [pick(['ak47', 'ak47', 'm4a4', 'm4a1s', 'm4a1s', 'galil', 'famas', 'aug', 'sg553', 'mp9', 'p90', 'ssg08', 'awp']), pick(['deagle', 'usp', 'glock', 'p250', 'fiveseven', 'tec9'])];
      c.pref.nades = (['flash', 'he', 'smoke', 'molotov'] as NadeId[]).filter(() => this.r() < this.sk.nade + 0.2);
    }
  }

  onHurt(from: Vec3): void { this.hurtFrom = clone(from); }

  private shop(m: Match, c: Client): void {
    this.bought = true;
    if (m.free || m.mode.ladder) return;
    const p = c.p, buy = (i: string) => m.buy(c, i);
    const r = this.r();
    if (!p.guns[0]) {
      if (p.money >= 6200 && r < 0.3) buy('awp');
      else if (p.money >= 3900) buy(['ak47', 'ak47', 'm4a1s', 'm4a4'][Math.floor(this.r() * 4)]);
      else if (p.money >= 3300 && r < 0.6) buy(this.r() < 0.5 ? 'galil' : 'famas');
      else if (p.money >= 2700 && r < 0.75) buy(['ssg08', 'galil', 'ump45'][Math.floor(this.r() * 3)]);
      else if (p.money >= 2100 && m.round > 1 && r < 0.6) buy(this.r() < 0.6 ? 'mac10' : 'nova');
      else if (p.money >= 800 && r < 0.35) buy(this.r() < 0.5 ? 'deagle' : 'p250');
    }
    if (p.money >= 1000) buy('helmet'); else if (p.money >= 650) buy('vest');
    if (m.mode.bomb && m.side(p.team) === 1 && p.money >= 900) buy('kit');
    for (const n of ['flash', 'he', 'smoke', 'molotov']) if (p.money > 1200 && this.r() < this.sk.nade + 0.2) buy(n);
  }

  // ------------------------------------------------------------- percepção

  private look(m: Match, c: Client): { foe: Client; point: Vec3; headOnly: boolean } | null {
    if (c.blindUntil > m.time + 0.25) return null;
    const eye = eyePos(c.p), f = dirFrom(this.yaw, this.pitch);
    let best: { foe: Client; point: Vec3; headOnly: boolean } | null = null, bd = Infinity;
    for (const o of m.clients.values()) {
      if (o.p.team === c.p.team || !o.p.alive) continue;
      const j = joints(o.p.crouch), q = o.p.pos;
      const head = v3(q.x, q.y + j.head, q.z), body = v3(q.x, q.y + j.chest - 0.08, q.z);
      const d = dist(eye, head);
      if (dot(normalize(sub(head, eye)), f) < (this.seen > 0 ? 0.2 : 0.45) && d > 2) continue;
      if (m.smoked(eye, head)) continue;
      const vh = m.world.clear(eye, head), vb = m.world.clear(eye, body);
      if (!vh && !vb) continue;
      if (d < bd) { bd = d; best = { foe: o, point: vh && (this.aimHead || !vb) ? head : body, headOnly: vh && !vb }; }
    }
    return best;
  }

  private listen(m: Match, c: Client): void {
    for (const n of m.heard) {
      const src = m.clients.get(n.pid);
      if (!src || src.p.team === c.p.team) continue;
      const d = dist(n.pos, c.p.pos);
      if (d > n.r * this.sk.hear) continue;
      const fuzz = n.kind === 'shot' ? d * 0.06 : d * 0.13;
      this.known = v3(n.pos.x + (this.r() - 0.5) * fuzz, n.pos.y, n.pos.z + (this.r() - 0.5) * fuzz);
      this.knownAt = m.time;
      if (this.holdUntil < m.time && this.lost > 1.5 && this.r() < 0.3) this.goal = null;
    }
  }

  // ------------------------------------------------------------ deslocamento

  private go(m: Match, c: Client, to: Vec3): void {
    this.goal = to;
    const p = this.nav.path(c.p.pos, to, m.fires.length ? (n) => (m.fires.some((f) => dist2d(f.pos, n.pos) < f.r + 0.4) ? 30 : 0) : undefined);
    this.path = p ?? []; this.pi = 1; this.repathAt = m.time + 4;
    if (!p) this.goal = null;
  }

  /** Teclas para andar na direção do mundo (x, z). */
  private keys(dx: number, dz: number): number {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const f = -s * dx - c * dz, r = c * dx - s * dz, l = Math.hypot(f, r);
    if (l < 1e-3) return 0;
    let b = 0;
    if (f / l > 0.38) b |= Btn.FWD; else if (f / l < -0.38) b |= Btn.BACK;
    if (r / l > 0.38) b |= Btn.RIGHT; else if (r / l < -0.38) b |= Btn.LEFT;
    return b;
  }

  /** Contra-strafe: aperta o oposto da velocidade até parar. */
  private brake(c: Client): number {
    return len2d(c.p.vel) > 60 * U ? this.keys(-c.p.vel.x, -c.p.vel.z) : 0;
  }

  private follow(m: Match, c: Client): number {
    const p = c.p;
    while (this.pi < this.path.length && dist2d(p.pos, this.path[this.pi]) < (this.pi === this.path.length - 1 ? 0.35 : 0.55)) this.pi++;
    if (this.pi >= this.path.length) return 0;
    const t = this.path[this.pi], k = this.keys(t.x - p.pos.x, t.z - p.pos.z);
    if (m.time - this.stuckAt > 0.6) {
      if (dist2d(p.pos, this.stuckPos) < 0.25 && k) { this.jumpAt = m.time; this.repathAt = 0; }
      this.stuckAt = m.time; this.stuckPos = clone(p.pos);
    }
    return k;
  }

  /** Ponto mais distante do caminho ainda visível: pré-mira na próxima quina. */
  private ahead(m: Match, c: Client): Vec3 | null {
    const eye = eyePos(c.p);
    let out: Vec3 | null = null;
    for (let i = this.pi; i < Math.min(this.path.length, this.pi + 6); i++) {
      const q = v3(this.path[i].x, this.path[i].y + 1.55, this.path[i].z);
      if (dist2d(q, eye) < 1.2) continue;
      if (!m.world.clear(eye, q)) { out ??= q; break; }
      out = q;
    }
    return out;
  }

  // -------------------------------------------------------------- objetivos

  private spotNear(m: Match, at: Vec3, r0: number, r1: number, see: boolean): Vec3 {
    const n = this.nav.nearest(at);
    for (let i = 0; i < 40; i++) {
      const q = this.nav.random(this.r).pos, d = dist2d(q, at);
      if (d < r0 || d > r1 || Math.abs(q.y - at.y) > 2.5) continue;
      if (see && !m.world.clear(v3(q.x, q.y + 1.5, q.z), v3(at.x, at.y + 0.6, at.z))) continue;
      return q;
    }
    return n?.pos ?? at;
  }

  private siteCenter(m: Match, i: number): Vec3 {
    const s = m.map.sites[i % m.map.sites.length];
    return v3((s.x0 + s.x1) / 2, s.y, (s.z0 + s.z1) / 2);
  }

  /** Decide para onde ir quando não há inimigo à vista. Devolve true se quer usar (plantar/desarmar). */
  private plan(m: Match, c: Client): boolean {
    const p = c.p, fresh = m.time - this.knownAt < 6;
    if (m.mode.bomb && m.map.sites.length) {
      const atk = m.side(p.team) === 0, b = m.bomb;
      if (b.state === 'planted') {
        if (!atk) {
          if (dist(p.pos, b.pos) < 1.5) return true;
          if (!this.goal || dist2d(this.goal, b.pos) > 1.2) this.go(m, c, b.pos);
          return false;
        }
        if (!this.goal || dist2d(this.goal, b.pos) > 13) this.go(m, c, this.spotNear(m, b.pos, 4, 12, true));
        if (this.pi >= this.path.length) { this.holdUntil = m.time + 1; this.holdLook = v3(b.pos.x, b.pos.y + 1.2, b.pos.z); }
        return false;
      }
      if (atk && p.bomb) {
        if (m.siteAt(p.pos) && this.pi >= this.path.length && this.lost > 0.8) return true;
        if (!this.goal) {
          const s = m.map.sites[this.site % m.map.sites.length];
          this.go(m, c, v3(s.x0 + (s.x1 - s.x0) * (0.25 + this.r() * 0.5), s.y, s.z0 + (s.z1 - s.z0) * (0.25 + this.r() * 0.5)));
        }
        return false;
      }
      if (!atk && !fresh) {
        if (!this.goal) this.go(m, c, this.spotNear(m, this.siteCenter(m, this.site), 0, 9, true));
        else if (this.pi >= this.path.length) {
          if (this.holdUntil < m.time) {
            this.holdUntil = m.time + 4 + this.r() * 7; this.holdLook = this.approach(m, c);
            if (this.r() < 0.35) this.site++;
            this.goal = null;
          }
        }
        return false;
      }
    }
    if (this.goal && this.pi < this.path.length) return false;
    if (this.goal && this.pi >= this.path.length && this.holdUntil < m.time && this.r() < 0.4 && !fresh) {
      this.holdUntil = m.time + 0.8 + this.r() * 2.2; this.holdLook = this.approach(m, c); this.goal = null;
      return false;
    }
    if (this.known && fresh) {
      if (dist2d(this.known, p.pos) < 2.5) { this.known = null; this.goal = null; return false; }
      this.go(m, c, this.known);
      return false;
    }
    // patrulha: puxa para o lado do adversário no começo, depois para pontos soltos
    const list = m.mode.rounds ? (m.mode.bomb ? m.map.bombSpawns : m.map.spawns)[1 - m.side(p.team)] : m.map.dmSpawns;
    const s = list[Math.floor(this.r() * list.length)];
    this.go(m, c, this.r() < 0.55 ? v3(s.x, s.y, s.z) : this.nav.random(this.r).pos);
    return false;
  }

  /** De onde o adversário provavelmente vem. */
  private approach(m: Match, c: Client): Vec3 {
    const src = this.known && m.time - this.knownAt < 10 ? this.known : (() => {
      const l = (m.mode.bomb ? m.map.bombSpawns : m.map.spawns)[1 - m.side(c.p.team)][0];
      return v3(l.x, l.y, l.z);
    })();
    const path = this.nav.path(c.p.pos, src), eye = eyePos(c.p);
    let out = v3(src.x, src.y + 1.5, src.z);
    if (path) for (let i = 1; i < path.length; i++) {
      const q = v3(path[i].x, path[i].y + 1.55, path[i].z);
      if (!m.world.clear(eye, q)) break;
      if (dist2d(q, eye) > 1.5) out = q;
    }
    return out;
  }

  private solveThrow(m: Match, c: Client, to: Vec3): { yaw: number; pitch: number } | null {
    const eye = eyePos(c.p), { yaw } = anglesTo(eye, to);
    let best: number | null = null, bd = 2.6;
    for (let deg = -10; deg <= 48; deg += 4) {
      const n = throwNade(m.world, eye, yaw, deg * DEG, v3(), 1);
      for (let i = 0; i < 45; i++) if (stepNade(m.world, n, [], DT * 2).floor) break;
      const d = dist(n.pos, to);
      if (d < bd) { bd = d; best = deg * DEG; }
    }
    return best === null ? null : { yaw, pitch: best };
  }

  // ------------------------------------------------------------------ ciclo

  think(m: Match, c: Client): Cmd {
    const p = c.p, sk = this.sk, t = m.time, cmd: Cmd = { seq: ++this.seq, b: 0, yaw: this.yaw, pitch: this.pitch, sel: '', rt: m.tickN };
    if (!p.alive || m.phase === 'over') { this.prevB = 0; return cmd; }
    if (!this.bought && t > this.buyAt) this.shop(m, c);
    if (m.phase === 'freeze' || m.phase === 'wait') return cmd;

    this.listen(m, c);
    const eye = eyePos(p), w = activeWeapon(p), gun = activeGun(p);
    const see = this.look(m, c);
    let b = 0, want: { yaw: number; pitch: number } | null = null, speed = 1;

    if (see) {
      if (this.seen === 0) this.aimHead = this.r() < sk.head;
      this.seen += DT; this.lost = 0; this.throwing = null;
      this.known = clone(see.foe.p.pos); this.knownAt = t;
    } else {
      this.lost += DT;
      if (this.lost > 0.35) { this.seen = Math.max(0, this.seen - DT * 2); this.track = []; }
    }
    if (this.hurtFrom && !see) { this.known = this.hurtFrom; this.knownAt = t; want = anglesTo(eye, v3(this.hurtFrom.x, this.hurtFrom.y + 1.4, this.hurtFrom.z)); if (this.r() < 0.05) this.hurtFrom = null; }
    if (see) this.hurtFrom = null;

    const d = see ? dist(eye, see.point) : 99;
    const engaged = !!see && this.seen > sk.react * (d > 25 ? 1.25 : 1);

    if (see && engaged) {
      // mira com atraso humano: segue onde o alvo estava há ~80 ms, mais a tendência
      this.track.push(clone(see.point));
      if (this.track.length > 6) this.track.shift();
      const old = this.track[0], aim = mad(old, sub(see.point, old), 0.85);
      if (t > this.errAt) {
        this.errAt = t + 0.12 + this.r() * 0.22;
        const settle = clamp(1.7 - (this.seen - sk.react) * 1.1, 0.55, 1.7), e = sk.err * settle * (0.35 + 9 / Math.max(6, d));
        this.tx = (this.r() + this.r() - 1) * e; this.ty = (this.r() + this.r() - 1) * e * 0.8;
      }
      this.ex += (this.tx - this.ex) * DT * 9; this.ey += (this.ty - this.ey) * DT * 9;
      want = anglesTo(eye, aim);
      want.yaw += this.ex * DEG + p.px * DEG * sk.recoil; want.pitch += this.ey * DEG - p.py * DEG * sk.recoil;

      const melee = w.cls === 'knife', close = w.cls === 'smg' || !!w.pellets || d < 7;
      const off = Math.hypot(angDiff(want.yaw, this.yaw), want.pitch - this.pitch), size = Math.atan2(this.aimHead ? 0.2 : 0.3, d);

      if (t > this.strafeAt) {
        this.strafeAt = t + 0.25 + this.r() * 0.6; this.strafe = this.r() < 0.5 ? -1 : 1;
        this.crouchFight = d > 9 && w.auto && this.r() < 0.35;
      }
      const f = dirFrom(this.yaw, 0), side = v3(-f.z * this.strafe, 0, f.x * this.strafe);
      if (melee) {
        // preso numa quina com o alvo à vista: contorna pelo lado
        const hung = d > 1.4 && len2d(p.vel) < 0.8;
        b |= hung ? this.keys(side.x, side.z) : this.keys(see.foe.p.pos.x - p.pos.x, see.foe.p.pos.z - p.pos.z);
      }
      else if (w.scope === 'full') {
        if (p.zoom === 0 && !p.rezoom && d > 6 && !(this.prevB & Btn.ALT)) b |= Btn.ALT;
        b |= p.t < p.nextFire - 0.35 && w.bolt ? this.keys(side.x, side.z) : this.brake(c);
      } else if (close) b |= this.keys(side.x + (w.pellets ? f.x * 1.5 : 0), side.z + (w.pellets ? f.z * 1.5 : 0));
      else {
        const shooting = t > this.pauseUntil;
        b |= shooting && this.r() < sk.stop ? this.brake(c) : this.keys(side.x, side.z);
        if (this.crouchFight && shooting) b |= Btn.CROUCH;
      }
      const steady = melee || close || inaccuracy(p) * d < (w.scope === 'full' ? 0.12 : 0.38) || sk.stop < this.r() * 0.4;
      const scoped = w.scope !== 'full' || d <= 6 || (p.zoom > 0 && p.t - p.zoomT > 0.13);
      if (off < size * 1.4 + 0.012 && steady && scoped && t > this.pauseUntil) {
        if (melee) { if (d < 1.9) b |= Btn.FIRE; } else if (w.auto) {
          b |= Btn.FIRE; this.burst += DT;
          const max = d > 24 ? 0.32 : d > 13 ? 0.65 : 2.5;
          if (this.burst > max) { this.burst = 0; this.pauseUntil = t + 0.28 + this.r() * 0.25; }
        } else if (!(this.prevB & Btn.FIRE) && p.t >= p.nextFire + (d > 12 ? w.recover * 0.45 : 0.02)) b |= Btn.FIRE;
      }
      if (gun && gun.mag === 0 && p.slot === 1 && p.guns[1]?.mag && d < 16) cmd.sel = '2';
      this.goal = null;
    } else if (this.throwing) {
      const th = this.throwing;
      want = { yaw: th.yaw, pitch: th.pitch };
      if (t > th.until || p.slot !== 4 && p.t > p.drawEnd + 1.2) this.throwing = null;
      else if (p.slot !== 4) cmd.sel = th.kind;
      else if (p.t >= p.drawEnd && (!p.pin || Math.abs(angDiff(want.yaw, this.yaw)) + Math.abs(want.pitch - this.pitch) > 0.05)) b |= Btn.FIRE;
      b |= this.brake(c);
    } else {
      this.burst = 0;
      if (gun && p.slot !== 1 && p.guns[0] && p.t > p.drawEnd) cmd.sel = '1';
      if (gun && !p.reloadEnd && this.lost > 1.4 && gun.mag < w.mag * 0.6 && gun.res > 0) b |= Btn.RELOAD;
      if (w.scope === 'full' && p.zoom > 0 && t > this.holdUntil && !(this.prevB & Btn.ALT)) b |= Btn.ALT;

      // segura o ângulo onde perdeu o alvo antes de avançar
      if (this.known && this.lost < 1.1 && t - this.knownAt < 1.4 && !want) {
        want = anglesTo(eye, v3(this.known.x, this.known.y + 1.45, this.known.z));
        b |= this.brake(c);
      } else {
        if (t > this.nadeCheck) {
          this.nadeCheck = t + 1.5;
          const at = this.known, dk = at ? dist2d(at, p.pos) : 0;
          if (at && t - this.knownAt < 4 && dk > 8 && dk < 24 && this.r() < sk.nade) {
            const kind = (['he', 'molotov', 'flash', 'smoke'] as NadeId[]).find((k) => p.nades[k] > 0), s = kind && this.solveThrow(m, c, at);
            if (kind && s) this.throwing = { ...s, kind, until: t + 3 };
          }
        }
        const use = this.plan(m, c);
        if (use) {
          b |= Btn.USE;
          want = m.act?.pid === p.id ? { yaw: this.yaw, pitch: -0.7 } : anglesTo(eye, m.bomb.state === 'planted' ? m.bomb.pos : mad(p.pos, dirFrom(this.yaw, 0), 1));
        } else if (t < this.holdUntil) {
          b |= this.brake(c);
          if (this.holdLook) want ??= anglesTo(eye, this.holdLook);
          if (w.scope === 'full' && p.zoom === 0 && !(this.prevB & Btn.ALT)) b |= Btn.ALT;
        } else {
          if (t > this.repathAt && this.goal) this.go(m, c, this.goal);
          b |= this.follow(m, c);
          const near = this.known && t - this.knownAt < 5 && dist2d(this.known, p.pos) < 12;
          if (this.slow && near) b |= Btn.WALK;
          if (t - this.jumpAt < 0.05) b |= Btn.JUMP;
          const k = this.known && t - this.knownAt < 3 && m.world.clear(eye, v3(this.known.x, this.known.y + 1.5, this.known.z)) ? v3(this.known.x, this.known.y + 1.5, this.known.z) : this.ahead(m, c);
          if (k) want ??= anglesTo(eye, k);
          speed = 0.55;
        }
      }
    }

    if (want) {
      const max = sk.turn * DEG * DT * speed, g = Math.min(1, sk.gain * DT * (engaged ? 1.2 : 0.8));
      this.yaw += clamp(angDiff(want.yaw, this.yaw) * g, -max, max);
      this.pitch += clamp((clamp(want.pitch, -1.4, 1.4) - this.pitch) * g, -max, max);
    }
    cmd.b = b; cmd.yaw = this.yaw; cmd.pitch = this.pitch;
    this.prevB = b;
    return cmd;
  }
}
