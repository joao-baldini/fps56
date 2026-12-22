import { DT } from '../shared/constants.ts';
import { clamp, len, sub, v3, type Vec3 } from '../shared/math.ts';
import { stepPlayer, type Cmd, type PlayerState } from '../shared/player.ts';
import { Match, smoked, type Client } from '../shared/match.ts';
import { MODES, type ModeDef, type ModeId } from '../shared/modes.ts';
import { World } from '../shared/world.ts';
import { Nav } from '../shared/nav.ts';
import { Bot, botName, type Difficulty } from '../shared/bot.ts';
import type { GameMap } from '../shared/maps/builder.ts';
import { slim, unslim, type ClientAction, type GameEvent, type Snapshot } from '../shared/protocol.ts';
import { Dummy } from '../shared/train.ts';
import { cleanAction, cleanCmds, NET_VERSION, pack, unpack, type ToGuest, type ToHost } from '../shared/net.ts';
import type { Wire } from './net.ts';

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
/** Sem notícias do outro lado por este tempo, a partida acaba. */
const TIMEOUT = 8000;

/** De onde a partida vem: do próprio navegador ou de um anfitrião. A tela só conhece isto. */
export abstract class Session {
  abstract readonly online: '' | 'host' | 'guest';
  readonly map: GameMap; readonly world: World; readonly mode: ModeDef;
  /** Último estado conhecido e o par entre o qual os outros são desenhados. */
  snap!: Snapshot; from!: Snapshot; to!: Snapshot; frac = 1;
  /** Você: tick atual e anterior, e a correção de previsão que ainda está sendo diluída. */
  me!: PlayerState; prevMe!: PlayerState; off: Vec3 = v3();
  closed = '';
  protected queue: GameEvent[] = [];
  constructor(map: GameMap, mode: ModeId) { this.map = map; this.mode = MODES[mode]; this.world = new World(map.solids, map.ladders); }
  /** Tick que você está vendo dos outros, para a compensação de latência. */
  abstract get rt(): number;
  abstract step(c: Cmd): void;
  abstract act(a: ClientAction): void;
  /** Uma vez por quadro; `a` é a fração do tick corrente. */
  advance(_dt: number, a: number): void { this.frac = a; }
  drain(): GameEvent[] { const q = this.queue; this.queue = []; return q; }
  siteAt(p: Vec3): string { return this.map.sites.find((s) => p.x > s.x0 && p.x < s.x1 && p.z > s.z0 && p.z < s.z1 && Math.abs(p.y - s.y) < 1)?.name ?? ''; }
  smoked(a: Vec3, b: Vec3): boolean { return smoked(this.snap.zones, this.snap.m.time, a, b); }
  leave(): void { /* nada a fechar */ }
}

interface Guest { c: Client; wire: Wire; heard: number; pingAt: number }

/** Partida rodando aqui: sozinho com bots ou como anfitrião de uma sala. Bots ocupam as vagas do modo. */
export class LocalSession extends Session {
  readonly online: '' | 'host';
  match: Match;
  private self: Client; private guests: Guest[] = []; private nav: Nav | null = null; private diff: Difficulty; private seed = (Math.random() * 1e9) | 0; private economy: boolean;

  constructor(map: GameMap, mode: ModeId, o: { name: string; economy: boolean; diff?: Difficulty; guest?: { name: string; wire: Wire }; /** Sala aberta mesmo sem ninguém ainda. */ room?: boolean }) {
    super(map, mode); this.online = o.guest || o.room ? 'host' : ''; this.diff = o.diff ?? 'medio'; this.economy = o.economy;
    this.match = new Match({ map, mode, world: this.world, seed: this.seed, economy: o.economy }); this.self = this.match.addPlayer(o.name, 0);
    if (o.guest) this.join(o.guest.name, o.guest.wire); this.fill();
    this.pull(); this.prevMe = this.me; this.from = this.to;
  }
  get rt(): number { return this.match.tickN; }
  private side(t: number): Client[] { return [...this.match.clients.values()].filter((c) => c.p.team === t); }
  /** Completa as vagas com bots, ou ajusta a quantidade de alvos do treino. */
  fill(): void {
    const M = this.match, S = this.mode.size;
    if (this.mode.train) { const l = this.side(1); for (let i = l.length; i < M.train.count; i++) M.addPlayer('Alvo', 1, new Dummy(++this.seed)); for (const c of l.slice(M.train.count)) M.removePlayer(c.p.id); return; }
    if (S === 2 && this.online) return;
    for (const t of [0, 1]) for (let n = this.side(t).length; n < S / 2; n++) M.addPlayer(botName([...M.clients.values()].map((c) => c.p.name)), t, new Bot((this.nav ??= new Nav(this.world, this.map)), this.diff, ++this.seed));
  }
  get full(): boolean { return this.guests.length + 1 >= this.mode.size; }
  /** Alguém entrou: no mata-mata, a qualquer momento, no lugar de um bot da equipe com menos gente. */
  join(name: string, w: Wire): void {
    const M = this.match, people = (t: number) => this.side(t).filter((c) => !c.brain).length, t = this.mode.size === 2 || people(1) <= people(0) - 1 ? 1 : 0, bot = this.side(t).find((c) => c.brain);
    const c = M.addPlayer(name, t), id = c.p.id, g: Guest = { c, wire: w, heard: performance.now(), pingAt: 0 }; if (bot && this.side(t).length > this.mode.size / 2) M.removePlayer(bot.p.id); this.guests.push(g);
    w.rel(pack({ t: 'go', v: NET_VERSION, map: this.map.id, mode: this.mode.id, economy: this.economy, snap: M.snapshot(id) }));
    w.onmsg = (s) => {
      const m = unpack<ToHost>(s); if (!m) return; g.heard = performance.now();
      if (m.t === 'c') M.pushCmds(id, cleanCmds(m.c)); else if (m.t === 'a') { const a = cleanAction(m.a); if (a) M.action(id, a); }
      else if (m.t === 'o' && typeof m.s === 'number') c.ping = clamp(Math.round(performance.now() - m.s), 0, 999);
    };
    w.onclose = () => this.drop(g);
  }
  private pull(): void { this.from = this.to; this.prevMe = this.me; this.snap = this.to = copy(this.match.snapshot(this.self.p.id)); this.me = this.snap.you!; this.queue.push(...this.snap.ev); }
  private drop(g: Guest): void {
    if (this.closed || !this.guests.includes(g)) return; this.guests = this.guests.filter((x) => x !== g); if (this.mode.size === 2) this.closed = 'saiu';
    this.match.removePlayer(g.c.p.id); g.wire.close(); if (!this.closed) this.fill();
  }

  step(c: Cmd): void {
    this.match.pushCmds(this.self.p.id, [c]); this.match.tick(); this.pull(); if (this.closed) return;
    // com mais gente, menos pacotes por segundo para cada um: a banda de envio é a do anfitrião
    const now = performance.now(), every = this.guests.length > 2 ? 3 : 2;
    this.guests.forEach((g, i) => {
      const { players, ...s } = this.match.snapshot(g.c.p.id), w = g.wire;
      if (s.ev.length) w.rel(pack({ t: 'e', n: s.tick, ev: s.ev }));
      if ((s.tick + i) % every === 0) w.fast(pack({ t: 's', s: { ...s, ev: [] }, pl: slim(players) }));
      if (now > g.pingAt) { g.pingAt = now + 1000; w.fast(pack({ t: 'p', s: now })); }
    });
    for (const g of this.guests) if (now - g.heard > TIMEOUT) this.drop(g);
  }
  act(a: ClientAction): void { this.match.action(this.self.p.id, a); const f = this.from, p = this.prevMe; this.pull(); this.from = f; this.prevMe = p; }
  override leave(): void { this.closed ||= 'fim'; for (const g of this.guests) g.wire.close(); }
}

/** Convidado: prevê o próprio jogador, refaz a previsão a cada resposta e desenha o adversário ~100 ms atrás. */
export class GuestSession extends Session {
  readonly online = 'guest';
  private wire: Wire; private buf: Snapshot[] = []; private pend: Cmd[] = []; private late: { n: number; e: GameEvent }[] = []; private view = 0; private heard = performance.now();

  constructor(map: GameMap, mode: ModeId, first: Snapshot, wire: Wire) {
    super(map, mode); this.wire = wire; this.snap = this.from = this.to = first; this.me = this.prevMe = first.you!; this.buf = [first]; this.view = first.tick; this.queue.push(...first.ev);
    wire.onmsg = (s) => {
      const m = unpack<ToGuest>(s); if (!m) return; this.heard = performance.now();
      if (m.t === 's' && m.s?.you && m.s.m) { const players = unslim(m.pl); if (players) this.take({ ...m.s, players }); } else if (m.t === 'p') wire.fast(pack({ t: 'o', s: m.s }));
      else if (m.t === 'e' && Array.isArray(m.ev)) for (const e of m.ev) this.event(m.n, e);
    };
    wire.onclose = () => { this.closed ||= 'caiu'; };
  }
  get rt(): number { return this.view; }

  /** O que é seu aparece já; o que é do outro espera a posição dele chegar ao mesmo instante na tela. */
  private event(n: number, e: GameEvent): void {
    const me = this.me.id;
    if ((e.k === 'shot' || e.k === 'dry' || e.k === 'alt' || e.k === 'reload') && e.p === me) return; // já previsto aqui
    if ((e.k === 'shot' || e.k === 'throw' || e.k === 'knife' || e.k === 'reload') && e.p !== me) this.late.push({ n, e }); else if (e.k === 'bounce' || e.k === 'boom' || e.k === 'decoy') this.late.push({ n, e }); else this.queue.push(e);
  }
  private predict(p: PlayerState, c: Cmd, live: boolean): void {
    const m = this.snap.m, say = (e: GameEvent) => { if (live) this.queue.push(e); };
    stepPlayer(p, c, this.world, DT, {
      frozen: m.phase === 'freeze' || m.phase === 'wait' || m.phase === 'over', locked: m.act?.pid === p.id, infiniteReserve: !this.mode.rounds,
      others: this.snap.players.filter((o) => o.id !== p.id && o.alive && (!this.mode.dm || o.team !== p.team)), onShot: (_, s) => say({ k: 'shot', p: p.id, w: s.weapon.id, o: s.origin, d: s.dirs, hit: false, quiet: false, n: p.shots }),
      onReload: () => say({ k: 'reload', p: p.id }), onDry: () => say({ k: 'dry', p: p.id }), onAlt: () => say({ k: 'alt', p: p.id }),
    });
  }
  private take(s: Snapshot): void {
    if (s.tick <= this.snap.tick) return;
    this.snap = s; this.buf.push(s); if (this.buf.length > 48) this.buf.shift(); this.pend = this.pend.filter((c) => c.seq > s.ack);
    const p = copy(s.you!); let q = p; this.pend.forEach((c, i) => { if (i === this.pend.length - 1) q = copy(p); this.predict(p, c, false); });
    const d = sub(this.me.pos, p.pos); if (len(d) < 1.5 && this.me.alive === p.alive) this.off = v3(this.off.x + d.x, this.off.y + d.y, this.off.z + d.z); else this.off = v3();
    this.me = p; this.prevMe = q;
  }
  step(c: Cmd): void {
    this.pend.push(c); if (this.pend.length > 96) this.pend.shift(); this.prevMe = copy(this.me); this.predict(this.me, c, true);
    // repete os últimos comandos: um pacote perdido não vira engasgo
    if (!this.closed) this.wire.fast(pack({ t: 'c', c: this.pend.slice(-5) }));
    if (performance.now() - this.heard > TIMEOUT) this.closed ||= 'caiu';
  }
  act(a: ClientAction): void { this.wire.rel(pack({ t: 'a', a })); }

  override advance(dt: number, a: number): void {
    const last = this.buf[this.buf.length - 1].tick, e = last - 6 - this.view; this.view += dt / DT; if (Math.abs(e) > 24) this.view = last - 6; else this.view += e * Math.min(1, dt * 3);
    let i = this.buf.length - 1; while (i > 0 && this.buf[i].tick > this.view) i--;
    this.from = this.buf[i]; this.to = this.buf[Math.min(i + 1, this.buf.length - 1)]; this.frac = this.to === this.from ? 1 : clamp((this.view - this.from.tick) / (this.to.tick - this.from.tick), 0, 1);
    this.late = this.late.filter((l) => { if (l.n > this.view && l.n - this.view < 40) return true; this.queue.push(l.e); return false; });
    const k = Math.exp(-dt * 12), o = this.off; this.off = v3(o.x * k, o.y * k, o.z * k); void a;
  }
  override leave(): void { this.closed ||= 'fim'; this.wire.close(); }
}
