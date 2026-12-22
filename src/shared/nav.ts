import { getNavMeshPositionsAndIndices, init, NavMeshQuery, type NavMesh, type OffMeshConnectionParams } from '@recast-navigation/core';
import { generateSoloNavMesh } from '@recast-navigation/generators';
import { HULL, STAND_H, STEP_H } from './constants.ts';
import { type Vec3, clone, dist, dist2d, v3 } from './math.ts';
import { World } from './world.ts';
import { CLIP } from './trimesh.ts';
import type { GameMap } from './maps/builder.ts';

const CS = 0.2, CH = 0.1, STEP = 2;
/** Maior queda que um bot aceita sem se machucar (580 u/s). */
const DROP = 2.9;
/** Área tática: ponto de decisão a cada 2 m sobre a malha, ligado aos vizinhos. */
export interface NavNode { i: number; pos: Vec3; cx: number; cz: number; links: number[]; cost: number[] }
export type NodeCost = (n: NavNode) => number;

let ready: Promise<void> | null = null;
/** Carrega o Recast (WebAssembly). Chamar antes de criar uma malha. */
export const initNav = (): Promise<void> => (ready ??= init().catch((e: unknown) => { ready = null; throw e; }));

const cache = new WeakMap<GameMap, Nav>();
/** Uma malha por mapa: serve a todas as partidas e a todos os bots. */
/** Quem abre portas passa por elas: a malha é feita com todas abertas. */
export function navFor(map: GameMap, world: World): Nav { let n = cache.get(map); if (!n) cache.set(map, (n = new Nav(map.doors ? new World(map.solids, map.ladders) : world, map))); return n; }

const EXT = { x: 1.3, y: 2.2, z: 1.3 };

/**
 * Malha de navegação do Recast gerada da geometria de colisão, com o Detour achando os caminhos.
 * Por cima dela fica uma rede de pontos táticos, usada para o que a malha não responde: rotas alternativas, esconderijos e perigo.
 */
export class Nav {
  nodes: NavNode[] = [];
  readonly mesh: NavMesh;
  private q: NavMeshQuery;
  private world: World;
  private cells = new Map<number, number[]>();
  private vis: Uint8Array;
  private ox: number; private oz: number;

  constructor(world: World, map: GameMap) {
    this.world = world; const [x0, z0, x1, z1] = map.bounds; this.ox = x0; this.oz = z0;
    const seeds = [...map.spawns.flat(), ...map.dmSpawns, ...map.bombSpawns.flat()], pos: number[] = [], idx: number[] = [];
    for (const s of map.solids) if (s.clip) for (const f of s.faces) { const b = pos.length / 3; for (const i of f) pos.push(s.verts[i].x, s.verts[i].y, s.verts[i].z); for (let i = 2; i < f.length; i++) idx.push(b, b + i - 1, b + i); }
    const skin = world.shell?.mesh; if (skin) for (let i = 0, b = pos.length / 3; i < skin.count; i++) if (skin.tag[i] & CLIP) { for (let k = i * 9; k < i * 9 + 9; k++) pos.push(skin.v[k]); idx.push(b, b + 1, b + 2); b += 3; }
    const make = (links: OffMeshConnectionParams[]): [NavMesh, NavMeshQuery] => {
      const r = generateSoloNavMesh(pos, idx, {
        cs: CS, ch: CH, walkableRadius: map.id==='mirage'?2:Math.round((HULL + 0.2) / CS), walkableHeight: Math.ceil(STAND_H / CH), walkableClimb: Math.floor(STEP_H / CH), walkableSlopeAngle: 44,
        minRegionArea: 20, mergeRegionArea: 120, maxEdgeLen: 60, maxSimplificationError: 1.1, detailSampleDist: 16, detailSampleMaxError: 1, offMeshConnections: links, bounds: [[x0, map.id==='mirage'?-5:-3, z0], [x1, 9, z1]],
      });
      if (!r.success) throw new Error(`malha de ${map.id}: ${r.error}`);
      return [r.navMesh, new NavMeshQuery(r.navMesh, { maxNodes: 4096 })];
    };
    // primeira malha: só o chão; dela saem as beiradas de onde dá para pular para baixo
    let [mesh, q] = make([]); this.q = q; this.only(mesh, seeds);
    const drops = this.edges(x0, z0, x1, z1);
    for(const [startPosition,endPosition] of map.drops??[]) drops.push({startPosition,endPosition,radius:0.65,bidirectional:false});
    if(map.crawl) drops.push({startPosition:map.crawl[0],endPosition:map.crawl[1],radius:0.6,bidirectional:true});
    if (drops.length) { q.destroy(); mesh.destroy(); [mesh, q] = make(drops); this.q = q; this.only(mesh, seeds); }
    this.mesh = mesh;
    for (let cx = 0; cx * STEP < x1 - x0; cx++) for (let cz = 0; cz * STEP < z1 - z0; cz++) for (const p of this.levels(x0 + (cx + 0.5) * STEP, z0 + (cz + 0.5) * STEP)) {
      const k = cx * 4096 + cz, l = this.cells.get(k) ?? []; if (l.some((i) => Math.abs(this.nodes[i].pos.y - p.y) < 0.6)) continue;
      l.push(this.nodes.length); this.cells.set(k, l); this.nodes.push({ i: this.nodes.length, pos: p, cx, cz, links: [], cost: [] });
    }
    for (const n of this.nodes) for (let dx = -1; dx < 2; dx++) for (let dz = -1; dz < 2; dz++) for (const j of this.cells.get((n.cx + dx) * 4096 + n.cz + dz) ?? []) {
      if (j === n.i) continue; const m = this.nodes[j], d = dist(n.pos, m.pos), L = this.walkable(n.pos, m.pos) ? d : this.length(this.path(n.pos, m.pos));
      if (L < d * 1.6 + 0.6) { n.links.push(j); n.cost.push(L); }
    }
    this.vis = new Uint8Array(this.nodes.length ** 2);
  }

  /** Só o que se alcança dos nascimentos continua valendo: o interior dos prédios sai da malha. */
  private only(mesh: NavMesh, seeds: Vec3[]): void {
    const all = this.q.queryPolygons(v3(), v3(500, 60, 500), { maxPolys: 16384 }).polyRefs, keep = new Set<number>();
    for (const s of seeds) { const n = this.q.findNearestPoly(s, { halfExtents: v3(0.8, 0.8, 0.8) }); if (n.nearestRef && !keep.has(n.nearestRef)) for (const r of this.q.findPolysAroundCircle(n.nearestRef, n.nearestPoint, 1000, { maxPolys: 16384 }).resultRefs) keep.add(r); }
    for (const r of all) if (!keep.has(r)) mesh.setPolyFlags(r, 0);
  }
  /** Pisos alcançáveis numa coluna. */
  private levels(x: number, z: number, min = -9): Vec3[] {
    const out: Vec3[] = [];
    for (const h of this.world.ray(v3(x, 14, z), v3(0, -1, 0), 20)) {
      if (h.normal.y < 0.7 || 14 - h.enter < min || 14 - h.enter > 5) continue; const n = this.q.findNearestPoly(v3(x, 14 - h.enter, z), { halfExtents: v3(0.75, 0.35, 0.75) }), p = n.nearestPoint;
      if (n.nearestRef && !out.some((o) => dist(o, p) < 0.8)) out.push(clone(p));
    }
    return out;
  }
  private edges(x0: number, z0: number, x1: number, z1: number): OffMeshConnectionParams[] {
    const out: OffMeshConnectionParams[] = [], w = this.world, hh = STAND_H / 2;
    for (let x = x0 + 0.4; x < x1; x += 0.8) for (let z = z0 + 0.4; z < z1; z += 0.8) for (const p of this.levels(x, z, 0.45)) {
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const to = v3(p.x + dx * 1.35, p.y, p.z + dz * 1.35), a = v3(p.x, p.y + 0.1 + hh, p.z), over = w.sweep(a, v3(to.x, a.y, to.z), HULL, hh, HULL); if (over.fraction < 1 || over.startSolid) continue;
        const g = w.sweep(v3(to.x, a.y, to.z), v3(to.x, a.y - DROP - 0.3, to.z), HULL, hh, HULL), y = g.pos.y - hh, fall = p.y - y; if (g.fraction === 1 || g.normal.y < 0.7 || fall < STEP_H + 0.1 || fall > DROP) continue;
        const e = v3(to.x, y, to.z), n = this.q.findNearestPoly(e, { halfExtents: v3(0.3, 0.3, 0.3) }); if (!n.nearestRef || out.some((o) => dist(o.startPosition as Vec3, p) < 2.2)) continue;
        // degrau que já tem caminho curto não precisa de pulo
        if (this.length(this.path(p, e)) < 4) continue;
        out.push({ startPosition: p, endPosition: n.nearestPoint, radius: 0.5, bidirectional: false });
      }
    }
    return out;
  }

  length(p: Vec3[] | null): number { if (!p) return Infinity; let d = 0; for (let i = 1; i < p.length; i++) d += dist(p[i - 1], p[i]); return d; }
  /** Dá para ir de um ponto ao outro em linha reta sem sair do piso? */
  walkable(a: Vec3, b: Vec3): boolean {
    const s = this.q.findNearestPoly(a, { halfExtents: v3(0.5, 0.6, 0.5) }); if (!s.nearestRef) return false;
    const r = this.q.raycast(s.nearestRef, s.nearestPoint, b); if (!r.success || r.t < 1) return false;
    const last = r.path.at(-1), h = last ? this.q.getPolyHeight(last, b) : null; return !h?.success || Math.abs(h.height - b.y) < 0.5;
  }

  nearest(p: Vec3): NavNode | null {
    const cx = Math.floor((p.x - this.ox) / STEP), cz = Math.floor((p.z - this.oz) / STEP); let best: NavNode | null = null, bd = Infinity;
    for (let r = 0; r < 6; r++) {
      for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) if (Math.max(Math.abs(dx), Math.abs(dz)) === r) for (const i of this.cells.get((cx + dx) * 4096 + cz + dz) ?? []) { const n = this.nodes[i], d = dist2d(n.pos, p) + Math.abs(n.pos.y - p.y) * 2; if (d < bd) { bd = d; best = n; } }
      if (best && r > 0) break;
    }
    return best;
  }
  random(r: () => number): NavNode { return this.nodes[Math.floor(r() * this.nodes.length)]; }
  /** Pontos táticos num raio, no mesmo andar. */
  around(at: Vec3, r0: number, r1: number): NavNode[] { return this.nodes.filter((n) => { const d = dist2d(n.pos, at); return d >= r0 && d <= r1 && Math.abs(n.pos.y - at.y) < 2.6; }); }
  /** De pé em `a` se enxerga a cabeça de quem está em `b`? Calcula uma vez por par. */
  sees(a: number, b: number): boolean {
    const N = this.nodes.length, k = a * N + b; if (!this.vis[k]) { const p = this.nodes[a].pos, q = this.nodes[b].pos; this.vis[k] = this.vis[b * N + a] = this.world.clear(v3(p.x, p.y + 1.55, p.z), v3(q.x, q.y + 1.55, q.z)) ? 2 : 1; }
    return this.vis[k] === 2;
  }

  /** Caminho andável. `cost` soma metros a cada ponto tático (fogo, rota já usada): aí a escolha é feita na rede tática. */
  path(from: Vec3, to: Vec3, cost?: NodeCost): Vec3[] | null {
    if (cost) { const ids = this.route(from, to, cost); if (ids) { const p = this.follow(from, ids, to); if (p) return p; } }
    const r = this.q.computePath(from, to, { halfExtents: EXT, maxPathPolys: 512 }); if (!r.success || !r.path.length) return null;
    const p = r.path.map((v) => v3(v.x, v.y, v.z)), end = p[p.length - 1];
    // caminho parcial: o Detour para no ponto mais próximo quando não há ligação
    return dist2d(end, to) > 2.2 || Math.abs(end.y - to.y) > 2.4 ? null : p;
  }
  /** Transforma uma sequência de pontos táticos num caminho sem ziguezague. */
  follow(from: Vec3, ids: number[], to: Vec3): Vec3[] | null {
    const out: Vec3[] = [from], pts = [...ids.map((i) => this.nodes[i].pos), to]; let at = from;
    for (let i = 0; i < pts.length;) {
      let j = Math.min(pts.length - 1, i + 9); while (j > i && !this.walkable(at, pts[j])) j--;
      const leg = this.path(at, pts[j]); if (!leg) return null; out.push(...leg.slice(1)); at = pts[j]; i = j + 1;
    }
    return out;
  }
  /** A* na rede tática. */
  route(from: Vec3, to: Vec3, cost?: NodeCost): number[] | null {
    const s = this.nearest(from), g = this.nearest(to); if (!s || !g) return null;
    const N = this.nodes.length, gs = new Float32Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N), heap: [number, number][] = [[0, s.i]]; gs[s.i] = 0;
    while (heap.length) {
      const [, u] = heap[0], last = heap.pop()!;
      if (heap.length) { heap[0] = last; for (let i = 0; ;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= heap[i][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } }
      if (done[u]) continue; done[u] = 1; if (u === g.i) break; const n = this.nodes[u];
      for (let k = 0; k < n.links.length; k++) {
        const v = n.links[k]; if (done[v]) continue; const d = gs[u] + n.cost[k] + (cost ? cost(this.nodes[v]) : 0); if (d >= gs[v]) continue;
        gs[v] = d; prev[v] = u; heap.push([d + dist2d(this.nodes[v].pos, g.pos), v]); for (let i = heap.length - 1; i > 0;) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
      }
    }
    if (!done[g.i]) return null; const ids: number[] = []; for (let u = g.i; u !== -1; u = prev[u]) ids.push(u); return ids.reverse();
  }
  /** Distância andando até todos os pontos (Dijkstra), em metros. */
  field(from: Vec3): Float32Array {
    const d = new Float32Array(this.nodes.length).fill(Infinity), s = this.nearest(from); if (!s) return d; d[s.i] = 0; let ring = [s.i];
    while (ring.length) { const next: number[] = []; for (const u of ring) { const n = this.nodes[u]; n.links.forEach((v, k) => { const e = d[u] + n.cost[k]; if (e < d[v] - 0.01) { d[v] = e; next.push(v); } }); } ring = next; }
    return d;
  }
  /** Até `k` rotas bem diferentes: cada uma encarece os pontos por onde a anterior passou. */
  routes(from: Vec3, to: Vec3, k: number): number[][] {
    const out: number[][] = [], heat = new Float32Array(this.nodes.length), base = this.route(from, to); if (!base) return out;
    const len = (r: number[]) => r.slice(1).reduce((s, v, i) => s + dist(this.nodes[r[i]].pos, this.nodes[v].pos), 0), best = len(base);
    for (let i = 0; i < k * 2 && out.length < k; i++) {
      const r = this.route(from, to, (n) => heat[n.i]); if (!r) break; for (const a of r) for (const b of [a, ...this.nodes[a].links]) heat[b] += 2.5;
      const mid = r.slice(Math.floor(r.length * 0.25), Math.ceil(r.length * 0.95));
      // rota nova só se a maior parte do meio passa longe das outras
      const fresh = out.every((o) => mid.filter((a) => o.some((b) => dist2d(this.nodes[a].pos, this.nodes[b].pos) < 5)).length < mid.length * 0.7);
      if (fresh && len(r) < best * 1.9 + 15) out.push(r);
    }
    return out;
  }
  /** Triângulos da malha, para desenhar. */
  triangles(): [number[], number[]] { return getNavMeshPositionsAndIndices(this.mesh) as [number[], number[]]; }
}
