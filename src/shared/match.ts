import { doorAt, shutBox } from './doors.ts';
import { PRO_TEAMS } from './skills.ts';
import { DT, TICK_RATE, MAX_MONEY, Btn, HULL, STAND_H, CROUCH_H, RUN_SPEED, U } from './constants.ts';
import { type Vec3, v3, clone, dist, dist2d, dirFrom, dot, lerpV, lerpAngle, lerp, mad, normalize, rng, scale, sub, len, len2d, clamp } from './math.ts';
import { KNIFE_IDS, knifeId } from './knives.ts';
import { GEAR, GUN_LADDER, NADES, NADE_MAX, NADE_TOTAL, WEAPONS, noNades, gearPrice, sells, type NadeId, type WeaponDef } from './weapons.ts';
import { armorSplit, bulletDamage, traceBullet, joints, type Part, type Pose } from './combat.ts';
import { World } from './world.ts';
import { newMove } from './move.ts';
import { stepNade, throwNade, type Box, type NadeBody } from './nades.ts';
import { tuned, type GameMap, type Spawn } from './maps/builder.ts';
import { TRAIN, targetSpot, type TrainOpts } from './train.ts';
import { MODES, type ModeDef, type ModeId, rival } from './modes.ts';
import {
  C4_SLOT, activeGun, activeId, bestSlot, equip, eyePos, makeGun, newPlayer, selectSlot, stepPlayer,
  type Cmd, type Gun, type PlayerState, type Shot, type StepCtx,
} from './player.ts';
import type {
  Action, BombInfo, ClientAction, DropInfo, EndReason, GameEvent, MatchInfo, NadeInfo, Phase, PublicPlayer, Report, Snapshot, ZoneInfo,
} from './protocol.ts';

export const PLANT_TIME = 3.2;
export const DEFUSE_TIME = 10;
export const DEFUSE_KIT = 5;
export const BOMB_TIME = 40;
const BUY_TIME = 20;
const SMOKE_R = 144 * U, SMOKE_TIME = 18;
const POST_TIME = 5;
/** Economia do competitivo do CS2. */
export const ECO = {
  start: 800, win: 3250, bomb: 3500,
  /** Derrota: 1400 + 500 por degrau, até o quarto. A metade começa no primeiro, então perder o pistol paga 1900. */
  loss: 1400, step: 500, steps: 4, first: 1,
  /** Bomba plantada e desarmada: cada TR leva isto além da derrota. */
  planted: 600,
  /** Cada TR eliminado rende isto a todos os CT, ganhando ou perdendo. */
  team: 50,
  /** Quem planta e quem desarma. */
  act: 300,
} as const;
export const lossPay = (n: number): number => ECO.loss + ECO.step * Math.min(ECO.steps, n);

/** Há fumaça grossa entre dois pontos? */
export function smoked(zones: ZoneInfo[], time: number, a: Vec3, b: Vec3): boolean {
  const d = sub(b, a), L = len(d) || 1;
  for (const s of zones) {
    if (s.kind !== 'smoke' || time < s.start || time >= s.end) continue;
    const k = clamp(dot(sub(s.pos, a), d) / (L * L), 0, 1);
    if (dist(mad(a, d, k), s.pos) < s.r * 1.1) return true;
  }
  return false;
}

interface Hist extends Pose { tick: number }
export interface Noise { pos: Vec3; r: number; pid: number; kind: 'step' | 'shot' | 'other' }

export interface Loadout { guns: [string | null, string]; nades: NadeId[]; zeus: boolean }
export interface Brain { think(m: Match, c: Client): Cmd; onRound?(m: Match, c: Client): void; onHurt?(from: Vec3): void }

export interface Client {
  p: PlayerState;
  queue: Cmd[];
  last: Cmd;
  credit: number;
  hist: Hist[];
  /** Itens comprados nesta rodada (podem ser devolvidos), com o que custaram e o colete de antes. */
  bought: { id: string; cost: number; armor: number; helmet: boolean }[];
  respawnAt: number;
  protUntil: number;
  blindUntil: number;
  /** Kit escolhido quando a compra é grátis: volta sozinho em toda rodada. Um por lado, quando cada lado tem as suas armas. */
  pref: [Loadout, Loadout];
  ping: number;
  stride: number;
  brain?: Brain;
  outbox: GameEvent[];
}

interface NadeEnt extends NadeInfo, NadeBody { owner: number; born: number; next: number }
interface DecoyEnt { id: number; pos: Vec3; owner: number; w: string; end: number; next: number; burst: number }
interface FireEnt extends ZoneInfo { owner: number; next: number; w: string }

/** Cabem 16 no total: é o que os pacotes e os nascimentos suportam. */
export const MAX_TEAM = 8;
export interface MatchOpts { map: GameMap; mode: ModeId; /** Dinheiro e compra como no competitivo; sem isso tudo é grátis. */ economy?: boolean; seed?: number; target?: number; /** Jogadores de cada equipe. */ slots?: [number, number]; world?: World }

/** Partida autoritativa. Não sabe nada de rede nem de tela: recebe comandos, devolve snapshots. */
export class Match {
  readonly map: GameMap;
  readonly world: World;
  readonly mode: ModeDef;
  readonly target: number;
  /** Vagas de cada equipe: podem ser diferentes e mudar no meio da partida. */
  slots: [number, number];
  /** Tudo grátis, com colete e capacete. */
  readonly free: boolean;
  clients = new Map<number, Client>();
  tickN = 0;
  phase: Phase = 'wait';
  phaseEnd = 0;
  liveAt = 0;
  round = 0;
  score: [number, number] = [0, 0];
  sides: [number, number] = [0, 1];
  lossStreak: [number, number] = [0, 0];
  bomb: BombInfo = { state: 'none', pos: v3(), site: '', at: 0, end: 0 };
  act: Action | null = null;
  ready = new Set<number>();
  rematch = new Set<number>();
  nades: NadeEnt[] = [];
  smokes: ZoneInfo[] = [];
  fires: FireEnt[] = [];
  decoys: DecoyEnt[] = [];
  drops: DropInfo[] = [];
  noises: Noise[] = [];
  /** Sons do tick anterior: é o que os bots escutam. */
  heard: Noise[] = [];
  reports: Report[] = [];
  winner = -1;
  /** Só no treino. */
  train: TrainOpts = { ...TRAIN };
  /** Sala aberta: equipe vazia volta a esperar gente em vez de encerrar a partida. */
  hold = false;
  private nextId = 1;
  private chatAt = new Map<number, number>();
  private chatter: () => number;
  private reply: {p:number; at:number; text:string} | null = null;
  private droppedBy = -1;
  private recoverAt = 0;
  readonly planSeed: number;
  private lineups: string[][] = [];

  private teammate(team:number): string {
    const taken = new Set([...this.clients.values()].filter(c=>c.p.team===team).map(c=>c.p.name));
    return this.lineups[team].find(name=>!taken.has(name)) ?? 'Reserva '+this.nextId;
  }

  private rand: () => number;

  constructor(o: MatchOpts) {
    this.map = o.map;
    this.world = o.world ?? new World(o.map.solids, o.map.ladders, o.map.doors);
    this.mode = MODES[o.mode];
    this.target = o.target ?? this.mode.target; this.slots = o.slots ?? [Math.ceil(this.mode.size / 2), Math.floor(this.mode.size / 2)];
    this.free = !this.mode.ladder && !(this.mode.rounds && o.economy);
    this.planSeed = tuned(o.map) ? (o.seed ?? 1) : 0;
    this.rand = rng(o.seed ?? 1);
    this.chatter = rng((o.seed ?? 1) ^ 0x14ab);
    if (this.mode.bomb) {
      const draw = rng((o.seed ?? 1) ^ 0x5b17);
      const teams = Object.values(PRO_TEAMS);
      for (let i=0;i<2;i++) this.lineups.push(teams.splice(Math.floor(draw()*teams.length),1)[0]);
    }
  }

  get time(): number { return this.tickN * DT; }
  /** Cada lado só compra as próprias armas; no grátis fora da bomba, vale tudo. */
  get split(): boolean { return this.mode.bomb || (this.mode.rounds && !this.free); }
  /** Kit grátis em uso por este jogador. */
  kit(c: Client): Loadout { return c.pref[this.split ? this.side(c.p.team) : 0]; }

  // ---------------------------------------------------------------- jogadores

  addPlayer(name: string, team: number, brain?: Brain): Client {
    const id = this.nextId++;
    const p = newPlayer(id, brain && this.mode.bomb ? this.teammate(team) : name, team, !!brain); if (brain) p.knife = KNIFE_IDS[Math.floor(this.rand() * KNIFE_IDS.length)];
    const c: Client = {
      p, queue: [], last: { seq: 0, b: 0, yaw: 0, pitch: 0, sel: '', rt: 0 }, credit: 0, hist: [], bought: [], respawnAt: 0, protUntil: 0, blindUntil: 0,
      pref: [{ guns: ['ak47', 'deagle'], nades: [], zeus: false }, { guns: ['m4a1s', 'deagle'], nades: [], zeus: false }], ping: 0, stride: 0, brain, outbox: [],
    };
    this.clients.set(id, c);
    if (this.phase === 'wait') { if (this.mode.size === 1 || (this.mode.ffa ? this.clients.size : new Set([...this.clients.values()].map((o) => o.p.team)).size) > 1) this.begin(); }
    else if (!this.mode.rounds) { if (this.phase !== 'over') this.spawnDm(c); } else if (this.phase === 'freeze') this.enter(c);
    return c;
  }

  removePlayer(id: number): void {
    const c = this.clients.get(id);
    if (!c) return;
    if (c.p.alive && c.p.bomb) { c.p.bomb = false; if (this.phase === 'live') this.addDrop(null, v3(c.p.pos.x, c.p.pos.y + 0.5, c.p.pos.z)); }
    if (this.act?.pid === id) this.act = null;
    this.chatAt.delete(id);
    this.clients.delete(id); this.bombFor();
    if (!c.brain) this.emit({ k: 'left', name: c.p.name });
    const rest = [...this.clients.values()], left = this.mode.ffa ? rest.length > 1 : rest.some((o) => o.p.team === c.p.team);
    if (this.mode.practice) return;
    if (!left && this.phase !== 'over' && this.phase !== 'wait') { if (this.hold) { this.clearEnts(); this.bomb.state = 'none'; this.setPhase('wait', 0); } else this.finish(this.mode.ffa ? (rest[0]?.p.id ?? -1) : 1 - c.p.team, 'left'); } else if (this.mode.rounds && this.phase === 'live') this.checkElim();
  }

  /** Passa para a outra equipe; com ela cheia, um bot de lá vem para cá. No meio da rodada, volta na próxima. */
  switchTeam(id: number): boolean {
    const c = this.clients.get(id); if (!c || this.mode.train || this.mode.ffa || this.phase === 'over') return false;
    const to = 1 - c.p.team, there = [...this.clients.values()].filter((o) => o.p.team === to), bot = there.length >= this.slots[to] ? there.find((o) => o.brain) : undefined;
    if (!bot && there.length >= MAX_TEAM || !bot && !this.mode.practice && ![...this.clients.values()].some((o) => o !== c && o.p.team === c.p.team)) return false;
    if (!bot) { this.slots[to] = Math.max(this.slots[to], there.length + 1); }
    for (const o of bot ? [c, bot] : [c]) {
      const p = o.p; if (p.bomb) { p.bomb = false; if (this.phase === 'live') this.addDrop(null, v3(p.pos.x, p.pos.y + 0.5, p.pos.z)); }
      if (this.act?.pid === p.id) this.act = null; if (o.brain && this.mode.bomb) p.name = this.teammate(1-p.team);
      p.team = 1 - p.team; p.guns = [null, null]; p.nades = noNades(); p.armor = 0; p.helmet = p.kit = p.zeus = false;
      if (this.mode.rounds) { p.alive = false; if (this.phase === 'freeze') this.enter(o); } else this.spawnDm(o);
    }
    this.bombFor(); this.emit({ k: 'team', p: c.p.id, team: to }); if (this.mode.rounds && this.phase === 'live') this.checkElim(); return true;
  }
  /** Na preparação, a bomba nunca fica sem dono. */
  private bombFor(): void {
    if (!this.mode.bomb || this.phase !== 'freeze' || this.bomb.state === 'dropped' || [...this.clients.values()].some((c) => c.p.bomb)) return;
    const at = [...this.clients.values()].filter((c) => c.p.alive && this.side(c.p.team) === 0); if (at.length) { at[Math.floor(this.rand() * at.length)].p.bomb = true; this.bomb.state = 'carried'; }
  }

  begin(): void {
    this.reply=null; this.chatAt.clear();
    this.score = [0, 0]; this.round = 0; this.sides = [0, 1]; this.lossStreak = [ECO.first, ECO.first]; this.winner = -1;
    this.ready.clear(); this.rematch.clear(); this.reports = [];
    for (const { p } of this.clients.values()) {
      p.money = ECO.start; p.kills = p.deaths = p.damage = p.hsKills = p.level = 0; p.guns = [null, null]; p.alive = false;
      p.armor = 0; p.helmet = p.kit = p.zeus = false; p.nades = noNades();
    }
    if (this.mode.rounds) this.startRound();
    else {
      this.clearEnts();
      this.setPhase('freeze', this.mode.freeze);
      for (const c of this.clients.values()) this.spawnDm(c);
    }
  }

  side(team: number): number { return this.sides[team]; }

  emit(e: GameEvent, to?: number): void {
    if (to !== undefined) this.clients.get(to)?.outbox.push(e);
    else for (const c of this.clients.values()) c.outbox.push(e);
  }

  private setPhase(ph: Phase, dur: number): void {
    this.phase = ph; this.phaseEnd = this.time + dur;
    if (ph === 'live') this.liveAt = this.time;
    this.emit({ k: 'phase', phase: ph, round: this.round });
  }

  private clearEnts(): void {
    this.nades = []; this.smokes = []; this.fires = []; this.decoys = []; this.drops = []; this.act = null;
  }

  private place(c: Client, s: Spawn): void {
    const p = c.p;
    p.pos = v3(s.x, s.y + 0.01, s.z); p.vel = v3(); p.yaw = s.yaw; p.pitch = 0; p.crouch = 0; p.onGround = true; p.mv = newMove();
    p.alive = true; p.hp = 100; p.slow = 0; p.px = p.py = 0; p.fireInac = 0; p.recoil = 0;
    p.using = false; c.hist = []; c.blindUntil = 0;
    this.emit({ k: 'spawn', p: p.id, yaw: p.yaw });
  }

  private refill(p: PlayerState): void {
    for (const g of p.guns) if (g) { g.mag = WEAPONS[g.id].mag; g.res = WEAPONS[g.id].reserve; }
  }

  private startRound(): void {
    this.round++;
    // troca de lado na metade: placar e equipe ficam, dinheiro e armas zeram
    if (this.round === this.target) {
      this.sides = [this.sides[1], this.sides[0]]; this.lossStreak = [ECO.first, ECO.first];
      for (const { p } of this.clients.values()) { p.money = ECO.start; p.alive = false; p.guns = [null, null]; p.armor = 0; p.helmet = p.kit = false; }
      this.emit({ k: 'half' });
    }
    this.clearEnts(); this.doors = 0; this.doorAt = []; this.world.setDoors(0);
    this.reports = [];
    this.ready.clear();
    this.bomb = { state: 'none', pos: v3(), site: '', at: 0, end: 0 };
    for (const c of this.clients.values()) c.p.pos = v3(0, -99, 0);
    for (const c of this.clients.values()) this.enter(c);
    if (this.mode.bomb) {
      const at = [...this.clients.values()].filter((c) => this.side(c.p.team) === 0);
      if (at.length) { at[Math.floor(this.rand() * at.length)].p.bomb = true; this.bomb.state = 'carried'; }
    }
    this.setPhase('freeze', this.mode.bomb && !this.free ? 6 : this.mode.freeze);
  }

  /** Entra na rodada: arma inicial, munição cheia e um lugar livre na base. */
  private enter(c: Client): void {
    const p = c.p, sd = this.side(p.team);
    if (!p.alive) { p.guns = [null, null]; p.armor = 0; p.helmet = p.kit = p.zeus = false; p.nades = noNades(); }
    if (this.free) this.outfit(c);
    if (!p.guns[1]) p.guns[1] = makeGun(this.split && sd === 0 ? 'glock' : 'usp');
    this.refill(p); this.place(c, this.seat(sd, c));
    p.slot = bestSlot(p); p.nade = ''; equip(p); p.bomb = false; c.bought = [];
    c.brain?.onRound?.(this, c);
    if (this.free && c.brain && tuned(this.map)) { this.outfit(c); p.slot=bestSlot(p); equip(p); }
  }
  /** Primeiro nascimento vago; com mais gente que lugares marcados, abre espaço ao lado deles. */
  private seat(sd: number, c: Client): Spawn {
    const list = (this.mode.bomb || this.mode.practice ? this.map.bombSpawns : this.map.spawns)[sd], busy = [...this.clients.values()].filter((o) => o !== c && o.p.alive).map((o) => o.p.pos), open = (x: number, z: number) => busy.every((q) => Math.hypot(q.x - x, q.z - z) > 0.95);
    const k = list.find((s) => open(s.x, s.z)); if (k) return k;
    for (let r = 1; r < 8; r++) for (let i = 0; i < 16; i++) {
      const s = list[0], a = (i / 16) * Math.PI * 2, x = s.x + Math.cos(a) * r * 1.1, z = s.z + Math.sin(a) * r * 1.1, h = v3(x, s.y + 0.05 + STAND_H / 2, z); if (!open(x, z) || this.world.sweep(h, h, HULL * 1.1, STAND_H / 2, HULL * 1.1).startSolid || !this.world.clear(v3(s.x, s.y + 0.6, s.z), v3(x, s.y + 0.6, z)) || this.world.ground(v3(x, s.y + 0.3, z), 1).fraction === 1) continue;
      return { x, y: s.y, z, yaw: s.yaw };
    }
    return list[Math.floor(this.rand() * list.length)];
  }

  /** Kit completo de graça: armas escolhidas, colete, capacete e, na defesa, o kit de desarme. */
  private outfit(c: Client): void {
    const p = c.p, k = this.kit(c);
    p.guns = [k.guns[0] ? makeGun(k.guns[0]) : null, makeGun(k.guns[1])];
    p.nades = noNades(); for (const n of k.nades) p.nades[n]++;
    p.zeus = k.zeus; p.armor = 100; p.helmet = true; p.kit = this.mode.bomb && this.side(p.team) === 1;
  }

  private spawnDm(c: Client): void {
    const p = c.p;
    if (this.mode.train && c.brain) { this.spawnTarget(c); return; }
    if (this.mode.practice && !c.brain) { this.outfit(c); p.noclip = false; this.place(c, this.seat(this.side(p.team), c)); p.slot = bestSlot(p); p.nade = ''; equip(p); return; }
    const near = [...this.clients.values()].filter((o) => o !== c && o.p.alive), foes = near.filter((o) => rival(this.mode, o.p, p));
    // em equipe, nasce na ponta do próprio time; com o inimigo lá dentro, em qualquer outro lugar
    const home = this.mode.id === 'tdm' ? this.map.spawns[this.side(p.team)] : [], all = home.length ? [...home, ...this.map.dmSpawns] : this.map.dmSpawns;
    let best = all[0], bs = -Infinity;
    for (const [i, s] of all.entries()) {
      let sc = this.rand() * 12 + (i < home.length ? 45 : 0);
      if (near.some((o) => dist2d(s, o.p.pos) < 2)) sc -= 500;
      for (const f of foes) {
        sc += Math.min(30, dist2d(s, f.p.pos));
        if (this.world.clear(v3(s.x, s.y + 1.6, s.z), eyePos(f.p))) sc -= 40;
      }
      if (sc > bs) { bs = sc; best = s; }
    }
    if (this.mode.ladder) { p.nades = noNades(); p.zeus = false; p.armor = 100; p.helmet = true; this.giveLadder(p); } else this.outfit(c);
    this.place(c, best);
    p.slot = bestSlot(p); p.nade = ''; equip(p);
    c.protUntil = this.time + 1.2;
    c.brain?.onRound?.(this, c);
  }

  /** Alvo do treino: aparece em outro ponto do arco escolhido, sem proteção. */
  private spawnTarget(c: Client): void {
    const p = c.p, o = this.train, s = targetSpot(this.world, o, [...this.clients.values()].filter((q) => q !== c && q.p.alive).map((q) => q.p.pos), this.rand);
    p.guns = [makeGun('ak47'), null]; p.nades = noNades(); p.armor = o.armor ? 100 : 0; p.helmet = o.armor;
    this.place(c, { ...s.pos, yaw: s.yaw }); p.slot = 1; equip(p); c.protUntil = 0; c.brain?.onRound?.(this, c);
  }

  /** Reposiciona todos os alvos, quando as regras do treino mudam. */
  retarget(): void { for (const c of this.clients.values()) if (c.brain && c.p.alive) this.spawnTarget(c); }

  private giveLadder(p: PlayerState): void {
    const w = WEAPONS[GUN_LADDER[Math.min(p.level, GUN_LADDER.length - 1)]];
    p.guns = [w.slot === 1 ? makeGun(w.id) : null, w.slot === 2 ? makeGun(w.id) : null];
    p.slot = w.slot; p.nade = ''; equip(p);
  }

  // -------------------------------------------------------------------- loja

  canBuy(c: Client): boolean {
    if (this.phase === 'over' || this.mode.ladder) return false;
    if (!this.mode.rounds) return true;
    if (!c.p.alive) return this.free;
    if (this.phase === 'freeze') return true;
    if (this.phase !== 'live' || this.time - this.liveAt > BUY_TIME) return false;
    const list = (this.mode.bomb ? this.map.bombSpawns : this.map.spawns)[this.side(c.p.team)];
    return list.some((s) => dist2d(s, c.p.pos) < 6);
  }

  buy(c: Client, item: string): boolean {
    const p = c.p, free = this.free, pref = this.kit(c), paid = (id: string, cost: number) => { p.money -= cost; c.bought.push({ id, cost, armor: p.armor, helmet: p.helmet }); };
    if (!this.canBuy(c) || (this.split && !sells(this.side(p.team), item))) return false;
    const w = WEAPONS[item], g = GEAR.find((x) => x.id === item);
    if (item === 'zeus') {
      if (p.zeus && p.alive) return false;
      if (free) { pref.zeus = true; if (p.alive) p.zeus = true; return true; }
      if (p.money < w.price) return false;
      paid(item, w.price); p.zeus = true;
      return true;
    }
    if (w && w.cls !== 'knife' && w.cls !== 'nade') {
      const i = w.slot - 1;
      if (free) {
        if (w.slot === 1) pref.guns[0] = item; else pref.guns[1] = item;
        if (p.alive && (p.guns[i]?.id !== item || this.mode.dm)) { p.guns[i] = makeGun(item); p.slot = w.slot; p.nade = ''; equip(p); }
        return true;
      }
      if (p.guns[i]?.id === item) return false;
      const old = p.guns[i], had = old && this.unused(old) ? c.bought.findIndex((x) => x.id === old.id) : -1, refund = had < 0 ? 0 : c.bought[had].cost;
      if (p.money + refund < w.price) return false;
      if (refund) c.bought.splice(had, 1);
      else if (old && w.slot === 1) this.dropGun(p, old);
      p.money += refund; paid(item, w.price); p.guns[i] = makeGun(item);
      p.slot = w.slot; equip(p);
      return true;
    }
    if (w?.cls === 'nade') {
      const k = item as NadeId, full = (have: (n: NadeId) => number) =>
        have(k) >= NADE_MAX[k] || NADES.reduce((s, n) => s + have(n), 0) >= NADE_TOTAL || ((k === 'molotov' || k === 'inc') && have('molotov') + have('inc') > 0);
      if (free) {
        if (full((n) => pref.nades.filter((x) => x === n).length)) return false;
        pref.nades.push(k); if (p.alive && !full((n) => p.nades[n])) p.nades[k]++;
        return true;
      }
      if (full((n) => p.nades[n])) return false;
      if (p.money < w.price) return false;
      paid(item, w.price); p.nades[k]++;
      return true;
    }
    if (g && !free) {
      const price = gearPrice(p, g.id); if (!price || p.money < price || (g.id === 'kit' && !this.mode.bomb)) return false;
      paid(item, price);
      if (g.id === 'kit') p.kit = true; else { p.armor = 100; if (g.id === 'helmet') p.helmet = true; }
      return true;
    }
    return false;
  }

  private unused(g: Gun): boolean { const w = WEAPONS[g.id]; return g.mag === w.mag && g.res === w.reserve; }
  /** Ainda dá para devolver? Só o que foi comprado nesta rodada e não foi usado. */
  private refundable(c: Client, id: string): boolean {
    const p = c.p, w = WEAPONS[id]; if (!w) return id === 'kit' ? p.kit : p.armor >= 100;
    if (w.cls === 'nade') return p.nades[id as NadeId] > 0; if (id === 'zeus') return p.zeus; const g = p.guns[w.slot - 1]; return g?.id === id && this.unused(g);
  }

  sell(c: Client, item: string): boolean {
    const p = c.p, w = WEAPONS[item], i = c.bought.findIndex((x) => x.id === item), pref = this.kit(c);
    if (this.free && this.canBuy(c)) {
      const k = pref.nades.indexOf(item as NadeId);
      if (k >= 0) { pref.nades.splice(k, 1); if (p.nades[item as NadeId] > 0) p.nades[item as NadeId]--; } else if (item === 'zeus' && pref.zeus) pref.zeus = p.zeus = false; else return false;
      if (p.alive && ((p.slot === 4 && !p.nades[p.nade as NadeId]) || (p.slot === 5 && !p.zeus))) { p.slot = bestSlot(p); p.nade = ''; equip(p); }
      return true;
    }
    if (i < 0 || !this.canBuy(c) || !this.refundable(c, item)) return false;
    if (!w && item !== 'kit') {
      // colete e depois capacete: devolver o colete leva os dois
      const was = c.bought[i], gone = c.bought.filter((x, j) => j >= i && (x.id === 'vest' || x.id === 'helmet')); c.bought = c.bought.filter((x) => !gone.includes(x));
      p.money += gone.reduce((s, x) => s + x.cost, 0); p.armor = was.armor; p.helmet = was.helmet; return true;
    }
    p.money += c.bought.splice(i, 1)[0].cost; if (!w) { p.kit = false; return true; }
    if (w.cls === 'nade') p.nades[item as NadeId]--; else if (item === 'zeus') p.zeus = false;
    else p.guns[w.slot - 1] = w.slot === 2 ? makeGun(this.split && this.side(p.team) === 0 ? 'glock' : 'usp') : null;
    p.slot = bestSlot(p); p.nade = ''; equip(p);
    return true;
  }

  action(id: number, v: ClientAction): void {
    const c = this.clients.get(id);
    if (!c) return;
    if (v.a === 'chat') {
      const text = v.text.slice(0,120).replace(/[\x00-\x1f\x7f]/g,' ').trim();
      if (!text || !this.mode.bomb || (this.chatAt.get(id) ?? 0) > this.time) return;
      this.chatAt.set(id,this.time+0.65);
      this.emit({k:'chat',p:id,text});
    } else if (v.a === 'buy') this.buy(c, String(v.item));
    else if (v.a === 'sell') this.sell(c, String(v.item));
    else if (v.a === 'knife') c.p.knife = knifeId(v.item);
    else if (v.a === 'drop' || v.a === 'dropC4') {
      const p = c.p;
      if (v.a === 'dropC4' && !p.bomb) return;
      if (p.alive && p.bomb && (v.a === 'dropC4' || p.slot === C4_SLOT) && (this.phase === 'live' || this.phase === 'freeze')) {
        if (this.act?.pid === id) this.act = null;
        p.bomb = p.using = false;
        this.dropGun(p,null);
        this.droppedBy = id; this.recoverAt = this.time+1;
        p.slot = bestSlot(p); equip(p);
        return;
      }
      if (v.a === 'dropC4') return;
      const g = activeGun(c.p);
      if (g && c.p.alive && c.p.slot === 1 && !this.mode.ladder) { this.dropGun(c.p, g); c.p.guns[0] = null; c.p.slot = bestSlot(c.p); equip(c.p); }
    } else if (v.a === 'ready') {
      if (this.phase !== 'freeze') return;
      this.ready.add(id);
      if ([...this.clients.values()].every((o) => o.brain || this.ready.has(o.p.id))) this.phaseEnd = Math.min(this.phaseEnd, this.time + 2);
    } else if (v.a === 'rematch') {
      if (this.phase !== 'over' || this.clients.size < 2) return;
      this.rematch.add(id);
      // com muita gente ninguém espera todos: o primeiro pedido recomeça
      if (this.clients.size > 2 || [...this.clients.values()].every((o) => o.brain || this.rematch.has(o.p.id))) this.begin();
    } else if (v.a === 'team') this.switchTeam(id);

  }

  private dropGun(p: PlayerState, g: Gun | null): void {
    const f = dirFrom(p.yaw, 0), o = v3(p.pos.x, p.pos.y + 0.8, p.pos.z);
    const fwd = this.world.sweep(o, mad(o, f, p.alive ? 1.4 : 0.5), 0.15, 0.1, 0.15);
    this.addDrop(g ? { ...g } : null, fwd.pos);
  }

  private addDrop(gun: Gun | null, at: Vec3, kit = false): void {
    const gnd = this.world.sweep(at, v3(at.x, at.y - 30, at.z), 0.1, 0.05, 0.1);
    if (this.drops.length >= 25) {
      const oldest = this.drops.findIndex(d => d.gun);
      if (oldest >= 0) this.drops.splice(oldest, 1);
    }
    this.drops.push({ id: this.nextId++, gun, kit: kit || undefined, pos: v3(gnd.pos.x, gnd.pos.y - 0.02, gnd.pos.z), yaw: this.rand() * 6.28 });
    if (!gun && !kit) { this.bomb.state = 'dropped'; this.bomb.pos = clone(gnd.pos); }
  }

  // ------------------------------------------------------------------- dano

  noise(pos: Vec3, r: number, pid: number, kind: Noise['kind']): void { this.noises.push({ pos: clone(pos), r, pid, kind }); }

  private poseAt(c: Client, rt: number): Pose {
    const h = c.hist, live: Pose = { pos: c.p.pos, yaw: c.p.yaw, crouch: c.p.crouch };
    if (!h.length || rt >= h[h.length - 1].tick) return live;
    // no máximo 250 ms de volta no tempo
    const t = Math.max(rt, this.tickN - TICK_RATE / 4, h[0].tick);
    for (let i = h.length - 1; i > 0; i--) {
      if (h[i - 1].tick <= t) {
        const a = h[i - 1], b = h[i], k = clamp((t - a.tick) / (b.tick - a.tick || 1), 0, 1);
        return { pos: lerpV(a.pos, b.pos, k), yaw: lerpAngle(a.yaw, b.yaw, k), crouch: lerp(a.crouch, b.crouch, k) };
      }
    }
    return h[0];
  }

  private foes(c: Client): Client[] {
    return [...this.clients.values()].filter((o) => o !== c && o.p.alive && rival(this.mode, o.p, c.p));
  }

  private fire(c: Client, s: Shot, rt: number): void {
    const p = c.p, w = s.weapon;
    if (c.brain && c.blindUntil > this.time) return;
    c.protUntil = 0;
    const quiet = !!w.silenced && !activeGun(p)?.alt, g = activeGun(p);
    if (this.mode.train && this.train.ammo && g) g.mag = w.mag;
    this.noise(p.pos, quiet ? 24 : 70, p.id, 'shot');
    const targets = this.foes(c).map((o) => ({ id: o.p.id, pose: this.poseAt(o, rt) }));
    const acc = new Map<number, { dmg: number; hs: boolean; wall: boolean; pos: Vec3; dir: Vec3; part: Part; ar: number }>();
    for (const d of s.dirs) {
      const r = traceBullet(this.world, s.origin, d, w, targets);
      if (!r.hit) continue;
      const v = this.clients.get(r.hit.id)!;
      // Inclui balas de rajada já agendadas e dispersão na borda da fumaça.
      if (c.brain && (this.smoked(s.origin,r.hit.pos) || this.smoked(s.origin,eyePos(v.p)) ||
        this.smoked(s.origin, v3(v.p.pos.x,v.p.pos.y+joints(v.p.crouch).chest,v.p.pos.z)))) continue;
      const [hp, ar] = armorSplit(bulletDamage(w, r.hit), w.armorPen, r.hit.part, v.p.armor, v.p.helmet);
      const o = acc.get(r.hit.id) ?? { dmg: 0, hs: false, wall: false, pos: r.hit.pos, dir: d, part: r.hit.part, ar: 0 };
      o.dmg += hp; o.ar += ar; o.hs ||= r.hit.part === 'head'; o.wall ||= r.hit.wall; o.pos = r.hit.pos;
      acc.set(r.hit.id, o);
    }
    this.emit({ k: 'shot', p: p.id, w: w.id, o: s.origin, d: s.dirs, hit: acc.size > 0, quiet, n: p.shots });
    for (const [id, o] of acc) this.hurt(this.clients.get(id)!, c, o.dmg, o.ar, w.id, o);
  }

  hurt(v: Client, a: Client | null, dmg: number, ar: number, w: string, o: { hs?: boolean; wall?: boolean; pos: Vec3; dir: Vec3; part?: Part }): void {
    const p = v.p;
    if (!p.alive || dmg <= 0 || this.time < v.protUntil || this.phase === 'freeze') return;
    if (this.phase === 'over') return;
    if (this.mode.train && (!v.brain || (this.train.head && !o.hs && w !== 'knife'))) return;
    const real = Math.min(p.hp, dmg);
    const hadArmor = p.armor > 0;
    p.hp -= real; p.armor = Math.max(0, p.armor - ar);
    if (p.armor <= 0) p.helmet = false;
    // tranco: perde velocidade e, sem colete, a mira pula
    if (w !== 'fall') p.slow = Math.max(p.slow, 1 - (WEAPONS[w]?.tag ?? 0.5));
    if (!hadArmor || o.hs) p.py += o.hs ? 2.2 : 1.1;
    v.brain?.onHurt?.(a ? a.p.pos : o.pos);
    if (a && a !== v) {
      a.p.damage += real;
      let r = this.reports.find((x) => x.a === a.p.id && x.v === p.id);
      if (!r) this.reports.push((r = { a: a.p.id, v: p.id, dmg: 0, hits: 0, hs: 0 }));
      r.dmg += real; r.hits++; if (o.hs) r.hs++;
    }
    const aid = a?.p.id ?? -1;
    for (const c of this.clients.values()) {
      c.outbox.push({ k: 'hit', a: aid, v: p.id, dmg: c === v || c === a ? real : 0, hs: !!o.hs, armor: hadArmor, pos: clone(o.pos), dir: clone(o.dir) });
    }
    if (p.hp <= 0) this.kill(v, a, w, o);
  }

  private kill(v: Client, a: Client | null, w: string, o: { hs?: boolean; wall?: boolean; pos: Vec3; dir: Vec3 }): void {
    const p = v.p, wp: WeaponDef | undefined = WEAPONS[w];
    if (this.mode.bomb && v.brain && a && a.p.team!==p.team && !this.reply && this.chatter() < (a.brain ? 0.04 : o.hs ? 0.52 : 0.23)) {
      this.reply = {p:p.id, at:this.time+0.7+this.chatter()*1.3, text: this.chatter()<0.65?'ns':o.hs?'que bala':'boa'};
    }
    p.hp = 0; p.alive = false; p.deaths++; p.zoom = 0; p.vel = v3();
    const smoke = !!a && this.smoked(eyePos(a.p), v3(p.pos.x, p.pos.y + joints(p.crouch).chest, p.pos.z));
    this.emit({
      k: 'kill', a: a?.p.id ?? -1, v: p.id, w, hs: !!o.hs, wall: !!o.wall, smoke, blind: !!a && a.blindUntil > this.time + 0.4,
      noscope: !!a && wp?.scope === 'full' && a.p.zoom === 0 && a.p.rezoom === 0, air: !!a && !a.p.onGround, dir: clone(o.dir), pos: clone(p.pos),
    });
    if (this.act?.pid === p.id) this.act = null;
    if (!this.mode.ladder && !this.mode.dm && p.guns[0]) this.dropGun(p, p.guns[0]);
    else if (this.mode.rounds && p.guns[1] && WEAPONS[p.guns[1].id].price > 200) this.dropGun(p, p.guns[1]);
    if (this.mode.bomb && p.kit && this.side(p.team) === 1) {
      p.kit = false;
      this.addDrop(null, v3(p.pos.x, p.pos.y + 0.5, p.pos.z), true);
    }
    if (p.bomb) { p.bomb = false; this.addDrop(null, v3(p.pos.x, p.pos.y + 0.5, p.pos.z)); }
    if (a && a !== v) {
      a.p.kills++; if (o.hs) a.p.hsKills++;
      if (this.mode.rounds && a.p.team !== p.team) this.pay(a.p, wp?.reward ?? 300);
      if (this.mode.bomb && this.phase === 'live' && this.side(p.team) === 0) for (const c of this.clients.values()) if (c.p.team !== p.team) this.pay(c.p, ECO.team);
      if (this.mode.dm) {
        if (this.phase === 'live') { if (this.mode.ffa) this.score[0] = Math.max(this.score[0], a.p.kills); else if (++this.score[a.p.team] * 2 >= this.target && this.mode.id === 'tdm' && !this.sides[0]) { this.sides = [1, 0]; this.emit({ k: 'half' }); } }
        a.p.hp = Math.min(100, a.p.hp + 50); a.p.armor = 100; a.p.helmet = true;
        if (!this.mode.train) this.refill(a.p);
      }
      if (this.mode.ladder) {
        a.p.level++; a.p.hp = 100; a.p.armor = 100; a.p.helmet = true;
        this.emit({ k: 'level', p: a.p.id, level: a.p.level, up: true });
        if (w === 'knife' && p.level > 0) { p.level--; this.emit({ k: 'level', p: p.id, level: p.level, up: false }); }
        if (a.p.level >= this.target) { this.score[a.p.team] = a.p.level; this.finish(a.p.team, 'target'); return; }
        if (a.p.alive) this.giveLadder(a.p);
      }
    }
    if (!this.mode.rounds) {
      v.respawnAt = this.time + this.mode.respawn;
      if (this.mode.ladder) for (const t of [0, 1]) this.score[t] = Math.max(0, ...[...this.clients.values()].filter((c) => c.p.team === t).map((c) => c.p.level));
      if (this.mode.ffa) { if (a && a.p.kills >= this.target && this.phase === 'live') this.finish(a.p.id, 'target'); } else if (this.mode.dm) for (const t of [0, 1]) if (this.score[t] >= this.target && this.phase === 'live') this.finish(t, 'target');
      return;
    }
    if (this.phase === 'live') this.checkElim();
  }

  private pay(p: PlayerState, n: number): void { p.money = clamp(p.money + n, 0, MAX_MONEY); }

  private checkElim(): void {
    const alive = [0, 0];
    for (const c of this.clients.values()) if (c.p.alive) alive[c.p.team]++;
    const atk = this.side(0) === 0 ? 0 : 1, def = 1 - atk;
    if (!alive[0] && !alive[1]) { this.endRound(this.mode.bomb ? (this.bomb.state === 'planted' ? atk : def) : -1, 'elim'); return; }
    if (!alive[def]) this.endRound(atk, 'elim');
    else if (!alive[atk] && this.bomb.state !== 'planted') this.endRound(def, 'elim');
  }

  private endRound(winner: number, reason: EndReason): void {
    if (this.phase !== 'live') return;
    this.act = null;
    if (winner >= 0) {
      this.score[winner]++;
      const loser = 1 - winner;
      const lost = lossPay(this.lossStreak[loser]);
      this.lossStreak[loser] = Math.min(ECO.steps, this.lossStreak[loser] + 1); this.lossStreak[winner] = Math.max(0, this.lossStreak[winner] - 1);
      for (const c of this.clients.values()) {
        const won = c.p.team === winner;
        const gain = won ? (reason === 'boom' || reason === 'defuse' ? ECO.bomb : ECO.win)
          // TR vivo quando o tempo acaba sem plantar não recebe nada
          : this.mode.bomb && reason === 'time' && c.p.alive ? 0 : lost + (this.bomb.state === 'defused' && this.side(c.p.team) === 0 ? ECO.planted : 0);
        this.pay(c.p, gain);
        this.emit({ k: 'round', winner, reason, report: this.reports, money: gain }, c.p.id);
      }
    } else {
      for (const c of this.clients.values()) { this.pay(c.p, lossPay(1)); this.emit({ k: 'round', winner, reason, report: this.reports, money: lossPay(1) }, c.p.id); }
    }
    this.setPhase('post', POST_TIME);
  }

  private finish(winner: number, reason: EndReason): void {
    this.winner = winner;
    this.setPhase('over', 1e9);
    this.act = null;
    this.rematch.clear();
    this.emit({ k: 'over', winner, reason });
  }

  // --------------------------------------------------------------- granadas

  private throwNade(c: Client, kind: NadeId, strength: number): void {
    const p = c.p, b = throwNade(this.world, eyePos(p), p.yaw, p.pitch, p.vel, strength);
    this.nades.push({ id: this.nextId++, kind, owner: p.id, ...b, born: this.time, next: this.time + 1.5 });
    c.protUntil = 0;
    this.emit({ k: 'throw', p: p.id, kind });
  }

  private boxes(but: number): Box[] {
    return [...this.clients.values()].filter((c) => c.p.alive && c.p.id !== but).map(({ p }) => ({
      min: v3(p.pos.x - HULL, p.pos.y, p.pos.z - HULL), max: v3(p.pos.x + HULL, p.pos.y + (p.mv.ducked ? CROUCH_H : STAND_H), p.pos.z + HULL),
    }));
  }

  private stepNades(): void {
    const t = this.time;
    for (const n of [...this.nades]) {
      const age = t - n.born, r = stepNade(this.world, n, this.boxes(age < 0.3 ? n.owner : -1));
      if (r.bounced > 1.2) { this.emit({ k: 'bounce', pos: clone(n.pos) }); this.noise(n.pos, 16, n.owner, 'other'); }
      const fire = n.kind === 'molotov' || n.kind === 'inc';
      // molotov quebra no chão (até 30 graus) ou em 2 s no ar; HE e luz em 1,5 s; fumaça e chamariz quando param
      if (fire ? (r.floor && r.floor.y >= Math.cos(Math.PI / 6)) || age >= 2 : n.kind === 'he' || n.kind === 'flash' ? age >= 1.5 : false) { this.detonate(n); continue; }
      if (!fire && t >= n.next && (n.kind === 'smoke' || n.kind === 'decoy')) { n.next = t + 0.2; if (n.rest || age > 12) this.detonate(n); }
    }
    this.smokes = this.smokes.filter((s) => s.end > t);
    this.fires = this.fires.filter((f) => f.end > t);
    for (const f of this.fires) {
      // as chamas se espalham aos poucos
      f.r = lerp(1.1, 3.1, clamp((t - f.start) / 1.6, 0, 1));
      if (t < f.next) continue;
      f.next = t + 0.2;
      for (const c of this.clients.values()) {
        const p = c.p;
        if (!p.alive || Math.abs(p.pos.y - f.pos.y) > 1.2 || dist2d(p.pos, f.pos) > f.r + 0.2) continue;
        if (!this.world.clear(v3(f.pos.x, f.pos.y + 0.4, f.pos.z), v3(p.pos.x, p.pos.y + 0.5, p.pos.z))) continue;
        const own = this.clients.get(f.owner) ?? null;
        if (own && own !== c && !rival(this.mode, own.p, p)) continue;
        this.hurt(c, own, 8, 0, f.w, { pos: v3(p.pos.x, p.pos.y + 0.5, p.pos.z), dir: v3(0, 1, 0) });
      }
    }
    for (const d of [...this.decoys]) {
      if (t >= d.end) {
        this.decoys = this.decoys.filter((x) => x !== d);
        this.blast(d.pos, 5, 2, this.clients.get(d.owner) ?? null, 'decoy');
        this.emit({ k: 'boom', kind: 'decoy', pos: clone(d.pos) });
      } else if (t >= d.next) {
        const w = WEAPONS[d.w];
        if (d.burst <= 0) d.burst = 1 + Math.floor(this.rand() * (w.auto ? 5 : 2));
        d.burst--; d.next = t + (d.burst > 0 ? Math.max(w.cycle, DT) : 0.6 + this.rand() * 1.8);
        this.emit({ k: 'decoy', pos: clone(d.pos), w: d.w }); this.noise(d.pos, 70, d.owner, 'shot');
      }
    }
  }

  private detonate(n: NadeEnt): void {
    this.nades = this.nades.filter((x) => x !== n);
    const own = this.clients.get(n.owner) ?? null, t = this.time;
    if (n.kind === 'smoke') {
      this.smokes.push({ id: n.id, kind: 'smoke', pos: v3(n.pos.x, n.pos.y + 1.2, n.pos.z), r: SMOKE_R, start: t, end: t + SMOKE_TIME });
      this.fires = this.fires.filter((f) => dist2d(f.pos, n.pos) > SMOKE_R + f.r);
    } else if (n.kind === 'molotov' || n.kind === 'inc') {
      const g = this.world.ground(n.pos, 3.2);
      if (g.fraction < 1 && !this.smokes.some((s) => dist2d(s.pos, n.pos) < s.r)) {
        this.fires.push({ id: n.id, kind: 'fire', pos: v3(g.pos.x, g.pos.y - 0.05, g.pos.z), r: 1.1, start: t, end: t + (n.kind === 'inc' ? 5.5 : 7), owner: n.owner, next: t + 0.1, w: n.kind });
      }
    } else if (n.kind === 'decoy') {
      this.decoys.push({ id: n.id, pos: n.pos, owner: n.owner, w: own?.p.guns[0]?.id ?? own?.p.guns[1]?.id ?? 'glock', end: t + 15, next: t, burst: 0 });
      return;
    } else if (n.kind === 'he') this.blast(n.pos, 99, 350 * U, own, 'he');
    else this.flash(n.pos);
    this.emit({ k: 'boom', kind: n.kind, pos: clone(n.pos) });
    this.noise(n.pos, 45, n.owner, 'other');
  }

  /** Tempos do CS:GO por ângulo até a luz, em segundos: [branco total, até limpar, força]. Perto; caem com a distância até 3000 unidades. */
  private flash(pos: Vec3): void {
    for (const c of this.clients.values()) {
      if (!c.p.alive) continue;
      const e = eyePos(c.p);
      if (!this.world.clear(pos, e)) continue;
      const k = Math.max(0, 1 - dist(pos, e) / (3000 * U)), f = dot(dirFrom(c.p.yaw, c.p.pitch), normalize(sub(pos, e)));
      const [hold, all, power] = f >= 0.6 ? [1.88, 4.87, 1] : f >= 0.3 ? [0.45, 3.4, 1] : f >= -0.2 ? [0.08, 1.95, 0.8] : [0, 0.95, 0.4];
      if (k > 0 && (power >= 0.8 || c.brain)) {
        const seconds = power === 1 ? hold + (all-hold)*0.45 : power >= 0.8 ? 0.92 : 0.24;
        c.blindUntil = Math.max(c.blindUntil, this.time + seconds*k);
      }
      this.emit({ k: 'flash', hold: hold * k, fade: Math.max(0.2, (all - hold) * k), power: power * Math.min(1, 0.35 + k), pos: clone(pos) }, c.p.id);
    }
  }

  private blast(pos: Vec3, dmg: number, radius: number, own: Client | null, w: string): void {
    for (const c of this.clients.values()) {
      const p = c.p;
      if (!p.alive) continue;
      if (own && own !== c && !rival(this.mode, own.p, p)) continue;
      const chest = v3(p.pos.x, p.pos.y + joints(p.crouch).chest, p.pos.z), d = dist(pos, chest);
      if (d > radius) continue;
      const src = v3(pos.x, pos.y + 0.15, pos.z);
      if (w === 'he' && !this.world.clear(src, chest) && !this.world.clear(src, eyePos(p))) continue;
      // queda gaussiana, como em RadiusDamage
      const raw = dmg * Math.exp((-d * d) / (2 * (radius / 3) ** 2)), [hp, ar] = armorSplit(raw, 0.6, 'blast', p.armor, p.helmet);
      this.hurt(c, own, hp, ar, w, { pos: chest, dir: normalize(sub(chest, pos)) });
    }
  }

  /** A linha entre dois pontos cruza fumaça ativa? */
  smoked(a: Vec3, b: Vec3): boolean { return smoked(this.smokes, this.time, a, b); }

  // ------------------------------------------------------------------ bomba

  siteAt(p: Vec3): string {
    for (const s of this.map.sites) if (p.x > s.x0 && p.x < s.x1 && p.z > s.z0 && p.z < s.z1 && Math.abs(p.y - s.y) < (s.tolerance ?? 1)) return s.name;
    return '';
  }

  private stepBomb(): void {
    if (!this.mode.bomb || this.phase !== 'live') return;
    const a = this.act;
    if (a) {
      const c = this.clients.get(a.pid);
      const ok = c?.p.alive && c.p.using && c.p.onGround && (a.type === 'plant' ? c.p.bomb && this.siteAt(c.p.pos) : dist(c.p.pos, this.bomb.pos) < 1.9);
      if (!ok) this.act = null;
      else if (this.time >= a.end) {
        this.act = null;
        if (a.type === 'plant') {
          const f = dirFrom(c!.p.yaw, 0), at = mad(v3(c!.p.pos.x, c!.p.pos.y + 0.3, c!.p.pos.z), f, 0.35);
          const g = this.world.ground(at, 3);
          c!.p.bomb = false;
          if (c!.p.slot === C4_SLOT) { c!.p.slot=bestSlot(c!.p); equip(c!.p); }
          this.pay(c!.p, ECO.act);
          this.bomb = { state: 'planted', pos: v3(g.pos.x, g.pos.y - 0.05, g.pos.z), site: this.siteAt(c!.p.pos), at: this.time, end: this.time + BOMB_TIME };
          this.emit({ k: 'planted', site: this.bomb.site, pos: this.bomb.pos });
        } else {
          this.bomb.state = 'defused'; this.pay(c!.p, ECO.act);
          this.emit({ k: 'defused' });
          this.endRound(c!.p.team, 'defuse');
          return;
        }
      }
    } else {
      for (const c of this.clients.values()) {
        const p = c.p;
        if (!p.alive || !p.using || !p.onGround) continue;
        if (p.bomb && this.siteAt(p.pos)) { this.act = { type: 'plant', pid: p.id, start: this.time, end: this.time + PLANT_TIME }; this.emit({ k: 'planting', p: p.id }); this.noise(p.pos, 18, p.id, 'other'); break; }
        if (this.bomb.state === 'planted' && this.side(p.team) === 1 && dist(p.pos, this.bomb.pos) < 1.7) {
          this.act = { type: 'defuse', pid: p.id, start: this.time, end: this.time + (p.kit ? DEFUSE_KIT : DEFUSE_TIME) };
          this.emit({ k: 'defusing', p: p.id }); this.noise(p.pos, 18, p.id, 'other'); break;
        }
      }
    }
    if (this.bomb.state === 'planted' && this.time >= this.bomb.end) {
      this.bomb.state = 'boom';
      this.emit({ k: 'boom', kind: 'bomb', pos: clone(this.bomb.pos) });
      const atk = this.side(0) === 0 ? 0 : 1;
      this.endRound(atk, 'boom');
      this.blast(this.bomb.pos, 500, 1750 * U, null, 'bomb');
    }
  }

  // ------------------------------------------------------------------- tick

  private stepClient(c: Client, cmd: Cmd): void {
    const p = c.p;
    const ctx: StepCtx = {
      frozen: this.phase === 'freeze' || this.phase === 'wait' || this.phase === 'over',
      locked: this.act?.pid === p.id,
      infiniteReserve: !this.mode.rounds, endless: this.mode.practice, noclip: this.mode.practice,
      others: [...this.clients.values()].filter((o) => o !== c && o.p.alive && (!this.mode.dm || rival(this.mode, o.p, p))).map((o) => o.p),
      onShot: (_, s) => this.fire(c, s, cmd.rt),
      onKnife: (_, heavy, fresh) => this.knife(c, heavy, fresh, cmd.rt),
      onThrow: (_, k, str) => this.throwNade(c, k, str),
      onAlt: () => this.emit({ k: 'alt', p: p.id }),
      onReload: () => { this.emit({ k: 'reload', p: p.id }); this.noise(p.pos, 11, p.id, 'other'); },
      onDry: () => this.emit({ k: 'dry', p: p.id }),
      onLand: (_, v) => {
        this.noise(p.pos, 17, p.id, 'step');
        // acima de 580 u/s machuca; 1024 u/s mata
        if (v > 580 * U) this.hurt(c, null, Math.floor(((v / U - 580) * 100) / (1024 - 580)), 0, 'fall', { pos: clone(p.pos), dir: v3(0, -1, 0) });
      },
      onJump: () => this.noise(p.pos, 12, p.id, 'step'),
    };
    const usePress = cmd.b & Btn.USE && !(p.prevB & Btn.USE);
    c.last = cmd;
    stepPlayer(p, cmd, this.world, DT, ctx);
    if (!p.alive) return;
    const sp = len2d(p.vel);
    // passos fazem barulho acima de 135 u/s, como no CS
    if (p.onGround && sp > RUN_SPEED * 0.54) {
      c.stride += sp * DT;
      if (c.stride > 1.9) { c.stride = 0; this.noise(p.pos, 20, p.id, 'step'); }
    }
    this.pickup(c, !!usePress && !this.useDoor(c, !!ctx.frozen));
  }

  /** Abre ou fecha a porta em que se mira. Bot só abre, e a que estiver no caminho dele. */
  private useDoor(c: Client, frozen: boolean): boolean {
    const p = c.p, l = this.map.doors; if (!l || frozen || this.act?.pid === p.id) return false;
    const i = c.brain ? l.findIndex((d, k) => !(this.doors >> k & 1) && Math.abs(p.pos.z - d.z) < 1.7 && p.pos.x > d.x0 - 0.7 && p.pos.x < d.x1 + 0.7 && Math.abs(p.pos.y - d.y0) < 1.3) : doorAt(l, this.doors, eyePos(p), dirFrom(p.yaw, p.pitch));
    if (i < 0) return false; if (this.time < (this.doorAt[i] ?? 0)) return true;
    const d = l[i], open = !(this.doors >> i & 1), [x0, , z0, x1, , z1] = shutBox(d), R = HULL + 0.04;
    // alguém no vão: a folha não fecha por dentro de ninguém
    if (!open && [...this.clients.values()].some(({ p: q }) => q.alive && q.pos.x > x0 - R && q.pos.x < x1 + R && q.pos.z > z0 - R && q.pos.z < z1 + R && q.pos.y < d.y1 && q.pos.y + STAND_H > d.y0)) return true;
    this.doorAt[i] = this.time + 0.45; this.doors ^= 1 << i; this.world.setDoors(this.doors);
    const pos = v3((d.x0 + d.x1) / 2, d.y0 + 1.1, d.z); this.emit({ k: 'door', i, open, pos }); this.noise(pos, 18, p.id, 'other'); return true;
  }

  private knife(c: Client, heavy: boolean, fresh: boolean, rt: number): void {
    const p = c.p, o = eyePos(p), d = dirFrom(p.yaw, p.pitch), reach = heavy ? 1.35 : 1.7;
    c.protUntil = 0;
    let hit: 0 | 1 | 2 = 0, pos = mad(o, d, reach);
    const wall = this.world.sweep(o, mad(o, d, reach), 0.04, 0.04, 0.04, false);
    for (const v of this.foes(c)) {
      const pose = this.poseAt(v, rt), mid = v3(pose.pos.x, clamp(o.y, pose.pos.y + 0.2, pose.pos.y + STAND_H), pose.pos.z);
      const to = sub(mid, o), L = len(to);
      if (L > reach + 0.35 || dot(normalize(to), d) < 0.72 || !this.world.clear(o, mid)) continue;
      const back = dot(dirFrom(pose.yaw, 0), normalize(v3(to.x, 0, to.z))) > 0.5;
      const raw = heavy ? (back ? 180 : 65) : back ? 90 : fresh ? 40 : 25;
      const [hp, ar] = armorSplit(raw, 0.85, 'chest', v.p.armor, v.p.helmet);
      hit = 1; pos = mad(o, normalize(to), Math.max(0.2, L - 0.25));
      this.emit({ k: 'knife', p: p.id, heavy, hit, pos });
      this.hurt(v, c, hp, ar, 'knife', { pos, dir: d });
      return;
    }
    if (wall.fraction < 1) { hit = 2; pos = wall.pos; }
    this.emit({ k: 'knife', p: p.id, heavy, hit, pos });
  }

  private pickup(c: Client, use: boolean): void {
    const p = c.p;
    if ((this.mode.dm && !this.mode.practice) || this.mode.ladder) return;
    // Coleta independente da troca de arma, inclusive quando os itens se sobrepõem.
    if (this.mode.bomb && !p.kit && this.side(p.team) === 1) {
      const i = this.drops.findIndex(d => d.kit && dist(p.pos,d.pos) < 1 &&
        this.world.clear(v3(p.pos.x,p.pos.y+0.5,p.pos.z),d.pos));
      if (i >= 0) {
        p.kit = true;
        this.drops.splice(i,1);
        this.emit({ k:'pickup', p:p.id });
      }
    }
    let best: DropInfo | null = null, bd = 1.6;
    for (const d of this.drops) {
      const k = dist(p.pos, d.pos);
      if (d.kit) continue;
      if (!d.gun) {
        if (p.id === this.droppedBy && this.time < this.recoverAt) continue;
        if (k < 1 && this.side(p.team) === 0) { p.bomb = true; this.bomb.state = 'carried'; this.drops = this.drops.filter((x) => x !== d); this.emit({ k: 'pickup', p: p.id }); return; }
        continue;
      }
      const slot = WEAPONS[d.gun.id].slot, empty = !p.guns[slot - 1];
      if (empty && slot === 1 && k < 0.9 && p.t > p.drawEnd + 0.3) { best = d; break; }
      if (use && k < bd && (p.guns[slot - 1]?.id !== d.gun.id || p.guns[slot - 1]!.mag + p.guns[slot - 1]!.res < d.gun.mag + d.gun.res)) { bd = k; best = d; }
    }
    if (!best?.gun) return;
    const i = WEAPONS[best.gun.id].slot - 1, old = p.guns[i], g = best;
    this.drops = this.drops.filter((x) => x !== g);
    if (old) this.addDrop(old, v3(p.pos.x, p.pos.y + 0.6, p.pos.z));
    p.guns[i] = best.gun;
    if (p.slot !== i + 1) selectSlot(p, i + 1); else equip(p);
    this.emit({ k: 'pickup', p: p.id });
  }

  tick(): void {
    this.tickN++;
    if (this.reply && this.time >= this.reply.at) {
      const { p, text } = this.reply;
      if (this.clients.has(p)) this.emit({k:'chat',p,text});
      this.reply = null;
    }
    this.heard = this.noises; this.noises = [];
    for (const c of this.clients.values()) {
      if (c.brain) { this.stepClient(c, c.brain.think(this, c)); continue; }
      // até 2 comandos por tick para escoar atrasos, com crédito contra speedhack
      c.credit = Math.min(12, c.credit + 1);
      let n = c.queue.length > 3 ? 2 : 1;
      while (n-- > 0 && c.queue.length && c.credit >= 1) { c.credit--; this.stepClient(c, c.queue.shift()!); }
    }
    this.stepNades();
    this.stepBomb();

    for (const c of this.clients.values()) {
      c.hist.push({ tick: this.tickN, pos: clone(c.p.pos), yaw: c.p.yaw, crouch: c.p.crouch });
      if (c.hist.length > TICK_RATE / 2) c.hist.shift();
      if (this.mode.practice && c.p.alive && !c.p.noclip && c.p.pos.y < -12) this.spawnDm(c); // desligou o voo embaixo do mapa
      if (!this.mode.rounds && !c.p.alive && this.phase === 'live' && this.time >= c.respawnAt) this.spawnDm(c);
    }

    if (this.phase === 'freeze' && this.time >= this.phaseEnd) this.setPhase('live', this.mode.roundTime);
    else if (this.phase === 'live' && this.bomb.state !== 'planted' && this.time >= this.phaseEnd) this.timeUp();
    else if (this.phase === 'post' && this.time >= this.phaseEnd) {
      const w = this.score[0] >= this.target ? 0 : this.score[1] >= this.target ? 1 : -1;
      if (w >= 0) this.finish(w, 'target'); else this.startRound();
    }
  }

  private timeUp(): void {
    if (this.mode.bomb) { this.endRound(this.side(0) === 1 ? 0 : 1, 'time'); return; }
    if (this.mode.rounds) {
      // tempo esgotado no duelo: vence quem tiver mais vida
      const hp = [0, 0];
      for (const c of this.clients.values()) hp[c.p.team] += c.p.alive ? c.p.hp : 0;
      this.endRound(hp[0] === hp[1] ? -1 : hp[0] > hp[1] ? 0 : 1, hp[0] === hp[1] ? 'draw' : 'time');
      return;
    }
    if (this.mode.ffa) { const l = [...this.clients.values()].map((c) => c.p).sort((a, b) => b.kills - a.kills || a.deaths - b.deaths), [a, b] = l; this.finish(!b || a.kills > b.kills || a.deaths < b.deaths ? a.id : -1, 'time'); return; }
    this.finish(this.score[0] === this.score[1] ? -1 : this.score[0] > this.score[1] ? 0 : 1, 'time');
  }

  // --------------------------------------------------------------- snapshot

  pushCmds(id: number, cmds: Cmd[]): void {
    const c = this.clients.get(id);
    if (!c) return;
    for (const m of cmds) {
      if (m.seq <= (c.queue.at(-1)?.seq ?? c.last.seq)) continue;
      c.queue.push(m);
    }
    if (c.queue.length > 32) c.queue.splice(0, c.queue.length - 32);
  }

  /** Um bit por porta aberta, e quando cada uma aceita outro toque. */
  doors = 0; private doorAt: number[] = [];
  info(): MatchInfo {
    return {
      phase: this.phase, mode: this.mode.id, round: this.round, score: [...this.score], target: this.target, time: this.time, phaseEnd: this.phaseEnd,
      sides: [...this.sides], bomb: this.bomb, act: this.act, winner: this.winner, again: [...this.rematch], ready: [...this.ready], lossStreak: [...this.lossStreak], free: this.free, slots: [...this.slots], doors: this.doors,
    };
  }

  snapshot(id: number): Snapshot {
    const me = this.clients.get(id);
    const players: PublicPlayer[] = [];
    for (const c of this.clients.values()) {
      const p = c.p, ally = !me || !rival(this.mode, p, me.p), g = ally ? activeGun(p) : null;
      players.push({
        id: p.id, name: p.name, team: p.team, bot: p.bot, alive: p.alive, pos: p.pos, vel: p.vel, yaw: p.yaw, pitch: p.pitch, crouch: p.crouch,
        ground: p.onGround, blinded: c.blindUntil > this.time, w: activeId(p), knife: p.knife, alt: !!activeGun(p)?.alt, shots: p.shots, reloading: p.reloadEnd > 0, zoom: p.zoom, pin: p.pin, using: this.act?.pid === p.id,
        bomb: p.bomb, helmet: p.helmet, armor: p.armor > 0, hp: ally ? p.hp : 0, ap: ally ? p.armor : 0, mag: g?.mag ?? 0, res: g?.res ?? 0, px: ally ? p.px : 0, py: ally ? p.py : 0, kills: p.kills, deaths: p.deaths, level: p.level, prot: this.time < c.protUntil, ping: c.ping,
      });
    }
    const ev = me?.outbox ?? [];
    if (me) me.outbox = [];
    return {
      tick: this.tickN, ack: me?.last.seq ?? 0, you: me?.p ?? null, players, m: this.info(),
      nades: this.nades.map(({ id: i, kind, pos, vel }) => ({ id: i, kind, pos, vel })),
      decoys: this.decoys.map((d) => d.pos),
      zones: [...this.smokes, ...this.fires.map(({ id: i, kind, pos, r, start, end }) => ({ id: i, kind, pos, r, start, end }))],
      drops: this.drops, ev, shop: { open: !!me && this.canBuy(me), side: me && this.split ? this.side(me.p.team) : -1, sell: !me ? [] : this.free ? [...this.kit(me).nades, ...(this.kit(me).zeus ? ['zeus'] : [])] : me.bought.filter((x) => this.refundable(me, x.id)).map((x) => x.id) },
    };
  }
}
