import { VillaPlan, playOf } from './villaPlan.ts';
import { type Vec3, clone, dist, dist2d, rng, v3 } from './math.ts';
import { BOMB_TIME, DEFUSE_KIT, DEFUSE_TIME, type Client, type Match } from './match.ts';
import type { Nav } from './nav.ts';
import { RUN_SPEED } from './constants.ts';

/** Lugar bom para segurar: de onde se fica e para onde se olha. */
export interface Spot { n: number; pos: Vec3; look: Vec3[] }
/** Entrada de um ponto: a rota inteira, onde a equipe se junta sem ser vista e onde o ponto começa a aparecer. */
interface Entry { route: number[]; stage: Vec3; gate: number; /** Posto da defesa que vê a rota primeiro: é nele que caem a fumaça e a luz. */ watch: Vec3 | null }
interface SiteInfo { center: Vec3; inside: number[]; plants: Vec3[]; entries: Entry[]; holds: Spot[]; /** Por onde a defesa volta. */ back: Vec3; choke: Vec3 }

const cache = new WeakMap<Nav, Tactics>();
/** Leitura tática do mapa, tirada da malha: entradas, cobertura e ângulos. Nenhum mapa precisa de anotação. */
export class Tactics {
  sites: SiteInfo[] = [];
  /** Lugar disputado no meio e quem o vigia do lado da defesa. */
  mid: { gate: Vec3; holds: Spot[] };
  /** Rotas de uma base à outra, para o duelo. */
  lanes: number[][];
  readonly nav: Nav;
  private hide: Float32Array;

  static of(nav: Nav, m: Match): Tactics { let t = cache.get(nav); if (!t) cache.set(nav, (t = new Tactics(nav, m))); return t; }

  private constructor(nav: Nav, m: Match) {
    this.nav = nav; const map = m.map, [T, C] = m.mode.bomb ? map.bombSpawns : map.spawns, t0 = T[0], c0 = C[0], ft = nav.field(t0), fc = nav.field(c0), r = rng(77);
    // exposição: de quantos pontos sorteados se é visto; pouco visto é um bom esconderijo
    const probe = Array.from({ length: 46 }, () => nav.random(r).i); this.hide = Float32Array.from(nav.nodes, (n) => probe.reduce((s, p) => s + (nav.sees(n.i, p) ? 1 : 0), 0) / probe.length);
    this.lanes = nav.routes(t0, c0, 3);
    for (const s of map.sites) {
      const center = v3((s.x0 + s.x1) / 2, s.y, (s.z0 + s.z1) / 2), inside = nav.nodes.filter((n) => n.pos.x > s.x0 + 0.5 && n.pos.x < s.x1 - 0.5 && n.pos.z > s.z0 + 0.5 && n.pos.z < s.z1 - 0.5 && Math.abs(n.pos.y - s.y) < 0.8).map((n) => n.i);
      const spread = (list: number[], gap: number, max: number): number[] => { const o: number[] = []; for (const i of list) if (o.length < max && o.every((j) => dist2d(nav.nodes[i].pos, nav.nodes[j].pos) > gap)) o.push(i); return o; };
      const plants = spread([...inside].sort((a, b) => this.hide[a] - this.hide[b]), 3, 4).map((i) => nav.nodes[i].pos);
      const entries: Entry[] = [];
      for (const route of nav.routes(t0, center, 6)) {
        // passar pela base da defesa não é uma entrada
        if (route.some((i) => C.some((q) => dist2d(nav.nodes[i].pos, q) < 7))) continue;
        let g = route.findIndex((i, k) => k > 3 && inside.filter((j) => nav.sees(i, j)).length > inside.length * 0.2); if (g < 0) g = Math.floor(route.length * 0.75);
        // junta a equipe uns 5 m antes, num trecho que o ponto não vê
        const st = Math.max(2, g - 3); if (entries.every((e) => dist2d(nav.nodes[e.gate].pos, nav.nodes[route[g]].pos) > 6)) entries.push({ route, stage: nav.nodes[route[st]].pos, gate: route[g], watch: null });
        if (entries.length >= 4) break;
      }
      const near = nav.around(center, 0, 24).filter((n) => fc[n.i] < ft[n.i] + 6 && n.links.length > 2), used: number[] = [], holds: Spot[] = [];
      for (let round = 0; round < 3; round++) for (const e of entries) {
        const best = near.map((n) => ({ n, s: this.hold(n.i, e.gate, entries.map((q) => q.gate), used) })).sort((a, b) => b.s - a.s)[0];
        if (best && best.s > 0) { used.push(best.n.i); const seen = entries.filter((q) => nav.sees(best.n.i, q.gate)).map((q) => q.gate); holds.push({ n: best.n.i, pos: best.n.pos, look: [e.gate, ...seen.filter((q) => q !== e.gate)].map((q) => nav.nodes[q].pos) }); }
      }
      // último trecho da volta da defesa: onde se espera os outros antes de retomar, e onde a fumaça do ataque isola
      const ret = nav.route(c0, center) ?? [], at = ret.findIndex((i) => dist2d(nav.nodes[i].pos, center) < 21), k = ret.findIndex((i) => dist2d(nav.nodes[i].pos, center) < 13);
      this.sites.push({ center, inside, plants: plants.length ? plants : [center], entries, holds, back: nav.nodes[ret[Math.max(0, at)]]?.pos ?? center, choke: nav.nodes[ret[Math.max(0, k)]]?.pos ?? center });
    }
    const main = this.lanes[0] ?? [], g = main.find((i) => fc[i] < ft[i] * 1.15) ?? main[0] ?? 0, mids = nav.nodes.filter((n) => fc[n.i] < ft[n.i] * 0.7 && dist2d(n.pos, nav.nodes[g].pos) < 34), used: number[] = [], holds: Spot[] = [];
    for (let i = 0; i < 3; i++) { const b = mids.map((n) => ({ n, s: this.hold(n.i, g, [g], used) })).sort((a, b) => b.s - a.s)[0]; if (b && b.s > 0) { used.push(b.n.i); holds.push({ n: b.n.i, pos: b.n.pos, look: [nav.nodes[g].pos] }); } }
    this.mid = { gate: nav.nodes[g]?.pos ?? v3(), holds };
    // onde esperar: o último trecho da rota que nenhum posto da defesa vigia
    const eyes = [...holds, ...this.sites.flatMap((s) => s.holds)];
    for (const s of this.sites) for (const e of s.entries) {
      const sees = (i: number) => eyes.find((h) => dist2d(h.pos, nav.nodes[i].pos) < 42 && nav.sees(h.n, i)), k = e.route.findIndex((i, q) => q > 3 && sees(i)), at = e.route.indexOf(e.gate), n = Math.max(3, Math.min(k > 0 ? k - 1 : at, at - 2));
      e.stage = nav.nodes[e.route[n]].pos; e.watch = (k > 0 && sees(e.route[k])?.pos) || null;
    }
  }

  /** Nota de um lugar para vigiar a entrada `gate`: distância confortável, exposto a pouca coisa e com onde se esconder a um passo. */
  private hold(i: number, gate: number, all: number[], used: number[]): number {
    const nav = this.nav, n = nav.nodes[i], d = dist2d(n.pos, nav.nodes[gate].pos); if (d < 7 || d > 32 || !nav.sees(i, gate) || used.some((u) => dist2d(nav.nodes[u].pos, n.pos) < 4.5)) return -1;
    const seen = all.filter((g) => nav.sees(i, g)).length, cover = n.links.filter((j) => !nav.sees(j, gate)).length;
    return 3 - Math.abs(d - 16) * 0.07 - this.hide[i] * 4 - (seen - 1) * 0.35 + Math.min(2, cover) * 0.7 + (n.links.length < 8 ? 0.5 : 0) + n.pos.y * 0.25;
  }
  /** Lugares para proteger a bomba plantada, longe uns dos outros. */
  guard(at: Vec3, from: Vec3, r: () => number): Spot[] {
    const nav = this.nav, w = nav.nearest(at), f = nav.nearest(from), out: Spot[] = []; if (!w) return out;
    const l = nav.around(at, 4, 22).filter((n) => nav.sees(n.i, w.i)).map((n) => ({ n, s: -this.hide[n.i] * 5 + (n.links.some((j) => !nav.sees(j, w.i)) ? 1.2 : 0) + (f && nav.sees(n.i, f.i) ? 0.6 : 0) - Math.abs(dist2d(n.pos, at) - 12) * 0.05 + r() * 0.7 })).sort((a, b) => b.s - a.s);
    for (const { n } of l) if (out.length < 8 && out.every((o) => dist2d(o.pos, n.pos) > 5)) out.push({ n: n.i, pos: n.pos, look: [at, from] });
    return out;
  }
  /** Esconderijo a poucos passos, fora da visão de `foe`. */
  cover(at: Vec3, foe: Vec3): Vec3 | null {
    const nav = this.nav, s = nav.nearest(at), f = nav.nearest(foe); if (!s || !f) return null; let ring = [s.i]; const seen = new Set(ring);
    for (let hop = 0; hop < 4; hop++) { const ok = ring.filter((i) => !nav.sees(i, f.i)).sort((a, b) => dist2d(nav.nodes[b].pos, foe) - dist2d(nav.nodes[a].pos, foe)); if (ok.length) return nav.nodes[ok[0]].pos; ring = ring.flatMap((i) => nav.nodes[i].links).filter((i) => !seen.has(i) && (seen.add(i), true)); }
    return null;
  }
}

export type OrderKind = 'ir' | 'segurar' | 'juntar' | 'plantar' | 'desarmar' | 'pegar' | 'cacar' | 'salvar';
/** Tarefa de um bot. `key` muda quando a tarefa muda. */
export interface Order { kind: OrderKind; key: string; to: Vec3; via?: number[]; look?: Vec3[]; site?: number; quiet?: boolean; /** Ângulos a conferir na entrada. */ check?: Vec3[]; /** Alvo e tipo da granada de abertura. */ smoke?: Vec3; flash?: Vec3; fire?: Vec3; frag?: Vec3; priority?: 'inc'|'smoke'|'flash'|'he' }
export interface Intel { pos: Vec3; t: number; seen: boolean; bomb?: boolean }
export type Buy = 'eco' | 'forca' | 'cheia' | 'pistola';

const FAR = v3(1e6, 0, 1e6);
const store = new WeakMap<Match, Map<number, Squad>>();

/** Uma equipe de bots: divide a informação, escolhe a jogada da rodada e entrega uma tarefa a cada um. */
export class Squad {
  readonly tac: Tactics;
  /** Última posição conhecida de cada adversário; o que um vê todos sabem. */
  intel = new Map<number, Intel>();
  orders = new Map<number, Order>();
  rescue = -1;
  buy: Buy = 'cheia'; awp = -1;
  private nav: Nav; private team: number; private r: () => number; private round = -1; private next = 0; private radioAt = 0;
  private villa?: VillaPlan;
  private lastAttack = -1; private repeats = 0;
  private launch = 0;
  private stage: 'espalhar' | 'juntar' | 'entrar' | 'depois' = 'espalhar'; private stageAt = 0; private wait = 0; private site = 0; private lanes: number[] = []; private rush = false; private taste: number[] = []; private seenBy: number[] = [];
  private post = new Map<number, number>(); private spots: Spot[] = []; private retake = false; private plantAt: Vec3 | null = null; private dropAt = 0; private lost = 0; private strength = 0;

  /** Cada um por si: `solo` é o jogador, e a equipe é só ele. */
  private solo = -1;
  static of(nav: Nav, m: Match, team: number, solo = -1): Squad { const k = solo < 0 ? team : 100 + solo; let s = store.get(m); if (!s) store.set(m, (s = new Map())); let q = s.get(k); if (!q) { s.set(k, (q = new Squad(nav, m, team))); q.solo = solo; } return q; }
  private constructor(nav: Nav, m: Match, team: number) { this.nav = nav; this.team = team; this.tac = Tactics.of(nav, m); this.r = rng(m.planSeed + m.tickN * 31 + team * 977 + 5 + Math.floor(m.map.solids.length)); this.taste = m.map.sites.map(() => 1); this.seenBy = m.map.sites.map(() => 1); }

  private mates(m: Match): Client[] { return [...m.clients.values()].filter((c) => (this.solo < 0 ? c.p.team === this.team : c.p.id === this.solo) && c.p.alive); }
  private bots(m: Match): Client[] { return this.mates(m).filter((c) => c.brain); }
  private pick<T>(l: T[]): T { return l[Math.floor(this.r() * l.length)]; }
  private weigh(w: number[]): number { let x = this.r() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < w.length; i++) if ((x -= w[i]) <= 0) return i; return w.length - 1; }

  /** Nome do lugar, se o mapa tiver. */
  static place(m: Match, p: Vec3): string { let best = '', area = Infinity; for (const z of m.map.places ?? []) { const a = (z.x1 - z.x0) * (z.z1 - z.z0); if (a < area && p.x > z.x0 && p.x < z.x1 && p.z > z.z0 && p.z < z.z1) { area = a; best = z.name; } } return best || m.siteAt(p); }
  private say(m: Match, c: Client | undefined, text: string, gap = 3): void {
    if (!c || this.solo >= 0 || m.time < this.radioAt) return; this.radioAt = m.time + gap;
    for (const o of m.clients.values()) if (o.p.team === this.team && !o.brain) m.emit({ k: 'radio', p: c.p.id, text }, o.p.id);
  }

  /** Alguém da equipe viu ou ouviu um adversário. */
  report(m: Match, by: Client, foe: Client, pos: Vec3, seen: boolean): void {
    const was = this.intel.get(foe.p.id); if (!seen && was?.seen && m.time - was.t < 1.5) return;
    this.intel.set(foe.p.id, { pos: clone(pos), t: m.time, seen, bomb: seen && foe.p.bomb });
    if (seen && (!was || m.time - was.t > 6 || !was.seen) && m.mode.bomb) { const z = Squad.place(m, pos); if (z) this.say(m, by, foe.p.bomb ? `Bomba vista: ${z}` : `Inimigo: ${z}`); }
  }
  /** Quantos adversários estão por perto de cada ponto, pelo que a equipe sabe. */
  private threat(m: Match): number[] {
    return this.tac.sites.map((s, k) => { let n = 0; for (const [id, i] of this.intel) { const f = m.clients.get(id), age = m.time - i.t; if (!f?.p.alive || age > 9) continue; const d = this.tac.sites.map((q) => Math.min(dist2d(i.pos, q.center), ...q.entries.map((e) => dist2d(i.pos, this.nav.nodes[e.gate].pos)))); if (d[k] === Math.min(...d) && d[k] < 30) n += (i.seen ? 1 : 0.5) * (i.bomb && i.seen ? 2.5 : 1) * (1 - age / 14); } return n; });
  }

  update(m: Match): void {
    if (m.round !== this.round) this.begin(m);
    this.villa?.listen(m,this.team);
    if (m.time < this.next) return; this.next = m.time + 0.25;
    for (const [id, i] of this.intel) if (!m.clients.get(id)?.p.alive || m.time - i.t > 14) this.intel.delete(id);
    if (!m.mode.rounds || m.phase === 'over') return;
    if (m.mode.bomb && this.tac.sites.length) { if (m.side(this.team) === 0) this.attack(m); else this.defend(m); } else this.duel(m);
  }

  private begin(m: Match): void {
    // aprende: o ponto que deu certo volta a ser escolhido; o que falhou esfria
    if (this.round > 0 && m.mode.bomb && this.taste.length) { const n = m.score[this.team]; this.taste[this.site] = Math.min(3, Math.max(0.4, this.taste[this.site] * (n > this.lost ? 1.25 : 0.75))); }
    const play = playOf(m.map); this.villa = play && new VillaPlan(m.round, m.side(this.team) === 0 ? m.planSeed : Math.imul(m.planSeed ^ m.round, 0x45d9f3b) >>> 8, play);
    this.lost = m.score[this.team]; this.round = m.round; this.intel.clear(); this.orders.clear(); this.post.clear(); this.retake = false; this.plantAt = null; this.spots = [];
    const all = this.mates(m), n = all.length, cash = all.reduce((s, c) => s + c.p.money, 0) / Math.max(1, n); this.strength = n;
    const half = m.round === 1 || m.round === m.target; this.buy = m.free ? 'cheia' : half ? 'pistola' : cash >= 3700 ? 'cheia' : m.score[1 - this.team] === m.target - 1 || (cash > 2300 && this.r() < 0.4) ? 'forca' : 'eco';
    // Escolha antes das compras individuais, mesmo no pistol.
    const funds = (c:Client) => c.p.money - (c.p.kit ? 0 : 400) - (c.p.nades.smoke ? 0 : 300);
    this.rescue = m.mode.bomb && m.side(this.team) === 1
      ? this.bots(m).filter(c => m.free || funds(c)>=0).sort((a,b)=>funds(b)-funds(a))[0]?.p.id ?? -1 : -1;
    const rich = this.bots(m).filter((c) => m.free || c.p.money >= 5800); this.awp = rich.length && this.r() < 0.7 ? this.pick(rich).p.id : -1;
    if (m.mode.bomb && this.tac.sites.length) {
      this.site = this.weigh(this.taste);
      if (this.villa && m.side(this.team) === 0) {
        if (this.repeats >= 2 && this.site === this.lastAttack) this.site = 1 - this.site;
        this.repeats = this.site === this.lastAttack ? this.repeats + 1 : 1;
        this.lastAttack = this.site;
      }
      this.rush = this.r() < (this.buy === 'eco' || this.buy === 'pistola' ? 0.4 : 0.2) || n < 3 && this.r() < 0.5;
      this.launch = 0;
      if (m.map.id === 'cais' && n >= 3) this.rush = m.round === 1 || this.r() < 0.76;
      this.lanes = this.choose(n); this.stage = this.rush || n < 3 ? 'juntar' : 'espalhar'; this.wait = 9 + this.r() * 14; this.stageAt = m.time + m.mode.freeze;
    }
  }
  /** Quais entradas usar: uma só na pressa, duas quando há gente para dividir. */
  private choose(n: number): number[] { const e = this.tac.sites[this.site].entries.map((_, i) => i); for (let i = e.length - 1; i > 0; i--) { const j = Math.floor(this.r() * (i + 1)); [e[i], e[j]] = [e[j], e[i]]; } return e.slice(0, this.rush || n < 4 ? 1 : 2); }
  private set(c: Client, o: Order): void { const was = this.orders.get(c.p.id); if (was?.key !== o.key) this.orders.set(c.p.id, o); }
  private left(m: Match): number { return m.phase === 'live' ? m.phaseEnd - m.time : m.mode.roundTime; }

  // ------------------------------------------------------------- ataque
  private attack(m: Match): void {
    const bots = this.bots(m), all = this.mates(m), b = m.bomb, sites = this.tac.sites, t = m.time; if (!all.length) return;
    if (b.state === 'planted') {
      const enemy = v3(m.map.bombSpawns[1][0].x, 0, m.map.bombSpawns[1][0].z); if (this.stage !== 'depois') { this.stage = 'depois'; this.spots = this.tac.guard(b.pos, this.tac.sites.find((s) => dist2d(s.center, b.pos) < 25)?.choke ?? enemy, this.r); this.say(m, bots[0], 'Bomba plantada, segura o ponto', 2); }
      if (this.villa?.crossfire) { this.villa.afterPlant(m,bots,(c,o)=>this.set(c,o)); return; }
      bots.forEach((c, i) => { const s = this.spots[i % Math.max(1, this.spots.length)]; this.set(c, { kind: 'segurar', key: `pos${i % Math.max(1, this.spots.length)}`, to: s?.pos ?? b.pos, look: s?.look ?? [b.pos] }); }); return;
    }
    const carrier = all.find((c) => c.p.bomb); if (b.state !== 'dropped') this.dropAt = 0;
    // quem está mais perto busca a bomba caída, os outros dão cobertura
    if (b.state === 'dropped') {
      const near = [...bots].sort((x, y) => dist(x.p.pos, b.pos) - dist(y.p.pos, b.pos)), at = clone(b.pos), k = `${Math.round(at.x)},${Math.round(at.z)}`, w = this.tac.guard(b.pos, this.tac.sites[this.site].center, this.r);
      const go = !!this.dropAt && (t - this.dropAt > 5 || near.filter((c) => dist2d(c.p.pos, b.pos) < 14).length >= Math.min(3, near.length) || near.length < 2 || this.left(m) < 25); this.dropAt ||= t;
      near.forEach((c, i) => { if (!i && !go) this.set(c, { kind: 'segurar', key: `espera${k}`, to: this.tac.cover(c.p.pos, b.pos) ?? c.p.pos, look: [at] }); else if (!i) { this.set(c, { kind: 'pegar', key: `pegar${k}`, to: at }); this.say(m, c, 'Vou pegar a bomba', 6); } else if (!this.orders.get(c.p.id)?.key.startsWith(`cobre${k}`)) this.set(c, { kind: 'segurar', key: `cobre${k}`, to: w[i - 1]?.pos ?? at, look: w[i - 1]?.look ?? [at] }); }); return;
    }
    // com um humano levando a bomba, a jogada segue para onde ele for
    if (carrier && !carrier.brain && m.phase === 'live') { const d = sites.map((s) => dist2d(s.center, carrier.p.pos)), k = d.indexOf(Math.min(...d)); if (d[k] < 26 && k !== this.site) { this.site = k; this.lanes = this.choose(all.length); this.stage = 'entrar'; this.stageAt = t; } }
    if (this.villa && bots.length && this.stage!=='entrar') {
      this.villa.attack(m,bots,carrier,this.site,(c,o)=>this.set(c,o),msg=>this.say(m,bots[0],msg,3));
      return;
    }
    const left = this.left(m), hurry = left < 38 || all.length < this.strength * 0.5;
    if (this.stage === 'espalhar') {
      if (m.phase === 'live' && (t - this.stageAt > this.wait || hurry)) {
        // depois de sondar, vai para onde a defesa mostrou menos gente
        const th = this.threat(m), low = th.indexOf(Math.min(...th)); if (Math.max(...th) - th[low] > 0.7) this.site = low; this.lanes = this.choose(all.length); this.stage = 'juntar'; this.stageAt = t;
        this.say(m, bots[0], `Vamos ${m.map.sites[this.site].name}`, 4);
      } else {
        const looks = sites.flatMap((s, k) => s.entries.map((e, i) => ({ e, k, i })));
        bots.forEach((c, i) => { const q = c === carrier ? looks.find((o) => o.k === this.site) : looks[(i * 2 + this.round) % looks.length]; if (q) this.set(c, { kind: 'segurar', key: `sonda${q.k}${q.i}`, to: q.e.stage, via: q.e.route, look: [this.nav.nodes[q.e.gate].pos], site: q.k }); }); return;
      }
    }
    const s = sites[this.site], ent = this.lanes.map((i) => s.entries[i]).filter(Boolean); if (!ent.length) ent.push({ route: this.nav.route(all[0].p.pos, s.center) ?? [], stage: s.back, gate: this.nav.nearest(s.center)?.i ?? 0, watch: null });
    if (this.stage === 'juntar' && m.map.id === 'cais' && this.rush && bots.length >= 2 && carrier?.brain) {
      const side = s.center.x > 0 ? 1 : -1;
      const point = (x:number,z:number) => v3(side*x,0,z);
      const team = [...bots.filter(c=>c!==carrier), carrier];
      const positions = [point(26,5),point(29,6),point(27,7.2),point(31,7.4),point(26,8.6)];
      const stack = team.filter(c=>dist2d(c.p.pos,point(28,7))<5);
      if (!this.launch && m.phase === 'live' && (stack.length === team.length || t-this.stageAt>18))
        this.launch = t + 0.8;
      if (!this.launch || t < this.launch + 3.25) {
        const fire = this.launch && t >= this.launch;
        team.forEach((c,i)=>{
          const role = i%5;
          const grenade = c===carrier ? {} : [
            { smoke:point(18,-22) }, { fire:point(33,-20) },
            { flash:point(30,-15) }, { smoke:point(19,-8) }, {}
          ][role];
          this.set(c,{kind:fire?'segurar':'juntar',key:'cais'+this.site+'-'+i+'-'+!!fire,
            to:positions[role],look:[point(29,-17),point(24,-9)],site:this.site,...grenade});
        });
        return;
      }
      this.stage='entrar'; this.stageAt=t;
      this.say(m,bots[0],'Entrando no '+m.map.sites[this.site].name,3);
    }
    if (this.stage === 'juntar') {
      const here = bots.filter((c) => ent.some((e) => dist2d(e.stage, c.p.pos) < 6)).length;
      if (m.phase === 'live' && (here >= Math.ceil(bots.length * 0.75) || hurry && left < 26 || t - this.stageAt > (this.rush ? 14 : 24) || this.threat(m)[this.site] > 0 && here > 0 && t - this.stageAt > 4)) { this.stage = 'entrar'; this.stageAt = t; this.say(m, bots[0], `Entrando no ${m.map.sites[this.site].name}`, 3); }
      else { bots.forEach((c, i) => { const e = ent[c === carrier ? 0 : i % ent.length]; this.set(c, { kind: 'juntar', key: `junta${this.site}${ent.indexOf(e)}`, to: e.stage, via: e.route, look: [this.nav.nodes[e.gate].pos], site: this.site, quiet: !this.rush && !hurry, ...this.opening(i, s, e) }); }); return; }
    }
    if (this.stage === 'entrar') {
      const th = this.threat(m), inside = all.some((c) => m.siteAt(c.p.pos));
      this.plantAt ??= m.map.id === 'cais' ? (s.center.x > 0 ? v3(25,0,-12.5) : v3(-28,0,-15.5)) : this.pick(s.plants); const spots = this.spots.length ? this.spots : (this.spots = this.tac.guard(this.plantAt, s.choke, this.r));
      const lead = bots.filter((c) => c !== carrier), check = s.holds.map((h) => h.pos), go = t - this.stageAt;
      lead.forEach((c, i) => { const q = spots[i % Math.max(1, spots.length)]; this.set(c, { kind: 'ir', key: `entra${this.site}${i}`, to: q?.pos ?? s.center, look: [s.choke, s.back], check, site: this.site, ...(this.launch ? {} : this.opening(i, s, ent[i % ent.length])) }); });
      // a bomba entra atrás dos primeiros
      if (carrier?.brain) { if (go > (this.launch ? 0.65 : 2.2) || lead.length < 2 || inside) this.set(carrier, { kind: 'plantar', key: `planta${this.site}`, to: this.plantAt, check, site: this.site }); else if (!this.launch) this.set(carrier, { kind: 'juntar', key: `junta${this.site}0`, to: ent[0].stage, via: ent[0].route, look: [this.nav.nodes[ent[0].gate].pos], site: this.site }); }
      // entrada travada: se perdeu gente e ninguém pisou no ponto, tenta o outro
      if (sites.length > 1 && !inside && go > 9 && left > 45 && all.length <= this.strength - 2 && all.length > 1 && th[this.site] >= 2) { this.launch = 0; this.site = 1 - this.site; this.strength = all.length; this.lanes = this.choose(all.length); this.plantAt = null; this.spots = []; this.stage = 'juntar'; this.stageAt = t; this.say(m, bots[0], `Travou, vira para o ${m.map.sites[this.site].name}`, 3); }
    }
  }

  /** Granada de abertura de cada um: fumaça isola a volta da defesa, luz e fogo tiram quem segura o ponto. */
private opening(i: number, s: SiteInfo, e: Entry): Pick<Order, 'smoke' | 'flash' | 'fire'> { const h = s.holds, w = e.watch, at = (k: number) => h[k % Math.max(1, h.length)]?.pos; return i % 3 === 0 ? { smoke: w ?? s.choke, flash: at(i) } : i % 3 === 1 ? { flash: w ?? at(i), fire: at(i + 1) } : { fire: w ?? at(i), smoke: s.choke }; }

  // ------------------------------------------------------------- defesa
  private defend(m: Match): void {
    const bots = this.bots(m), all = this.mates(m), b = m.bomb, sites = this.tac.sites, t = m.time; if (!bots.length) return;
    if (b.state === 'planted') {
      const k = Math.max(0, sites.findIndex((s) => dist2d(s.center, b.pos) < 25)), s = sites[k], left = b.end - t, far = (c: Client) => this.nav.length(this.nav.path(c.p.pos, b.pos)) / (RUN_SPEED * 0.86), need = (c: Client) => (c.p.kit ? DEFUSE_KIT : DEFUSE_TIME);
      const foes = [...m.clients.values()].filter((c) => c.p.team !== this.team && c.p.alive).length, eta = new Map(bots.map((c) => [c, far(c)] as const)), can = bots.filter((c) => eta.get(c)! + need(c) + 0.4 < left);
      if (!this.retake) {
        // espera companheiro na entrada, mas nunca a ponto de faltar tempo
        const here = bots.filter((c) => dist2d(c.p.pos, b.pos) < 24).length, slack = Math.min(...bots.map((c) => need(c))) + 9; if (here >= Math.min(bots.length, Math.max(2, foes)) || left < slack + 6 || t - b.at > BOMB_TIME * 0.35) { this.retake = true; this.say(m, bots[0], 'Retomada, juntos', 3); }
      }
      if (!can.length && !m.free && foes && m.act?.type !== 'defuse') { bots.forEach((c) => this.set(c, { kind: 'salvar', key: 'salvar', to: this.farthest(b.pos, c.p.pos) })); this.say(m, bots[0], 'Sem tempo, salvando a arma', 8); return; }
      if (this.villa && !this.retake && foes && !m.act) {
        const court=this.villa.play.courts[b.site==='A'?0:1];
        bots.forEach((c,i)=>this.set(c,{kind:'juntar',key:'regroup'+i,to:court.recover[i%4],
          look:[court.entry,court.short],quiet:left>22}));
        return;
      }
      if (this.villa) {
        this.villa.retake(m,bots,(c,o)=>this.set(c,o),eta,foes);
        return;
      }
      const who = [...bots].sort((x, y) => (eta.get(x)! + need(x)) - (eta.get(y)! + need(y)))[0], human = all.find((c) => !c.brain && m.act?.pid === c.p.id); if (!this.spots.length) this.spots = this.tac.guard(b.pos, s.entries[0] ? this.nav.nodes[s.entries[0].gate].pos : s.center, this.r);
      const check = this.spots.map((q) => q.pos);
      bots.forEach((c, i) => {
        if (!this.retake) this.set(c, { kind: 'juntar', key: `volta${k}`, to: s.back, look: [s.center], site: k });
        else if (c === who && !human) this.set(c, { kind: 'desarmar', key: 'desarma', to: clone(b.pos), check, site: k, smoke: clone(b.pos) });
        else { const q = this.spots[i % Math.max(1, this.spots.length)]; this.set(c, { kind: 'ir', key: `retoma${i}`, to: q?.pos ?? s.center, look: q?.look ?? [b.pos], check, site: k, flash: b.pos }); }
      }); return;
    }
    if (this.villa) {
      this.villa.defend(m,bots,this.intel,(c,o)=>this.set(c,o));
      return;
    }
    // bomba no chão: vigia sem se expor
    if (b.state === 'dropped') { const w = this.tac.guard(b.pos, s0(m), this.r); bots.forEach((c, i) => { if (dist2d(c.p.pos, b.pos) < 40 && !this.orders.get(c.p.id)?.key.startsWith('vigia')) this.set(c, { kind: 'segurar', key: `vigia${i}`, to: w[i % Math.max(1, w.length)]?.pos ?? b.pos, look: w[i % Math.max(1, w.length)]?.look ?? [b.pos] }); }); }
    if (!this.post.size) this.split(m, bots);
    const th = this.threat(m), hot = th.indexOf(Math.max(...th)), gap = th[hot] - Math.max(0, ...th.filter((_, i) => i !== hot)), alive = bots.length;
    // rotação: com pressão clara num ponto os outros vêm; fica um guardando enquanto houver dúvida
    // Uma cortina de fumaça junto com fogo na entrada justifica adiantar o jogador do meio.
    if (m.map.id==='cais' && gap < 1.6) {
      const hit = sites.findIndex(s => m.smokes.some(x=>dist2d(x.pos,s.center)<13 && t-x.start<5)
        && m.fires.some(x=>dist2d(x.pos,s.center)<12));
      if (hit>=0) for (const c of bots) if (this.post.get(c.p.id)===sites.length) this.post.set(c.p.id,hit);
    }
    if (gap >= (m.map.id==='cais' ? 0.9 : 1.6)) {
      this.seenBy[hot] = Math.min(3, this.seenBy[hot] + 0.02); const others = bots.filter((c) => this.post.get(c.p.id) !== hot).sort((x, y) => dist2d(x.p.pos, sites[hot].center) - dist2d(y.p.pos, sites[hot].center)), keep = th[hot] >= 3 || alive <= 2 ? 0 : 1;
      others.slice(0, Math.max(0, others.length - keep)).forEach((c) => { this.post.set(c.p.id, hot); this.say(m, c, `Rodando para o ${m.map.sites[hot].name}`, 3); });
    } else if (sites.some((_, i) => !bots.some((c) => this.post.get(c.p.id) === i)) && alive >= sites.length && Math.max(...th) < 0.5) {
      // um ponto ficou vazio e está calmo: alguém volta
      sites.forEach((_, i) => { if (!bots.some((c) => this.post.get(c.p.id) === i)) { const c = [...bots].sort((x, y) => dist2d(x.p.pos, sites[i].center) - dist2d(y.p.pos, sites[i].center)).find((q) => bots.filter((o) => this.post.get(o.p.id) === this.post.get(q.p.id)).length > 1); if (c) this.post.set(c.p.id, i); } });
    }
    const n = [...sites.map(() => 0), 0];
    for (const c of bots) {
      const k = this.post.get(c.p.id) ?? 0, holds = k < sites.length ? sites[k].holds : this.tac.mid.holds, i = n[k]++, was = this.orders.get(c.p.id); if (!holds.length) continue;
      if (was?.key.startsWith('vigia') && b.state === 'dropped') continue; const prefix = `defesa${k}.${i}.`;
      if (m.map.id==='cais' && k===hot && gap>0.85 && i===1 && was?.key.startsWith(prefix) && dist2d(c.p.pos,sites[k].center)<10) {
        const choke = v3(Math.sign(sites[k].center.x)*30,0,-4);
        if (c.p.nades.inc || c.p.nades.molotov) was.fire=choke;
        else if (c.p.nades.smoke) was.smoke=choke;
      }
      // troca de ângulo de vez em quando: ninguém fica previsível
      if (was?.key.startsWith(prefix) && t < (this.move.get(c.p.id) ?? 0)) continue; this.move.set(c.p.id, t + (m.map.id==='cais' ? 13+this.r()*6 : 14+this.r()*14));
      if (m.map.id==='cais' && k<sites.length && i<2) {
        const side = Math.sign(sites[k].center.x);
        const pt = (x:number,z:number)=>v3(x*side,0,z);
        const spots = i===0 ? [pt(34,-12),pt(33,-19)] : [pt(23,-9),pt(23,-13)];
        const j = was?.key===prefix+'0' ? 1 : 0;
        this.set(c,{kind:'segurar',key:prefix+j,to:spots[j],site:k,
          look:i===0?[pt(30,-4),pt(21,-9)]:[pt(30,-5),pt(20,-6)]});
        continue;
      }
      let j = (i + Math.floor(this.r() * 2) * Math.max(1, sites[k]?.entries.length ?? 1)) % holds.length; for (let z = 0; z < holds.length && bots.some((o) => o !== c && dist2d(this.orders.get(o.p.id)?.to ?? FAR, holds[j].pos) < 1); z++) j = (j + 1) % holds.length; const h = holds[j]; this.set(c, { kind: 'segurar', key: `${prefix}${j}`, to: h.pos, look: h.look, site: k < sites.length ? k : undefined });
    }
  }
  private move = new Map<number, number>();
  /** Reparte a defesa: mais gente onde o adversário costuma atacar, um no meio quando há cinco. */
  private split(m: Match, bots: Client[]): void {
    const S = this.tac.sites.length, humans = this.mates(m).filter((c) => !c.brain).length, l = [...bots]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(this.r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
    const seats: number[] = []; if (l.length + humans >= 5 && this.tac.mid.holds.length) seats.push(S); const first = this.weigh(this.seenBy); for (let i = 0; seats.length < l.length; i++) seats.push((first + i) % S);
    // o meio só é o primeiro a sair quando sobra gente para os dois pontos
    seats.sort((a, b) => (a === S ? 1 : 0) - (b === S ? 1 : 0)); l.forEach((c, i) => this.post.set(c.p.id, seats[i]));
  }
  private farthest(from: Vec3, at: Vec3): Vec3 { let best = at, bd = -1; for (let i = 0; i < 24; i++) { const n = this.nav.random(this.r).pos, d = dist2d(n, from) - dist2d(n, at) * 0.6; if (d > bd) { bd = d; best = n; } } return best; }

  // -------------------------------------------------------------- duelo
  /** Sem bomba: a equipe se divide pelas rotas e fecha junta em quem for visto. */
  private duel(m: Match): void {
    const bots = this.bots(m), side = m.side(this.team), foe = m.map.spawns[1 - side][0], left = this.left(m), hot = [...this.intel.values()].filter((i) => m.time - i.t < 5).sort((a, b) => b.t - a.t)[0];
    bots.forEach((c, i) => {
      const lane = this.tac.lanes[(i + this.round) % Math.max(1, this.tac.lanes.length)] ?? [], via = side ? [...lane].reverse() : lane, was = this.orders.get(c.p.id);
      if (hot && (i % 2 === 0 || left < 25)) { if (!was?.key.startsWith('fecha') || dist2d(was.to, hot.pos) > 6) this.set(c, { kind: 'cacar', key: `fecha${Math.round(m.time)}`, to: hot.pos }); return; }
      if (was && !was.key.startsWith('fecha')) return; this.set(c, { kind: 'cacar', key: `rota${i}`, to: v3(foe.x, foe.y, foe.z), via });
    });
  }
}
const s0 = (m: Match): Vec3 => { const q = m.map.bombSpawns[0][0]; return v3(q.x, q.y, q.z); };
