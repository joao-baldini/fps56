import { DT } from '../shared/constants.ts';
import { clamp, len, sub, v3, type Vec3 } from '../shared/math.ts';
import { stepPlayer, type Cmd, type PlayerState } from '../shared/player.ts';
import { MAX_TEAM, Match, smoked, type Client } from '../shared/match.ts';
import { MODES, type ModeDef, type ModeId, rival } from '../shared/modes.ts';
import { mapReady } from './shell.ts';
import { World } from '../shared/world.ts';
import { botName, type Difficulty } from '../shared/skills.ts';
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
  constructor(map: GameMap, mode: ModeId) { this.map = map; this.mode = MODES[mode]; if (!mapReady(map)) throw new Error(`malha de ${map.id} ainda não chegou`); this.world = new World(map.solids, map.ladders, map.doors); }
  /** Tick que você está vendo dos outros, para a compensação de latência. */
  abstract get rt(): number;
  abstract step(c: Cmd): void;
  abstract act(a: ClientAction): void;
  /** Uma vez por quadro; `a` é a fração do tick corrente. */
  advance(_dt: number, a: number): void { this.frac = a; }
  drain(): GameEvent[] { const q = this.queue; this.queue = []; return q; }
  siteAt(p: Vec3): string { return this.map.sites.find((s) => p.x > s.x0 && p.x < s.x1 && p.z > s.z0 && p.z < s.z1 && Math.abs(p.y - s.y) < (s.tolerance ?? 1))?.name ?? ''; }
  smoked(a: Vec3, b: Vec3): boolean { return smoked(this.snap.zones, this.snap.m.time, a, b); }
  leave(): void { /* nada a fechar */ }
}

/** Bots, árvore de comportamento e malha de navegação ficam num pacote à parte, baixado antes da primeira partida com eles. */
type Ai = Pick<typeof import('../shared/bot.ts'), 'Bot' | 'warm'> & Pick<typeof import('../shared/nav.ts'), 'navFor'>;
let ai: Ai | null = null, coming: Promise<void> | null = null;
export const loadBots = (): Promise<void> => (coming ??= (async () => { const [a, b] = await Promise.all([import('../shared/bot.ts'), import('../shared/nav.ts')]); await b.initNav(); ai = { Bot: a.Bot, warm: a.warm, navFor: b.navFor }; })().catch((e: unknown) => { coming = null; throw e; }));

export interface MatchSetup { slots?: [number, number]; target?: number; /** Bots ocupam as vagas sem gente. */ bots?: boolean }
interface Guest { c: Client; wire: Wire; heard: number; pingAt: number }

/** Partida rodando aqui: sozinho com bots ou como anfitrião de uma sala. Bots ocupam as vagas do modo. */
export class LocalSession extends Session {
  readonly online: '' | 'host';
  match: Match;
  private self: Client; private guests: Guest[] = []; private bots: boolean; private diff: Difficulty; private seed = (Math.random() * 1e9) | 0; private economy: boolean;

  constructor(map: GameMap, mode: ModeId, o: { name: string; economy: boolean; diff?: Difficulty; guest?: { name: string; wire: Wire }; /** Sala aberta mesmo sem ninguém ainda. */ room?: boolean } & MatchSetup) {
    super(map, mode); this.online = o.guest || o.room ? 'host' : ''; this.diff = o.diff ?? 'medio'; this.economy = o.economy; 
    this.match = new Match({ map, mode, world: this.world, seed: this.seed, economy: o.economy, slots: o.slots && [...o.slots], target: o.target }); this.bots = o.bots ?? !(this.online && this.match.slots[0] + this.match.slots[1] === 2);
    this.self = this.match.addPlayer(o.name, 0); if (this.bots && ai && !this.mode.train) ai.warm(ai.navFor(map, this.world), this.match);
    if (o.guest) this.join(o.guest.name, o.guest.wire); this.fill();
    this.pull(); this.prevMe = this.me; this.from = this.to;
  }
  get rt(): number { return this.match.tickN; }
  private side(t: number): Client[] { return [...this.match.clients.values()].filter((c) => c.p.team === t); }
  /** Só dois lugares e nenhum bot: a sala fecha quando um sai. */
  private get duel(): boolean { return !this.bots && this.match.slots[0] + this.match.slots[1] === 2; }
  private add(t: number): void { const M = this.match; M.addPlayer(M.mode.bomb ? '' : botName([...M.clients.values()].map((c) => c.p.name)), t, new ai!.Bot(ai!.navFor(this.map, this.world), this.diff, ++this.seed)); }
  /** Completa as vagas com bots, tira os que sobram, ou ajusta a quantidade de alvos do treino. */
  fill(): void {
    const M = this.match; if (this.closed) return;
    if (this.mode.train) { const l = this.side(1); for (let i = l.length; i < M.train.count; i++) M.addPlayer('Alvo', 1, new Dummy(++this.seed)); for (const c of l.slice(M.train.count)) M.removePlayer(c.p.id); return; }
    if (!ai) { if (this.bots) void loadBots().then(() => this.fill(), () => {}); return; }
    for (const t of [0, 1]) {
      const l = this.side(t), extra = l.filter((c) => c.brain).slice(0, Math.max(0, l.length - M.slots[t])); for (const c of extra) M.removePlayer(c.p.id);
      if (this.bots) for (let n = l.length - extra.length; n < M.slots[t]; n++) this.add(t);
    }
  }
  /** Botões do placar: mais um ou menos um bot na equipe. */
  private bot(t: number, n: 1 | -1): void {
    const M = this.match, l = this.side(t), b = l.find((c) => c.brain && !c.p.alive) ?? l.find((c) => c.brain); if (!this.mode.custom && !this.mode.dm || this.mode.train) return;
    if (n > 0) { if (l.length >= MAX_TEAM) return; M.slots[t] = Math.max(M.slots[t], l.length + 1); if (ai) this.add(t); else void loadBots().then(() => { if (!this.closed && this.side(t).length < M.slots[t]) this.add(t); }, () => {}); }
    else if (b && (l.length > 1 || this.mode.practice)) { M.slots[t] = Math.max(this.mode.practice ? 0 : 1, l.length - 1); M.removePlayer(b.p.id); }
  }
  get full(): boolean { const s = this.match.slots; return this.guests.length + 1 >= ((this.mode.custom && !this.duel) || this.mode.practice ? MAX_TEAM * 2 : s[0] + s[1]); }
  /** Alguém entrou, a qualquer momento, no lugar de um bot. Equipes de tamanhos diferentes: fica com o anfitrião enquanto couber; iguais: equilibra, exceto no cooperativo de bomba. */
  join(name: string, w: Wire): void {
    const M = this.match, people = (t: number) => this.side(t).filter((c) => !c.brain).length, room = (t: number) => people(t) < M.slots[t], mine = this.self.p.team, even = M.slots[0] === M.slots[1];
    // sala livre com todas as vagas tomadas por gente: abre mais uma na equipe menor
    if (!room(0) && !room(1)) M.slots[M.slots[0] <= M.slots[1] ? 0 : 1]++;
    const t = !room(1 - mine) || room(mine) && (even && !M.mode.bomb ? people(mine) <= people(1 - mine) : true) ? mine : 1 - mine, bot = this.side(t).find((c) => c.brain && !c.p.alive) ?? this.side(t).find((c) => c.brain);
    const c = M.addPlayer(name, t), id = c.p.id, g: Guest = { c, wire: w, heard: performance.now(), pingAt: 0 }; if (bot && this.side(t).length > M.slots[t]) M.removePlayer(bot.p.id); this.guests.push(g);
    w.rel(pack({ t: 'go', v: NET_VERSION, map: this.map.id, mode: this.mode.id, economy: this.economy, snap: M.snapshot(id) }));
    w.onmsg = (s) => {
      const m = unpack<ToHost>(s); if (!m) return; g.heard = performance.now();
      if (m.t === 'c') M.pushCmds(id, cleanCmds(m.c)); else if (m.t === 'a') { const a = cleanAction(m.a); if (a && a.a !== 'restart' && a.a !== 'bot') { M.action(id, a); if (a.a === 'team') this.fill(); } }
      else if (m.t === 'o' && typeof m.s === 'number') c.ping = clamp(Math.round(performance.now() - m.s), 0, 999);
    };
    w.onclose = () => this.drop(g);
  }
  private pull(): void { this.from = this.to; this.prevMe = this.me; this.snap = this.to = copy(this.match.snapshot(this.self.p.id)); this.me = this.snap.you!; this.queue.push(...this.snap.ev); }
  private drop(g: Guest): void {
    if (this.closed || !this.guests.includes(g)) return; this.guests = this.guests.filter((x) => x !== g); if (this.duel) this.closed = 'saiu';
    const t = g.c.p.team; if (this.mode.practice) this.match.slots[t]--; else if (!this.closed && ai && this.bots) this.add(t); this.match.hold = !this.duel; this.match.removePlayer(g.c.p.id); g.wire.close(); if (!this.closed) this.fill();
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
  act(a: ClientAction): void {
    if (a.a === 'bot') this.bot(a.team, a.n); else if (a.a === 'restart') { if (this.mode.practice || (this.side(0).length && this.side(1).length)) { this.match.emit({ k: 'restart' }); this.match.begin(); } } else { this.match.action(this.self.p.id, a); if (a.a === 'team') this.fill(); }
    const f = this.from, p = this.prevMe; this.pull(); this.from = f; this.prevMe = p; }
  override leave(): void { this.closed ||= 'fim'; for (const g of this.guests) g.wire.close(); }
}

/** Convidado: prevê o próprio jogador, refaz a previsão a cada resposta e desenha o adversário ~100 ms atrás. */
export class GuestSession extends Session {
  readonly online = 'guest';
  private wire: Wire; private buf: Snapshot[] = []; private pend: Cmd[] = []; private late: { n: number; e: GameEvent }[] = []; private view = 0; private heard = performance.now();

  constructor(map: GameMap, mode: ModeId, first: Snapshot, wire: Wire) {
    super(map, mode); this.wire = wire; this.snap = this.from = this.to = first; this.me = this.prevMe = first.you!; this.world.setDoors(first.m.doors); this.buf = [first]; this.view = first.tick; this.queue.push(...first.ev);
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
      frozen: m.phase === 'freeze' || m.phase === 'wait' || m.phase === 'over', locked: m.act?.pid === p.id, infiniteReserve: !this.mode.rounds, endless: this.mode.practice, noclip: this.mode.practice,
      others: this.snap.players.filter((o) => o.id !== p.id && o.alive && (!this.mode.dm || rival(this.mode, o, p))), onShot: (_, s) => say({ k: 'shot', p: p.id, w: s.weapon.id, o: s.origin, d: s.dirs, hit: false, quiet: false, n: p.shots }),
      onReload: () => say({ k: 'reload', p: p.id }), onDry: () => say({ k: 'dry', p: p.id }), onAlt: () => say({ k: 'alt', p: p.id }),
    });
  }
  private take(s: Snapshot): void {
    if (s.tick <= this.snap.tick) return;
    this.snap = s; this.world.setDoors(s.m.doors); this.buf.push(s); if (this.buf.length > 48) this.buf.shift(); this.pend = this.pend.filter((c) => c.seq > s.ack);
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
