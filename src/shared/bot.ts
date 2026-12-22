import { doorAhead } from './doors.ts';
import { rival } from './modes.ts';
import { BehaviourTree, State } from 'mistreevous';
import { tuned } from './maps/builder.ts';
import { Btn, DT, HULL, STEP_H, U } from './constants.ts';
import { type Vec3, v3, angDiff, anglesTo, clamp, clone, dirFrom, dist, dist2d, dot, len2d, mad, normalize, rng, sub, DEG } from './math.ts';
import { joints } from './combat.ts';
import { activeGun, activeWeapon, eyePos, inaccuracy, type Cmd, type PlayerState } from './player.ts';
import { sells, type NadeId, type WeaponDef } from './weapons.ts';
import { stepNade, throwNade } from './nades.ts';
import type { Brain, Client, Match } from './match.ts';
import type { Nav } from './nav.ts';
import { Tactics, Squad, type Order, type OrderKind } from './squad.ts';
import { SKILLS, type Difficulty, type Skill } from './skills.ts';

/**
 * Árvore de comportamento (MDSL do Mistreevous), avaliada a cada tick: a primeira linha possível vence.
 * Reflexo vem antes de combate, combate antes de sobrevivência, e só então a tarefa dada pela equipe.
 */
const TREE = `root {
  selector {
    sequence { condition [Cego] action [RecuarCego] }
    sequence { condition [DesarmeNoFim] action [UsarBomba] }
    sequence { condition [Alvo] action [Combater] }
    action [Arremessar] while(TemArremesso)
    sequence { condition [PerdeuAgora] action [SegurarAngulo] }
    sequence { condition [Vulneravel] action [Recuar] }
    branch [Objetivo]
    action [Patrulhar]
  }
}
root [Objetivo] {
  selector {
    sequence { condition [Tarefa, "plantar"] action [Plantar] }
    sequence { condition [Tarefa, "desarmar"] action [Desarmar] }
    sequence { condition [Tarefa, "segurar"] action [Ocupar] }
    sequence { condition [Tarefa, "juntar"] action [Ocupar] }
    sequence { condition [Tarefa, "cacar"] action [Cacar] }
    sequence { condition [Tarefa, "qualquer"] action [Avancar] }
  }
}`;
const OK = State.SUCCEEDED;

interface Seen { foe: Client; point: Vec3 }
const head = (q: Vec3, h = 1.5): Vec3 => v3(q.x, q.y + h, q.z);

/** Analisa o mapa antes da partida, para a primeira rodada não engasgar. */
export const warm = (nav: Nav, m: Match): void => { Tactics.of(nav, m); };
export class Bot implements Brain {
  private nav: Nav; private sk: Skill; private r: () => number; private tree: BehaviourTree; private squad!: Squad;
  // contexto do tick corrente, lido e escrito pelas ações da árvore
  private m!: Match; private c!: Client; private p!: PlayerState; private t = 0; private eye = v3(); private w!: WeaponDef; private see: Seen | null = null; private b = 0; private want: { yaw: number; pitch: number } | null = null; private speed = 1; private sel = '';
  private seq = 0; private yaw = 0; private pitch = 0; private prevB = 0;
  // percepção
  private dodgeFlash = -1; private turnAt = Infinity;
  private escapeUntil = 0; private escape = v3(); private jumpBlind = false;
  private reactionDelay=0; private seen = 0; private lost = 9; private known: Vec3 | null = null; private knownAt = -99; private track: Vec3[] = []; private foeId = -1; private aimHead = true; private hurtFrom: Vec3 | null = null; private hurtAt = -99; private wary = 0;
  private ex = 0; private ey = 0; private tx = 0; private ty = 0; private errAt = 0;
  // deslocamento
  private path: Vec3[] = []; private pi = 0; private goal: Vec3 | null = null; private key = ''; private repathAt = 0; private stuckPos = v3(); private stuckAt = 0; private jumpAt = -9; private dodge = 0; private dodgeAt = -9;
  private holdUntil = 0; private lookAt: Vec3 | null = null; private lookNext = 0; private lookK = 0; private checked = new Map<number, number>();
  // combate
  private peekAt = 0; private peekDir = 1; private peekLength = 0;
  private strafe = 1; private strafeAt = 0; private burst = 0; private pauseUntil = 0; private crouchFight = false; private backAt = 0; private backTo: Vec3 | null = null;
  private buyAt = 0; private bought = true; private throwing: { yaw: number; pitch: number; kind: NadeId; until: number } | null = null; private calc: { kind: NadeId; to: Vec3; tag: string; hold: boolean; from: Vec3; deg: number; best: number; d: number } | null = null; private ready: { yaw: number; pitch: number; kind: NadeId; from: Vec3; until: number }[] = []; private nadeAt = 0; private used = new Set<string>();

  constructor(nav: Nav, diff: Difficulty, seed = 1) {
    this.nav = nav; this.sk = SKILLS[diff]; this.r = rng(seed * 7717 + 13);
    this.tree = new BehaviourTree(TREE, this as never, { random: this.r });
  }

  onRound(m: Match, c: Client): void {
    this.p = c.p; this.peekAt=0; this.escapeUntil=0; this.dodgeFlash=-1; this.turnAt=Infinity; this.yaw = c.p.yaw; this.pitch = 0; this.seen = 0; this.lost = 9; this.known = null; this.knownAt = -99; this.path = []; this.goal = null; this.key = ''; this.holdUntil = 0; this.throwing = null; this.track = []; this.burst = 0; this.pauseUntil = 0; this.hurtFrom = null; this.hurtAt = -99; this.backTo = null; this.used.clear(); this.checked.clear(); this.tree.reset();
    this.buyAt = m.time + 0.6 + this.r() * 1.5; this.bought = false; this.nadeAt = 0; this.calc = null; this.ready = [];
    if (m.free) {
      const k = m.kit(c), pick = (all: string[]) => { const l = m.split ? all.filter((x) => sells(m.side(c.p.team), x)) : all; return l[Math.floor(this.r() * l.length)]; }, sniper = this.r() < 0.1;
      k.guns = [sniper ? pick(['awp', 'awp', 'ssg08']) : pick(['ak47', 'ak47', 'ak47', 'm4a4', 'm4a1s', 'm4a1s', 'galil', 'famas', 'aug', 'sg553', 'mp9', 'p90']), pick(['deagle', 'usp', 'glock', 'p250', 'fiveseven', 'tec9'])];
      k.nades = (['flash', 'he', 'smoke', m.split && m.side(c.p.team) === 1 ? 'inc' : 'molotov'] as NadeId[]).filter(() => tuned(m.map) || this.r() < this.sk.nade + 0.2);
    }
  }
  onHurt(from: Vec3): void { const yaw = anglesTo(this.p.pos,from).yaw + (this.r()-0.5)*0.65;
    this.hurtFrom = mad(this.p.pos,dirFrom(yaw,0),8); this.hurtAt = this.t; }

  /** Compra combinada com a equipe: ou todos compram, ou todos guardam. */
  private shop(m: Match, c: Client): void {
    this.bought = true; if (m.free || m.mode.ladder) return;
    const p = c.p, q = this.squad, atk = m.side(p.team) === 0, buy = (i: string) => m.buy(c, i), kit = () => { if (m.mode.bomb && !atk) buy('kit'); }, nades = (keep: number) => { for (const n of ['smoke', 'flash', atk ? 'molotov' : 'inc', 'he']) if (p.money > keep + 600 && this.r() < this.sk.nade + 0.25) buy(n); };
    if (!atk && p.id===q.rescue) {
      if (!p.kit) buy('kit');
      if (!p.nades.smoke) buy('smoke');
    }
    if (!atk && (m.map.id==='azulejo'||m.map.play?.defense)) {
      const item=q.orders.get(p.id)?.priority;
      // Reserve o rifle no armado. Evite deixar dois defensores sem colete no pistol.
      const reserve=q.buy==='cheia'?3550:q.buy==='eco'?1800:0;
      if (item && !p.nades[item] && (p.guns[0] || p.money>=reserve+500) &&
          (q.buy!=='pistola' || item!=='he')) buy(item);
    }
    if (atk && tuned(m.map)) {
      const role = [...m.clients.values()].filter(x=>x.brain && x.p.team===p.team && !x.p.bomb).indexOf(c);
      const item = ['smoke','molotov','flash','smoke'][role];
      if (item && !p.nades[item as NadeId]) buy(item);
    }
    if (q.buy === 'pistola') { if (this.r() < 0.55) buy('vest'); else { if (this.r() < 0.5) buy('p250'); kit(); nades(-600); } return; }
    if (q.buy === 'eco') { if (this.r() < 0.35 && p.money > 1400) buy(this.r() < 0.5 ? 'p250' : 'deagle'); return; }
    if (!p.guns[0]) {
      if (q.awp === p.id && p.money >= 5750) buy('awp');
      else if (q.buy === 'cheia' && p.money >= (atk ? 3700 : 3900)) buy(atk ? 'ak47' : this.r() < 0.55 ? 'm4a1s' : 'm4a4');
      else if (p.money >= 2800) buy(atk ? 'galil' : 'famas'); else if (p.money >= 1900) buy(atk ? 'mac10' : 'mp9'); else if (p.money >= 1100) buy('deagle');
    }
    if (p.money >= 1000) buy('helmet'); else if (p.money >= 650) buy('vest'); if (p.money >= 400) kit(); nades(0);
  }

  // ------------------------------------------------------------- percepção
  private look(): Seen | null {
    const { m, c, eye } = this; if (c.blindUntil > m.time) return null; const f = dirFrom(this.yaw, this.pitch); let best: Seen | null = null, bd = Infinity;
    for (const o of m.clients.values()) {
      if (!rival(m.mode, o.p, c.p) || !o.p.alive) continue;
      const j = joints(o.p.crouch), q = o.p.pos, hd = v3(q.x, q.y + j.head, q.z), body = v3(q.x, q.y + j.chest - 0.08, q.z), d = dist(eye, hd), a = dot(normalize(sub(hd, eye)), f);
      if (a < (o.p.id === this.foeId && this.seen > 0 ? 0.42 : 0.57) && d > 1.2 || m.smoked(eye, hd) || m.smoked(eye, body)) continue;
      const vh = m.world.clear(eye, hd), vb = m.world.clear(eye, body); if (!vh && !vb) continue;
      // fica no alvo atual; troca só por alguém bem mais fácil
      const s = d * (1.6 - a * 0.6) * (o.p.id === this.foeId ? 0.6 : 1); if (s < bd) { bd = s; best = { foe: o, point: vh && (this.aimHead || !vb) ? hd : body }; }
      this.squad.report(m, c, o, q, true);
    }
    return best;
  }
  private listen(): void {
    const { m, c } = this;
    for (const n of m.heard) {
      const src = m.clients.get(n.pid); if (!src || !rival(m.mode, src.p, c.p)) continue; const d = dist(n.pos, c.p.pos); const blocked = !m.world.clear(this.eye,head(n.pos));
      if (d > n.r * this.sk.hear * (blocked ? 0.56 : 1)) continue;
      const fuzz = 1.3 + d * (blocked ? 0.38 : 0.2), at = v3(n.pos.x + (this.r() - 0.5) * fuzz, n.pos.y, n.pos.z + (this.r() - 0.5) * fuzz); this.squad.report(m, c, src, at, false);
      if (this.lost > 0.4 && (!this.known || m.time - this.knownAt > 1 || d < dist(this.known, c.p.pos))) { this.known = at; this.knownAt = m.time; }
    }
    // o aviso dos companheiros chega para quem joga em equipe
    if (this.r() < 0.05 * this.sk.mind && this.lost > 2 && m.time - this.knownAt > 2) for (const [id, i] of this.squad.intel) if (m.clients.get(id)?.p.alive && m.time - i.t > 0.42 && m.time - i.t < 2 && dist2d(i.pos, c.p.pos) < 32) { this.known = v3(Math.round(i.pos.x/3)*3,i.pos.y,Math.round(i.pos.z/3)*3); this.knownAt = i.t; break; }
  }

  // ---------------------------------------------------------- deslocamento
  private go(to: Vec3, key: string, via?: number[]): void {
    const { m, p, nav } = this, fires = m.fires, cost = fires.length ? (n: { pos: Vec3 }) => (fires.some((f) => dist2d(f.pos, n.pos) < f.r + 1) ? 30 : 0) : undefined; let path: Vec3[] | null = null;
    if (via?.length && !cost) {
      // entra na rota pelo ponto mais próximo e sai perto do destino
      const at = (q: Vec3) => via.reduce((b, i, k) => (dist2d(nav.nodes[i].pos, q) < dist2d(nav.nodes[via[b]].pos, q) ? k : b), 0), a = at(p.pos), z = at(to); if (z > a + 1) path = nav.follow(p.pos, via.slice(a + 1, z), to);
    }
    this.path = path ?? nav.path(p.pos, to, cost) ?? []; this.pi = 1; this.goal = to; this.key = key; this.repathAt = m.time + 5; this.stuckAt = m.time; this.stuckPos = clone(p.pos);
  }
  /** Segue para a tarefa; recalcula quando ela muda. Devolve true ao chegar. */
  private travel(o: Order): boolean { if (this.key !== o.key && o.key.startsWith('guard-')) { this.lookAt=null; this.lookNext=0; }
    if (this.key !== o.key || (this.pi>=this.path.length && dist2d(this.p.pos,o.to)>2.8 && this.t>this.repathAt) || (this.goal && dist2d(this.goal, o.to) > 1.5)) { this.go(o.to, o.key, o.via); this.holdUntil = 0; }
    if (this.pi >= this.path.length) return true; const p = this.p.pos, d = dist2d(p, o.to); if (d > 2.4 || Math.abs(p.y - o.to.y) > 1) return false;
    // lugar já ocupado por um companheiro: fica ao lado
    for (const c of this.m.clients.values()) if (c !== this.c && c.p.alive && !rival(this.m.mode, c.p, this.p) && dist2d(c.p.pos, o.to) < (o.kind === 'juntar' ? 2 : 0.9)) { if (o.kind === 'plantar' || o.kind === 'pegar' || o.kind === 'desarmar') return false; this.pi = this.path.length; return true; } return false;
  }

  /** Teclas para andar na direção do mundo (x, z). */
  private keys(dx: number, dz: number): number {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), f = -s * dx - c * dz, r = c * dx - s * dz, l = Math.hypot(f, r); if (l < 1e-3) return 0; let b = 0;
    if (f / l > 0.38) b |= Btn.FWD; else if (f / l < -0.38) b |= Btn.BACK; if (r / l > 0.38) b |= Btn.RIGHT; else if (r / l < -0.38) b |= Btn.LEFT; return b;
  }
  /** Contra-strafe: aperta o oposto da velocidade até parar. */
  private brake(): number { const v = this.p.vel; return len2d(v) > 60 * U ? this.keys(-v.x, -v.z) : 0; }
  /** Ombro raspando num batente: anda de lado até o vão ficar livre. */
  private around(dx: number, dz: number): [number, number] {
    const w = this.m.world, h = 0.55, at = v3(this.p.pos.x, this.p.pos.y + STEP_H + 0.04 + h, this.p.pos.z), hit = (x: number, z: number, u: number, v: number) => w.sweep(v3(x, at.y, z), v3(x + u, at.y, z + v), HULL, h, HULL).fraction < 1;
    if (hit(at.x, at.z, dx * 0.45, dz * 0.45)) for (const k of [0.1, 0.22, 0.4]) for (const s of [1, -1]) { const u = -dz * s * k, v = dx * s * k; if (!hit(at.x, at.z, u, v) && !hit(at.x + u, at.z + v, dx * 0.45, dz * 0.45)) return [dx * 0.25 - dz * s, dz * 0.25 + dx * s]; }
    return [dx, dz];
  }
  private follow(): number {
    const { m, p, t } = this; while (this.pi < this.path.length && dist2d(p.pos, this.path[this.pi]) < (this.pi === this.path.length - 1 ? 0.35 : 0.5)) this.pi++;
    if (this.pi >= this.path.length) { if (t > this.repathAt && this.goal && dist2d(p.pos, this.goal) > 2.5) this.go(this.goal, this.key); return 0; }
    if (doorAhead(m.map.doors, m.doors, p.pos, this.path, this.pi) >= 0 && !(p.prevB & Btn.USE)) this.b |= Btn.USE;
    const q = this.path[this.pi]; let dx = q.x - p.pos.x, dz = q.z - p.pos.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const vent=m.map.crawl;
    if (vent && Math.abs(p.pos.z-vent[0].z)<1.2 && p.pos.x>vent[0].x-0.36 && p.pos.x<vent[1].x+0.36 &&
        Math.min(Math.abs(q.x-vent[0].x),Math.abs(q.x-vent[1].x))<0.6 && Math.abs(q.z-vent[0].z)<0.48) {
      // Centralize no vão antes de agachar e só levante depois de sair pelo outro lado.
      const error=vent[0].z-p.pos.z;
      return Btn.CROUCH | (Math.abs(error)>0.15 ? this.keys(dx*0.36,Math.sign(error)) : this.keys(dx,0));
    }
    // desvia de companheiros: jogadores são sólidos
    for (const o of m.clients.values()) { if (o === this.c || !o.p.alive) continue; const ox = o.p.pos.x - p.pos.x, oz = o.p.pos.z - p.pos.z, d = Math.hypot(ox, oz); if (d > 1.25 || d < 0.01 || Math.abs(o.p.pos.y - p.pos.y) > 1.5 || (ox * dx + oz * dz) / d < 0.3) continue; const s = dx * oz - dz * ox > 0 || (Math.abs(dx * oz - dz * ox) < 0.05 && this.c.p.id % 2) ? -1 : 1; dx += -dz * s * 0.9; dz += dx * s * 0.9; }
    if (m.map.shell) [dx, dz] = this.around(dx, dz);
    if (t < this.dodgeAt) { const a = dx; dx = dx * 0.2 - dz * this.dodge; dz = dz * 0.2 + a * this.dodge; }
    if (t - this.stuckAt > 0.5) { if (dist2d(p.pos, this.stuckPos) < 0.3) { if (this.jumpAt > t - 1.6) { this.dodge = this.r() < 0.5 ? -1 : 1; this.dodgeAt = t + 0.35; this.go(this.goal!, this.key); } this.jumpAt = t; } this.stuckAt = t; this.stuckPos = clone(p.pos); }
    return this.keys(dx, dz) | (m.map.crawl && t-this.jumpAt<0.05 ? Btn.JUMP : 0);
  }
  /** Ponto mais distante do caminho ainda visível: pré-mira na próxima quina. */
  private ahead(): Vec3 | null {
    let out: Vec3 | null = null; for (let i = this.pi; i < Math.min(this.path.length, this.pi + 6); i++) { const q = head(this.path[i], 1.55); if (dist2d(q, this.eye) < 1.2) continue; if (!this.m.world.clear(this.eye, q)) { out ??= q; break; } out = q; } return out;
  }
  /** Confere os ângulos perigosos do lugar aonde está chegando, do mais perto ao mais longe, um de cada vez. */
  private corner(o: Order | undefined): Vec3 | null {
    const t = this.t; if (t < this.lookNext) return this.lookAt; this.lookNext = t + 0.22 + this.r() * 0.2; this.lookAt = null; if (!o?.check || this.r() > this.sk.mind) return null;
    const v = this.p.vel, go = Math.atan2(-v.x, -v.z); let bd = 24, best = -1;
    o.check.forEach((q, i) => { const d = dist2d(q, this.p.pos); if (d > bd || d < 2 || t - (this.checked.get(i) ?? -9) < 3.5 || Math.abs(angDiff(anglesTo(this.eye, q).yaw, go)) > 1.9 || !this.m.world.clear(this.eye, head(q))) return; bd = d; best = i; });
    if (best >= 0) { this.checked.set(best, t); this.lookAt = head(o.check[best]); } return this.lookAt;
  }
  /** Para onde olhar andando: quem acabou de aparecer, o ângulo a conferir ou a próxima quina. */
  private gaze(o?: Order): void {
    const k = this.known && this.t - this.knownAt < 3.5 && this.m.world.clear(this.eye, head(this.known)) ? head(this.known) : this.corner(o) ?? this.ahead(); if (k) this.want ??= anglesTo(this.eye, k); this.speed = 0.6;
  }

  /** Começa a calcular um arremesso; o cálculo é diluído, um ângulo por tick, com o bot parado. */
  private nade(kinds: NadeId[], at: Vec3, tag: string, hold = false): boolean {
    if (this.p.id===this.squad.rescue && this.m.bomb.state!=='planted' && kinds[0]==='smoke') return false;
    if (this.used.has(tag)) return false; const kind = kinds.find((k) => this.p.nades[k] > 0), d = dist2d(at, this.p.pos); if (!kind || d < (kind==='smoke'?5:7) || d > 36) return false;
    if ((kind==='inc'||kind==='he'||kind==='molotov') && [...this.m.clients.values()].some(c=>
      !rival(this.m.mode,c.p,this.p) && c.p.alive && dist2d(c.p.pos,at)<5.5)) return false;
    this.used.add(tag); this.calc = { kind, to: at, tag, hold, from: clone(this.p.pos), deg: -30, best: 0, d: 3.2 }; return true;
  }
  private compute(): void {
    const { m, eye } = this, q = this.calc!; if (dist2d(this.p.pos, q.from) > 0.35) { q.from = clone(this.p.pos); q.deg = -30; q.d = 3.2; }
    const { yaw } = anglesTo(eye, q.to), n = throwNade(m.world, eye, yaw, q.deg * DEG, v3(), 1);
    const smoke = q.kind === 'smoke', fire = q.kind === 'inc' || q.kind === 'molotov';
    for (let i=0; i<(smoke ? 320 : fire ? 128 : 96); i++) {
      const step = stepNade(m.world,n,[]);
      if (n.rest || (fire && step.floor && step.floor.y >= 0.866)) break;
    }
    const d = q.kind==='flash' ? dist(n.pos,head(q.to,2.4)) : dist(n.pos,q.to); if (d < q.d) { q.d = d; q.best = q.deg; } if ((q.deg += 3) <= 74 && q.d > 0.8) return;
    this.calc = null; if (q.d >= 3.2) { if (this.pi < this.path.length) this.used.delete(q.tag); /* ainda chegando: tenta de novo do lugar certo */ return; } const th = { yaw, pitch: q.best * DEG, kind: q.kind, until: this.t + 3 }; if (q.hold) this.ready.push({ ...th, from: q.from }); else this.throwing = th;
  }
  /** Granadas da jogada, preparadas enquanto a equipe se junta e soltas na entrada, e as de oportunidade, em quem se sabe onde está. */
  private utility(o?: Order): void {
    const { t, sk } = this; if (t < this.nadeAt || this.p.reloadEnd || this.calc) return; const wait = o?.kind === 'juntar';
    if (!wait && this.ready.length) { const k = this.ready.shift()!; if (this.p.nades[k.kind] > 0 && dist2d(k.from, this.p.pos) < 1.5) { this.throwing = { ...k, until: t + 3 }; return; } }
    this.nadeAt = t + 0.5;
    if (o?.key.startsWith('guard-')) {
      if (dist2d(this.p.pos,o.to)>1.45 || this.see || this.lost<0.65) return;
      const job = o.fire ? ['inc',o.fire] as const : o.frag ? ['he',o.frag] as const :
        o.flash ? ['flash',o.flash] as const : o.smoke ? ['smoke',o.smoke] as const : null;
      if (job) {
        const elapsed=t-this.m.liveAt;
        // Depois do primeiro bloqueio, guarde a segunda granada para o contato.
        if (elapsed<14 && [...this.used].some(tag=>tag.startsWith('defense-'))) return;
        if (job[0]==='he' && elapsed<8) return;
        if (job[0]==='smoke' && this.m.fires.some(f=>dist2d(f.pos,job[1])<5)) return;
        this.nade([job[0]],job[1], 'defense-'+job[0]);
      }
      return;
    }
    if (o?.key.startsWith('villa') && dist2d(this.p.pos,o.to)>2.5) return; if (o && (o.kind !== 'juntar' || this.pi >= this.path.length)) { const at = [[['smoke'], o.smoke], [['flash'], o.flash], [['molotov', 'inc'], o.fire]] as [NadeId[], Vec3 | undefined][]; for (const [k, q] of at) if (q && this.nade(k, q, `${this.m.round}${k[0]}${wait ? '' : o.key}`, wait)) return; }
    if (wait || o?.key.startsWith('villa') || this.r() > sk.nade * 0.5) return;
    if (this.known && t - this.knownAt < 3 && !this.m.world.clear(this.eye, head(this.known)) && dist2d(this.known, this.p.pos) < 26) this.nade(['he', this.p.nades.molotov ? 'molotov' : 'inc', 'flash'], clone(this.known), `${this.m.round}o${Math.floor(t / 5)}`);
  }

  // -------------------------------------------------- condições da árvore
  Cego(): boolean { return this.c.blindUntil > this.t; }
  DesarmeNoFim(): boolean { const a = this.m.act; return !!a && a.type === 'defuse' && a.pid === this.p.id && (a.end - this.t < 1.3 || this.m.bomb.end - this.t < (this.p.kit ? 5.6 : 10.6) + 1); }
  Alvo(): boolean { return !!this.see && this.seen > this.reactionDelay + this.sk.react * (dist(this.eye, this.see.point) > 25 ? 1.25 : 1) * (this.wary > this.t ? 0.93 : 1); }
  TemArremesso(): boolean { return !!this.throwing || (!!this.calc && !this.calc.hold); }
  PerdeuAgora(): boolean { return !!this.see || (!!this.known && this.lost < 1.1 && this.t - this.knownAt < 1.4 && this.w.cls !== 'knife'); }
  /** Pouca vida, pente vazio ou acabou de apanhar sem ver de onde. */
  Vulneravel(): boolean {
    const { p, t } = this; if (this.backTo) return true; const g = activeGun(p), danger = this.known && t - this.knownAt < 3 && dist2d(this.known, p.pos) < 26; if (!danger || t < this.backAt || this.r() > this.sk.mind * 0.08 || this.m.bomb.state === 'planted' && this.m.side(p.team) === 1) return false;
    return !!g && ((p.hp < 35 && this.lost < 3) || (g.mag < this.w.mag * 0.2 && g.res > 0) || t - this.hurtAt < 0.6);
  }
  Tarefa(kind: OrderKind | 'qualquer'): boolean { const o = this.order(); return !!o && (kind === 'qualquer' || o.kind === kind); }
  private order(): Order | undefined { return this.m.mode.rounds ? this.squad.orders.get(this.p.id) : undefined; }

  // ------------------------------------------------------ ações da árvore
  /** Cego: recua por onde veio, girando para longe, em vez de ficar parado. */
  RecuarCego(): State {
    const p=this.p;
    if (this.t >= this.escapeUntil) {
      const rear = this.yaw + Math.PI + (this.r()-0.5)*1.45;
      let best = -1;
      for (const offset of [0,1.1,-1.1,2,-2,Math.PI]) {
        const d = dirFrom(rear+offset,0);
        const at = head(p.pos,0.85), end = mad(at,d,3.6);
        const space = this.m.world.sweep(at,end,0.38,0.76,0.38).fraction;
        const score = space - Math.abs(offset)*0.1;
        if (score>best) { best=score; this.escape=d; }
      }
      this.escapeUntil=this.t+0.55+this.r()*0.42;
      this.jumpBlind=p.onGround && this.r()<0.32;
    }
    this.b=this.keys(this.escape.x,this.escape.z) | (this.jumpBlind ? Btn.JUMP : 0);
    this.jumpBlind=false;
    this.yaw+=clamp(angDiff(anglesTo(p.pos,mad(p.pos,this.escape,1)).yaw,this.yaw),-0.045,0.045);
    this.pitch+=(-0.22-this.pitch)*0.09;
    return OK;
  }

  Combater(): State {
    const { m, p, t, sk, eye, w } = this, see = this.see!, gun = activeGun(p), d = dist(eye, see.point);
    // mira com atraso humano: segue onde o alvo estava há ~80 ms, mais a tendência
    this.track.push(clone(see.point)); if (this.track.length > 6) this.track.shift(); const old = this.track[0], aim = mad(old, sub(see.point, old), 0.46);
    if (t > this.errAt) { this.errAt = t + 0.12 + this.r() * 0.22; const settle = clamp(1.7 - (this.seen - sk.react) * 1.1, 0.55, 1.7), e = sk.err * settle * (0.35 + 9 / Math.max(6, d)); this.tx = (this.r() + this.r() - 1) * e; this.ty = (this.r() + this.r() - 1) * e * 0.8; }
    this.ex += (this.tx - this.ex) * DT * 9; this.ey += (this.ty - this.ey) * DT * 9;
    const want = anglesTo(eye, aim); want.yaw += this.ex * DEG + p.px * DEG * sk.recoil; want.pitch += this.ey * DEG - p.py * DEG * sk.recoil; this.want = want; this.speed = 1;
    const melee = w.cls === 'knife', close = w.cls === 'smg' || !!w.pellets || d < 7, off = Math.hypot(angDiff(want.yaw, this.yaw), want.pitch - this.pitch), size = Math.atan2(this.aimHead ? 0.2 : 0.3, d); let b = 0;
    if (t > this.strafeAt) {
      this.strafeAt = t + 0.32 + this.r()*0.51;
      const lateral = dirFrom(this.yaw-Math.PI/2,0);
      const room = (sign:number) => {
        const base=head(p.pos,0.83), end=mad(base,lateral,1.6*sign);
        if (m.world.ground(end,1.6).fraction===1 || m.fires.some(f=>dist2d(end,f.pos)<f.r+0.6)) return 0;
        const free=m.world.sweep(base,end,0.36,0.75,0.36).fraction;
        // Entre rajadas, prefira a lateral que quebra a linha de tiro.
        if (free>0.85 && this.order()?.key.startsWith('guard-') &&
            !m.world.clear(head(end,0.65),see.point)) return free+1;
        return free;
      };
      const left=room(-1), right=room(1);
      this.strafe = !left && !right ? 0 : !this.strafe || Math.abs(right-left)>0.25 ? (right>left?1:-1) : this.r()<0.7 ? -this.strafe : this.strafe;
      this.crouchFight = d > 9 && w.auto && this.r() < 0.22;
    }
    const f = dirFrom(this.yaw, 0), side = v3(-f.z * this.strafe, 0, f.x * this.strafe);
    if (melee && p.guns.some((g) => g && g.mag + g.res > 0) && d > 1.8) this.sel = p.guns[0] ? '1' : '2';
    else if (melee) { const hung = d > 1.4 && len2d(p.vel) < 0.8; b |= hung ? this.keys(side.x, side.z) : this.keys(see.foe.p.pos.x - p.pos.x, see.foe.p.pos.z - p.pos.z); }
    else if (w.scope === 'full') { if (p.zoom === 0 && !p.rezoom && d > 6 && !(this.prevB & Btn.ALT)) b |= Btn.ALT; b |= p.t < p.nextFire - 0.35 && w.bolt ? this.keys(side.x, side.z) : this.brake(); }
    else if (close) b |= this.keys(side.x + (w.pellets ? f.x * 1.5 : 0), side.z + (w.pellets ? f.z * 1.5 : 0));
    else { const shooting = t > this.pauseUntil; b |= shooting && this.r() < sk.stop ? this.brake() : this.keys(side.x, side.z); if (this.crouchFight && shooting) b |= Btn.CROUCH; }
    const steady = melee || close || inaccuracy(p) * d < (w.scope === 'full' ? 0.12 : 0.38) || sk.stop < this.r() * 0.4, scoped = w.scope !== 'full' || d <= 6 || (p.zoom > 0 && p.t - p.zoomT > 0.13);
    if (off < size * 1.4 + 0.012 && steady && scoped && t > this.pauseUntil) {
      if (melee) { if (d < 1.9) b |= Btn.FIRE; }
      else if (w.auto) { b |= Btn.FIRE; this.burst += DT; const max = d > 24 ? 0.22 : d > 13 ? 0.44 : 1.1; if (this.burst > max) { this.burst = 0; this.pauseUntil = t + 0.28 + this.r() * 0.25; } }
      else if (!(this.prevB & Btn.FIRE) && p.t >= p.nextFire + (d > 12 ? w.recover * 0.45 : 0.02)) {
        b |= Btn.FIRE;
        if (w.cls==='pistol' && d>7 && this.r()<0.48) this.pauseUntil=t+0.19+this.r()*0.17;
      }
    }
    if (gun && gun.mag === 0 && p.slot === 1 && p.guns[1]?.mag && d < 16) this.sel = '2';
    this.key = ''; this.b |= b; void m; return OK;
  }

  Arremessar(): State {
    this.b |= this.brake(); const th = this.throwing, { p, t } = this; if (!th) { this.compute(); return State.RUNNING; } this.want = { yaw: th.yaw, pitch: th.pitch }; this.speed = 1;
    if (t > th.until || !p.nades[th.kind]) { this.throwing = null; return OK; }
    if (p.slot !== 4 || p.nade !== th.kind) this.sel = th.kind; else if (p.t >= p.drawEnd && (!p.pin || Math.abs(angDiff(th.yaw, this.yaw)) + Math.abs(th.pitch - this.pitch) > 0.05)) this.b |= Btn.FIRE; else if (p.pin) this.nadeAt = t + 2.5;
    return State.RUNNING;
  }
  /** O alvo acabou de sumir: segura a mira onde ele estava. */
  SegurarAngulo(): State { const k = this.see?.point ?? (this.known && head(this.known, 1.45)); if (k) this.want ??= anglesTo(this.eye, k); this.b |= this.brake(); return OK; }

  Recuar(): State {
    const { p, t } = this; if (!this.backTo) { this.backTo = this.squad.tac.cover(p.pos, this.known!); this.backAt = t + 6; if (!this.backTo) return State.FAILED; this.go(this.backTo, 'recuo'); }
    const g = activeGun(p), done = this.pi >= this.path.length; if (done) { this.b |= this.brake(); if (g && g.mag < this.w.mag * 0.7 && g.res > 0 && !p.reloadEnd) this.b |= Btn.RELOAD; if (!p.reloadEnd && t > this.backAt - 3.6) this.backTo = null; } else { this.b |= this.follow(); if (t > this.backAt - 2.5) this.backTo = null; }
    if (this.known) this.want ??= anglesTo(this.eye, head(this.known)); if (!this.backTo) this.key = ''; return OK;
  }

  /** Vai até o posto e vigia dali: olha para a entrada, alternando com as outras que enxerga. */
  Ocupar(): State {
    const { p, t, w } = this, o = this.order()!; this.utility(o); if (this.TemArremesso()) return OK;
    if (!this.travel(o)) { this.b |= this.follow(); this.gaze(o); this.run(o); return OK; }
    this.b |= this.brake(); if (this.calc) this.compute();
    if (o.key.startsWith('guard-')) {
      // Só mantenha pixels visíveis a partir dos olhos atuais, inclusive após um strafe.
      const visible=(q:Vec3)=>dist2d(q,p.pos)>1.6 && this.m.world.clear(this.eye,q);
      if (t>=this.lookNext || !this.lookAt || !visible(this.lookAt)) {
        const angles=(o.look??[]).map(q=>head(q)).filter(visible);
        this.lookNext=t+1.25+this.r()*2;
        this.lookAt=angles.length ? angles[this.r()<0.7?0:Math.floor(this.r()*angles.length)] : null;
        if (!this.lookAt) {
          const bearing=anglesTo(this.eye,head(o.look![0])).yaw;
          let score=-1;
          for (const off of [0,0.35,-0.35,0.7,-0.7,1.2,-1.2,1.7,-1.7,2.5,-2.5,Math.PI]) {
            const d=dirFrom(bearing+off,0);
            const reach=this.m.world.sweep(this.eye,mad(this.eye,d,14),0.08,0.08,0.08).fraction*14;
            if (reach-2*Math.abs(off)>score) {
              score=reach-2*Math.abs(off); this.lookAt=mad(this.eye,d,reach*0.94);
            }
          }
        }
        this.crouchFight=false;
      }
    } else if (t > this.lookNext) { this.lookNext = t + 1.1 + this.r() * 1.8; const l = (o.look ?? []).filter((q) => this.m.world.clear(this.eye, head(q))); this.lookK++; this.lookAt = l.length ? head(l[this.r() < 0.65 ? 0 : this.lookK % l.length]) : null; if (!this.lookAt && o.look?.[0]) this.lookAt = this.toward(o.look[0]); this.crouchFight = this.r() < 0.25; }
    const k = this.known && t - this.knownAt < 5 && (!o.key.startsWith('guard-') || this.m.world.clear(this.eye,head(this.known))) ? (this.m.world.clear(this.eye, head(this.known)) ? head(this.known) : this.toward(this.known)) : this.lookAt; if (k) this.want ??= anglesTo(this.eye, k); this.speed = 0.7;
    if ((o.kind === 'segurar' || o.kind === 'ir') && !this.calc && !this.ready.length && !o.key.startsWith('cais') && !o.key.startsWith('villa') && !this.crouchFight && !p.zoom) {
      if (t>this.peekAt+1.1) {
        this.peekAt=t+0.35+this.r()*1.45;
        this.peekDir=this.r()<0.5?-1:1;
        this.peekLength=0.22+this.r()*0.2;
      }
      const cycle=t-this.peekAt;
      const sign=cycle<0?0:cycle<this.peekLength?this.peekDir:cycle>0.55 && cycle<0.55+this.peekLength?-this.peekDir:0;
      const f = dirFrom(this.yaw,0), next = v3(p.pos.x-f.z*sign, p.pos.y+0.5,p.pos.z+f.x*sign);
      if (sign && !this.m.fires.some(f=>dist2d(f.pos,next)<f.r+0.5) && dist2d(next,o.to)<2 && this.m.world.clear(v3(p.pos.x,next.y,p.pos.z),next) && this.m.world.ground(next,1).fraction<1)
        this.b = (sign>0 ? Btn.RIGHT : Btn.LEFT) | Btn.WALK;
      if (this.want && (!this.known || t-this.knownAt>5)) this.want.yaw += 0.048*Math.sin(2*t+p.id);
    }
    if (this.crouchFight && o.kind === 'segurar') this.b |= Btn.CROUCH; if (w.scope === 'full' && p.zoom === 0 && !(this.prevB & Btn.ALT)) this.b |= Btn.ALT; return OK;
  }
  /** Quina por onde alguém vindo de `q` vai aparecer: o ponto mais distante do caminho que ainda se vê. */
  private toward(q: Vec3): Vec3 { const path = this.nav.path(this.p.pos, q); let out = head(q); if (path) for (let i = 1; i < path.length; i++) { const h = head(path[i], 1.55); if (!this.m.world.clear(this.eye, h)) { if (i === 1) out = h; break; } if (dist2d(h, this.eye) > 1.5) out = h; } return out; }

  Avancar(): State {
    const o = this.order()!; this.utility(o); if (this.TemArremesso()) return OK;
    if (this.travel(o)) return this.Ocupar(); this.b |= this.follow(); this.gaze(o); if (o.kind === 'salvar') this.want = this.ahead() ? anglesTo(this.eye, this.ahead()!) : null; this.run(o); return OK;
  }
  /** Longe do perigo corre de faca na mão, como todo mundo faz. */
  private run(o: Order): void {
    const { p, t } = this, calm = t - this.knownAt > 6 && t - this.hurtAt > 5 && this.m.phase === 'live' && t - this.m.liveAt < 16, far = dist2d(p.pos, o.to) > 20 && !o.check; if (this.sk.mind > 0.5 && calm && far && t - this.m.liveAt < 9) { if (p.slot !== 3 && !p.pin) this.sel = '3'; } else if (p.slot === 3) this.sel = p.guns[0] ? '1' : '2';
  }

  Plantar(): State {
    const { m, p, t } = this, o = this.order()!; if (!p.bomb) return State.FAILED; const safe = this.lost > 0.8 && t - this.hurtAt > 1;
    if (this.travel(o) || (m.siteAt(p.pos) && (this.left() < 12 || (tuned(m.map) && dist2d(p.pos,o.to)<2.5)))) { if (!safe && this.left() > 6 || !m.siteAt(p.pos)) return this.Ocupar(); return this.UsarBomba(); }
    this.utility(o); if (this.TemArremesso()) return OK; this.b |= this.follow(); this.gaze(o); this.run(o); return OK;
  }
  private left(): number { return this.m.phaseEnd - this.t; }
  UsarBomba(): State {
    const { m, p } = this; this.b |= Btn.USE | this.brake(); this.want = m.bomb.state === 'planted' ? anglesTo(this.eye, m.bomb.pos) : m.act?.pid === p.id ? { yaw: this.yaw, pitch: -0.7 } : anglesTo(this.eye, mad(p.pos, dirFrom(this.yaw, 0), 1)); return OK;
  }
  Desarmar(): State {
    const { m, p } = this, b = m.bomb; if (b.state !== 'planted') return State.FAILED; const o = this.order()!;
    if (dist(p.pos, b.pos) < 1.5) { const mine = m.act?.pid === p.id, rush = b.end - this.t < (p.kit ? 5 : 10) + 2.5; if (m.act && !mine) return this.Ocupar(); if (mine || rush || this.lost > 0.6) return this.UsarBomba(); }
    // Se a primeira trajetória bateu no teto, tente uma vez de mais perto.
    const range=dist2d(p.pos,b.pos);
    if (range>6 && o.smoke && !m.smokes.some(s=>dist2d(s.pos,b.pos)<3))
      this.utility(range<9 ? {...o,key:o.key+'-perto'} : o);
    if (this.TemArremesso()) return OK;
    this.travel(o); this.b |= this.follow(); this.gaze(o); return OK;
  }

  /** Duelo: avança por uma rota, para em coberturas e fecha em quem for visto. */
  Cacar(): State {
    const { t, p } = this, o = this.order()!; this.utility(o); if (this.TemArremesso()) return OK;
    if (t < this.holdUntil) { this.b |= this.brake(); const k = this.known && t - this.knownAt < 6 ? this.toward(this.known) : this.lookAt; if (k) this.want ??= anglesTo(this.eye, k); if (this.w.scope === 'full' && p.zoom === 0 && !(this.prevB & Btn.ALT)) this.b |= Btn.ALT; return OK; }
    if (this.travel(o)) { const fresh = this.known && t - this.knownAt < 6 && dist2d(this.known, p.pos) > 2.5; this.go(fresh ? this.known! : this.nav.random(this.r).pos, o.key); this.goal = o.to; }
    // de tempos em tempos para numa quina e escuta
    if (this.m.phase === 'live' && t > this.lookNext + 2.5 && this.r() < 0.006 * this.sk.mind) { this.holdUntil = t + 0.8 + this.r() * 2.4; this.lookNext = t + 1; this.lookAt = this.ahead(); }
    this.b |= this.follow(); if (this.known && t - this.knownAt < 5 && dist2d(this.known, p.pos) < 12 && this.p.id % 3 === 0) this.b |= Btn.WALK; this.gaze(); return OK;
  }
  /** Sem tarefa (mata-mata, corrida): vai atrás do último contato ou patrulha. */
  Patrulhar(): State {
    const { t, p, m } = this; this.utility(); if (this.TemArremesso()) return OK; const fresh = this.known && t - this.knownAt < 6;
    if (t < this.holdUntil && !fresh) { this.b |= this.brake(); if (this.lookAt) this.want ??= anglesTo(this.eye, this.lookAt); return OK; }
    if (!this.goal || this.key !== 'ronda' && this.key !== 'caca' || this.pi >= this.path.length || (fresh && this.key === 'ronda')) {
      if (fresh && dist2d(this.known!, p.pos) > 2.5) this.go(this.known!, 'caca'); else { this.known = null; if (this.key === 'ronda' && this.r() < 0.3) { this.holdUntil = t + 0.6 + this.r() * 1.8; this.lookAt = this.ahead(); } const l = m.map.dmSpawns, s = l[Math.floor(this.r() * l.length)]; this.go(this.r() < 0.4 ? v3(s.x, s.y, s.z) : this.nav.random(this.r).pos, 'ronda'); }
    }
    this.b |= this.follow(); this.gaze(); return OK;
  }

  // ----------------------------------------------------------------- ciclo
  think(m: Match, c: Client): Cmd {
    const p = c.p, sk = this.sk, t = m.time, cmd: Cmd = { seq: ++this.seq, b: 0, yaw: this.yaw, pitch: this.pitch, sel: '', rt: m.tickN }; this.m = m; this.c = c; this.p = p; this.t = t; this.squad = Squad.of(this.nav, m, p.team, m.mode.ffa ? p.id : -1);
    if (m.phase !== 'wait') this.squad.update(m); if (!p.alive || m.phase === 'over') { this.prevB = 0; return cmd; }
    if (!this.bought && t > this.buyAt) this.shop(m, c); if (m.phase === 'freeze' || m.phase === 'wait') return cmd;
    this.eye = eyePos(p); this.w = activeWeapon(p); this.b = 0; this.want = null; this.speed = 1; this.sel = ''; const gun = activeGun(p);
    if (this.Cego()) {
      this.see = this.known = this.hurtFrom = this.throwing = this.calc = null;
      this.ready = []; this.track = []; this.seen = this.burst = 0; this.lost = 9;
      this.tree.reset();
      this.RecuarCego();
      cmd.b = this.prevB = this.b; cmd.yaw = this.yaw; cmd.pitch = this.pitch;
      return cmd;
    }
    this.listen(); const see = (this.see = this.look());
    if (see) { if (this.seen === 0 || this.foeId !== see.foe.p.id) { this.reactionDelay = sk===SKILLS.pro ? (this.r()-0.15)*0.048 : 0; this.aimHead = this.r() < sk.head; this.track = []; if (this.foeId !== see.foe.p.id) this.seen = 0; } this.foeId = see.foe.p.id; this.seen += DT; this.lost = 0; this.throwing = this.calc = null; this.backTo = null; this.known = clone(see.foe.p.pos); this.knownAt = t; this.hurtFrom = null; }
    else { this.lost += DT; if (this.lost > 0.12 || m.smokes.length) { this.seen = 0; this.track = []; } }
    if (this.known && t - this.knownAt < 4) this.wary = t + 1;
    if (this.hurtFrom) { if (t - this.hurtAt < 0.7) { this.known = this.hurtFrom; this.knownAt = t; this.want = anglesTo(this.eye, head(this.hurtFrom, 1.4)); } else this.hurtFrom = null; }

    if (!see) this.burst = 0;
    this.tree.step();
    // Caminhada contínua na aproximação. Contato, fuga e relógio curto têm prioridade.
    const task=this.order();
    if (m.mode.bomb && task && !see && !this.throwing && !this.calc && p.onGround &&
        this.lost>1 && t-this.hurtAt>2 && c.blindUntil<t && !(this.b & (Btn.JUMP|Btn.USE|Btn.FIRE)) &&
        !m.fires.some(f=>dist2d(p.pos,f.pos)<f.r+1)) {
      const d=dist2d(p.pos,task.to), planted=m.bomb.state==='planted';
      const time=planted ? m.bomb.end-t-(p.kit?5:10) : m.phaseEnd-t-5;
      const adjust=task.key.startsWith('guard-') && t-m.liveAt>12 && d<6 && !task.key.includes('pair');
      const flank=task.key.startsWith('villa') && task.kind==='juntar' && (p.id+m.round)%3===0;
      if (time>7+d/2 && (adjust || (task.quiet && d<12) || (flank && d<7))) this.b|=Btn.WALK;
    }

    if (!see && !this.throwing) {
      // arma certa na mão, recarga quando não há ninguém por perto e luneta fechada para andar
      if (!this.sel && p.slot !== 1 && p.slot !== 3 && p.guns[0] && p.t > p.drawEnd) this.sel = '1'; else if (!this.sel && p.slot === 3 && !this.m.mode.rounds && p.guns.some(Boolean)) this.sel = p.guns[0] ? '1' : '2';
      if (gun && !p.reloadEnd && this.lost > 1.4 && gun.res > 0 && gun.mag < this.w.mag * (t - this.knownAt > 4 ? 0.7 : 0.3) && m.act?.pid !== p.id) this.b |= Btn.RELOAD;
      if (this.w.scope === 'full' && p.zoom > 0 && this.b & 15 && len2d(p.vel) > 1.5 && !(this.prevB & Btn.ALT)) this.b |= Btn.ALT;
    }
    // Uma reação por granada percebida, sem enxergar atrás da cabeça.
    if (!this.Alvo() && !this.throwing) for (const n of m.nades) {
      if (n.kind!=='flash' || dist(n.pos,this.eye)>19) continue;
      if (n.id>this.dodgeFlash && dot(normalize(sub(n.pos,this.eye)),dirFrom(this.yaw,this.pitch))>0.64 &&
        m.world.clear(this.eye,n.pos) && !m.smoked(this.eye,n.pos)) {
        this.dodgeFlash=n.id;
        const by=m.clients.get(n.owner), ally=!!by && !rival(m.mode,by.p,p);
        this.turnAt=this.r()<sk.mind*(ally?0.86:0.32) ? Math.max(t+sk.react+this.r()*0.24,n.born+1.02) : Infinity;
      }
      if (n.id===this.dodgeFlash && t>=this.turnAt) {
        this.want={yaw:anglesTo(this.eye,n.pos).yaw+Math.PI,pitch:-0.3}; this.speed=1;
      }
    }
    const want = this.want as { yaw: number; pitch: number } | null;
    if (want) { const max = sk.turn * DEG * DT * this.speed, g = Math.min(1, sk.gain * DT * (see ? 1.2 : 0.8)); this.yaw += clamp(angDiff(want.yaw, this.yaw) * g, -max, max); this.pitch += clamp((clamp(want.pitch, -1.4, 1.4) - this.pitch) * g, -max, max); }
    cmd.b = this.b; cmd.sel = this.sel; cmd.yaw = this.yaw; cmd.pitch = this.pitch; this.prevB = this.b; return cmd;
  }
}
