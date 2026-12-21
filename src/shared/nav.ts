import { HULL, STAND_H, STEP_H } from './constants.ts';
import { type Vec3, v3, dist2d } from './math.ts';
import type { World } from './world.ts';
import type { GameMap } from './maps/builder.ts';

const CELL = 0.5;
export interface NavNode { i: number; pos: Vec3; cx: number; cz: number; links: number[]; cost: number[]; open: number }

/** Malha de navegação gerada a partir da geometria: nenhum mapa precisa de pontos feitos à mão. */
export class Nav {
  nodes: NavNode[] = [];
  private cells = new Map<number, number[]>();
  private world: World;
  private ox: number;
  private oz: number;

  constructor(world: World, map: GameMap) {
    this.world = world;
    const [x0, z0, x1, z1] = map.bounds;
    this.ox = x0; this.oz = z0;
    const raw: NavNode[] = [], cells = new Map<number, number[]>();
    const W = Math.ceil((x1 - x0) / CELL), H = Math.ceil((z1 - z0) / CELL);
    for (let cx = 0; cx < W; cx++) for (let cz = 0; cz < H; cz++) {
      const x = x0 + (cx + 0.5) * CELL, z = z0 + (cz + 0.5) * CELL;
      let free = 12;
      for (const h of world.ray(v3(x, 12, z), v3(0, -1, 0), 16)) {
        const y = 12 - h.enter;
        if (free - y >= STAND_H && h.normal.y > 0.7) {
          const a = v3(x, y + STEP_H + STAND_H / 2, z);
          const t = world.sweep(a, v3(x, y - 0.1 + STAND_H / 2, z), HULL, STAND_H / 2, HULL);
          if (!t.startSolid && t.fraction < 1 && t.normal.y > 0.7) {
            const n: NavNode = { i: raw.length, pos: v3(x, t.pos.y - STAND_H / 2, z), cx, cz, links: [], cost: [], open: 0 };
            raw.push(n);
            const k = cx * 4096 + cz;
            const l = cells.get(k); if (l) l.push(n.i); else cells.set(k, [n.i]);
          }
        }
        free = Math.min(free, 12 - h.exit);
      }
    }
    for (const n of raw) {
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        if (!dx && !dz) continue;
        for (const j of cells.get((n.cx + dx) * 4096 + n.cz + dz) ?? []) {
          const m = raw[j], dy = m.pos.y - n.pos.y;
          if (dy > STEP_H || dy < -2.6) continue;
          const y = Math.max(n.pos.y, m.pos.y) + STEP_H / 2 + STAND_H / 2 + 0.03;
          const t = world.sweep(v3(n.pos.x, y, n.pos.z), v3(m.pos.x, y, m.pos.z), HULL * 0.98, STAND_H / 2 - STEP_H / 4, HULL * 0.98);
          if (t.fraction < 1 || t.startSolid) continue;
          n.links.push(j);
          n.cost.push(Math.hypot(dx, dz) * CELL + (dy < -STEP_H ? 1.5 : 0));
        }
      }
      n.open = n.links.length;
    }
    // só o que é alcançável a partir dos nascimentos
    const seeds = [...map.spawns.flat(), ...map.dmSpawns, ...map.bombSpawns.flat()];
    const keep = new Uint8Array(raw.length), stack: number[] = [];
    this.nodes = raw; this.cells = cells;
    for (const s of seeds) { const n = this.nearest(v3(s.x, s.y, s.z)); if (n && !keep[n.i]) { keep[n.i] = 1; stack.push(n.i); } }
    while (stack.length) for (const j of raw[stack.pop()!].links) if (!keep[j]) { keep[j] = 1; stack.push(j); }
    const remap = new Int32Array(raw.length).fill(-1);
    this.nodes = [];
    for (const n of raw) if (keep[n.i]) { remap[n.i] = this.nodes.length; this.nodes.push(n); }
    this.cells = new Map();
    for (const n of this.nodes) {
      n.i = remap[n.i];
      const ls: number[] = [], cs: number[] = [];
      n.links.forEach((j, k) => { if (remap[j] >= 0) { ls.push(remap[j]); cs.push(n.cost[k] * (raw[j].open < 8 ? 1.6 : 1)); } });
      n.links = ls; n.cost = cs;
      const k = n.cx * 4096 + n.cz, l = this.cells.get(k); if (l) l.push(n.i); else this.cells.set(k, [n.i]);
    }
  }

  nearest(p: Vec3): NavNode | null {
    const cx = Math.floor((p.x - this.ox) / CELL), cz = Math.floor((p.z - this.oz) / CELL);
    let best: NavNode | null = null, bd = Infinity;
    for (let r = 0; r < 8; r++) {
      for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        for (const i of this.cells.get((cx + dx) * 4096 + cz + dz) ?? []) {
          const n = this.nodes[i], d = dist2d(n.pos, p) + Math.abs(n.pos.y - p.y) * 2;
          if (d < bd) { bd = d; best = n; }
        }
      }
      if (best && r > 0) break;
    }
    return best;
  }

  random(r: () => number): NavNode { return this.nodes[Math.floor(r() * this.nodes.length)]; }

  /** A*; `avoid` soma custo extra por nó (ex.: fogo). */
  path(from: Vec3, to: Vec3, avoid?: (n: NavNode) => number): Vec3[] | null {
    const s = this.nearest(from), g = this.nearest(to);
    if (!s || !g) return null;
    const N = this.nodes.length, dist = new Float32Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N);
    const heap: [number, number][] = [[0, s.i]];
    dist[s.i] = 0;
    const h = (n: NavNode) => dist2d(n.pos, g.pos);
    while (heap.length) {
      const top = heap[0], last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ;) {
          let c = i * 2 + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
          if (heap[c][0] >= heap[i][0]) break;
          [heap[c], heap[i]] = [heap[i], heap[c]]; i = c;
        }
      }
      const u = top[1];
      if (done[u]) continue;
      done[u] = 1;
      if (u === g.i) break;
      const n = this.nodes[u];
      for (let k = 0; k < n.links.length; k++) {
        const v = n.links[k];
        if (done[v]) continue;
        const d = dist[u] + n.cost[k] + (avoid ? avoid(this.nodes[v]) : 0);
        if (d < dist[v]) {
          dist[v] = d; prev[v] = u;
          heap.push([d + h(this.nodes[v]), v]);
          for (let i = heap.length - 1; i > 0;) {
            const p = (i - 1) >> 1;
            if (heap[p][0] <= heap[i][0]) break;
            [heap[p], heap[i]] = [heap[i], heap[p]]; i = p;
          }
        }
      }
    }
    if (!done[g.i]) return null;
    const ids: number[] = [];
    for (let u = g.i; u !== -1; u = prev[u]) ids.push(u);
    ids.reverse();
    const pts = ids.map((i) => this.nodes[i].pos), out = [pts[0]];
    // puxa o fio: pula nós enquanto der para ir em linha reta no mesmo piso
    for (let i = 0; i < pts.length - 1;) {
      let j = Math.min(pts.length - 1, i + 14);
      while (j > i + 1 && !this.straight(pts[i], pts[j])) j--;
      out.push(pts[j]); i = j;
    }
    return out;
  }

  private straight(a: Vec3, b: Vec3): boolean {
    if (Math.abs(a.y - b.y) > 0.05) return false;
    const y = a.y + STEP_H / 2 + STAND_H / 2;
    if (this.world.sweep(v3(a.x, y, a.z), v3(b.x, y, b.z), HULL + 0.06, STAND_H / 2 - STEP_H / 4, HULL + 0.06).fraction < 1) return false;
    const n = Math.ceil(dist2d(a, b) / CELL);
    for (let i = 1; i < n; i++) {
      const k = i / n, x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k;
      const l = this.cells.get(Math.floor((x - this.ox) / CELL) * 4096 + Math.floor((z - this.oz) / CELL));
      if (!l?.some((q) => Math.abs(this.nodes[q].pos.y - a.y) < 0.1)) return false;
    }
    return true;
  }
}
