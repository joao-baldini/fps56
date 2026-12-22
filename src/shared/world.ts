import { type Vec3, v3, dot, cross, sub, normalize, mad, scale } from './math.ts';
import { MATS, type MatId } from './materials.ts';
import { type Door, doorSolid } from './doors.ts';
import { CLIP, SHOT, type BoxClip, type TriMesh } from './trimesh.ts';

export interface Solid {
  verts: Vec3[];
  /** Índices em sentido anti-horário vistos de fora. */
  faces: number[][];
  mat: MatId;
  tint: number;
  /** 'world': textura contínua pela posição; 'fit': uma repetição por face. */
  uv: 'world' | 'fit';
  /** Colide com jogadores. */
  clip: boolean;
  /** Bloqueia balas, visão e granadas. */
  shot: boolean;
  visible: boolean;
}

export interface Brush {
  /** nx, ny, nz, d por plano; os `axial` primeiros são só chanfros para o casco. */
  planes: Float64Array;
  n: number;
  minX: number; minY: number; minZ: number;
  maxX: number; maxY: number; maxZ: number;
  mat: MatId;
  clip: boolean;
  shot: boolean;
}

/** Volume de escada; `facing` aponta para fora da parede. */
export interface Ladder { min: Vec3; max: Vec3; facing: Vec3 }

export interface Trace {
  fraction: number;
  pos: Vec3;
  normal: Vec3;
  startSolid: boolean;
  brush: Brush | null;
}

export interface RayHit { enter: number; exit: number; normal: Vec3; exitNormal: Vec3; brush: Brush }

/** Mapas importados: a física usa os triângulos desenhados, além dos sólidos do construtor. */
export interface Shell { mesh: TriMesh; mat: (tag: number) => MatId }
const shells = new WeakMap<Solid[], Shell>();
export const attach = (solids: Solid[], shell: Shell): void => { shells.set(solids, shell); };
export const hasShell = (solids: Solid[]): boolean => shells.has(solids);

const EPS = 0.001;
const CELL = 3;

function makeBrush(s: Solid): Brush {
  const planes: number[] = [];
  const push = (n: Vec3, d: number) => {
    for (let i = 0; i < planes.length; i += 4) {
      if (planes[i] * n.x + planes[i + 1] * n.y + planes[i + 2] * n.z > 0.9999) return;
    }
    planes.push(n.x, n.y, n.z, d);
  };
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const p of s.verts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
  }
  for (const f of s.faces) {
    const a = s.verts[f[0]], b = s.verts[f[1]], c = s.verts[f[2]];
    const n = normalize(cross(sub(b, a), sub(c, a)));
    push(n, dot(n, a));
  }
  push(v3(1, 0, 0), maxX); push(v3(-1, 0, 0), -minX);
  push(v3(0, 1, 0), maxY); push(v3(0, -1, 0), -minY);
  push(v3(0, 0, 1), maxZ); push(v3(0, 0, -1), -minZ);
  return { planes: Float64Array.from(planes), n: planes.length / 4, minX, minY, minZ, maxX, maxY, maxZ, mat: s.mat, clip: s.clip, shot: s.shot };
}

/** Mundo estático: brushes convexos com varredura de AABB no estilo Quake/Source. */
export class World {
  brushes: Brush[] = [];
  ladders: Ladder[];
  readonly shell?: Shell;
  private skins = new Map<MatId, Brush>();
  private grid = new Map<number, number[]>();
  private stamp: Uint32Array;
  private stampId = 0;
  private found: Brush[] = [];
  /** Também estão em `brushes`; fechadas ou abertas conforme `setDoors`. */
  readonly doors: Brush[] = [];

  constructor(solids: Solid[], ladders: Ladder[] = [], doors: readonly Door[] = []) {
    this.ladders = ladders; this.shell = shells.get(solids);
    for (const s of solids) if (s.clip || s.shot) this.brushes.push(makeBrush(s));
    for (const d of doors) this.doors.push(makeBrush(doorSolid(d))); this.brushes.push(...this.doors);
    this.stamp = new Uint32Array(this.brushes.length);
    this.brushes.forEach((b, i) => {
      for (let cx = Math.floor(b.minX / CELL); cx <= Math.floor(b.maxX / CELL); cx++) {
        for (let cz = Math.floor(b.minZ / CELL); cz <= Math.floor(b.maxZ / CELL); cz++) {
          const k = cx * 4096 + cz;
          let l = this.grid.get(k);
          if (!l) this.grid.set(k, (l = []));
          l.push(i);
        }
      }
    });
  }

  /** Um bit por porta aberta: aberta, ela não barra nada. */
  setDoors(open: number): void { this.doors.forEach((b, i) => { b.clip = b.shot = !(open >> i & 1); }); }

  /** Brush de fachada para o impacto numa face da malha: só o material conta. */
  private skin(tag: number): Brush {
    const m = this.shell!.mat(tag); let b = this.skins.get(m);
    if (!b) this.skins.set(m, (b = { planes: new Float64Array(0), n: 0, minX: 0, minY: 0, minZ: 0, maxX: 0, maxY: 0, maxZ: 0, mat: m, clip: true, shot: true })); return b;
  }

  private gather(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, player: boolean): Brush[] {
    const out = this.found;
    out.length = 0;
    const id = ++this.stampId;
    const cx1 = Math.floor(x1 / CELL), cz1 = Math.floor(z1 / CELL);
    for (let cx = Math.floor(x0 / CELL); cx <= cx1; cx++) {
      for (let cz = Math.floor(z0 / CELL); cz <= cz1; cz++) {
        const l = this.grid.get(cx * 4096 + cz);
        if (!l) continue;
        for (const i of l) {
          if (this.stamp[i] === id) continue;
          this.stamp[i] = id;
          const b = this.brushes[i];
          if (!(player ? b.clip : b.shot)) continue;
          if (b.minX > x1 || b.maxX < x0 || b.minY > y1 || b.maxY < y0 || b.minZ > z1 || b.maxZ < z0) continue;
          out.push(b);
        }
      }
    }
    return out;
  }

  /** Varre uma caixa (centro `a`→`b`, meias-extensões h). */
  sweep(a: Vec3, b: Vec3, hx: number, hy: number, hz: number, player = true): Trace {
    const list = this.gather(
      Math.min(a.x, b.x) - hx - 0.01, Math.min(a.y, b.y) - hy - 0.01, Math.min(a.z, b.z) - hz - 0.01,
      Math.max(a.x, b.x) + hx + 0.01, Math.max(a.y, b.y) + hy + 0.01, Math.max(a.z, b.z) + hz + 0.01, player);
    let frac = 1, startSolid = false, hit: Brush | null = null, nx = 0, ny = 0, nz = 0;
    for (const br of list) {
      const p = br.planes;
      let enter = -1, leave = 1, startOut = false, getOut = false, ei = -1, miss = false;
      for (let i = 0; i < br.n; i++) {
        const o = i * 4, px = p[o], py = p[o + 1], pz = p[o + 2];
        const d = p[o + 3] + Math.abs(px) * hx + Math.abs(py) * hy + Math.abs(pz) * hz;
        const d1 = a.x * px + a.y * py + a.z * pz - d;
        const d2 = b.x * px + b.y * py + b.z * pz - d;
        if (d2 > 0) getOut = true;
        if (d1 > 0) startOut = true;
        if (d1 > 0 && d2 >= d1) { miss = true; break; }
        if (d1 <= 0 && d2 <= 0) continue;
        if (d1 > d2) {
          const f = (d1 - EPS) / (d1 - d2);
          if (f > enter) { enter = f; ei = o; }
        } else {
          const f = (d1 + EPS) / (d1 - d2);
          if (f < leave) leave = f;
        }
      }
      if (miss) continue;
      if (!startOut) {
        startSolid = true;
        if (!getOut) { frac = 0; hit = br; nx = 0; ny = 1; nz = 0; }
        continue;
      }
      if (enter < leave && ei >= 0 && enter < frac) {
        frac = Math.max(0, enter); hit = br;
        nx = p[ei]; ny = p[ei + 1]; nz = p[ei + 2];
      }
    }
    if (this.shell) {
      const m = this.shell.mesh, c: BoxClip = { fraction: frac, startSolid: false, allSolid: false, tri: -1, nx, ny, nz }; m.sweep(a.x, a.y, a.z, b.x - a.x, b.y - a.y, b.z - a.z, hx, hy, hz, EPS, c, player ? CLIP : SHOT);
      if (c.startSolid) { startSolid = true; if (c.allSolid) { c.fraction = 0; c.nx = c.nz = 0; c.ny = 1; } }
      if (c.fraction < frac) { frac = c.fraction; nx = c.nx; ny = c.ny; nz = c.nz; hit = this.skin(m.tag[c.tri]); }
    }
    return {
      fraction: frac, startSolid, brush: hit, normal: { x: nx, y: ny, z: nz },
      pos: { x: a.x + (b.x - a.x) * frac, y: a.y + (b.y - a.y) * frac, z: a.z + (b.z - a.z) * frac },
    };
  }

  /** Há linha livre entre dois pontos? */
  clear(a: Vec3, b: Vec3): boolean {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    if (this.shell?.mesh.blocked(a, dx, dy, dz)) return false;
    if (this.brushes.length>3000) {
      // Limita a busca às células atravessadas em mapas importados.
      const steps=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dz))/CELL));
      let p=a;
      for(let i=1;i<=steps;i++){
        const q=i===steps?b:v3(a.x+dx*i/steps,a.y+dy*i/steps,a.z+dz*i/steps);
        for(const br of this.gather(Math.min(p.x,q.x),Math.min(p.y,q.y),Math.min(p.z,q.z),
          Math.max(p.x,q.x),Math.max(p.y,q.y),Math.max(p.z,q.z),false))
          if(slab(br,a,dx,dy,dz) && this.clip(br,a,dx,dy,dz)) return false;
        p=q;
      }
      return true;
    }
    for (const br of this.brushes) {
      if (!br.shot) continue;
      if (slab(br, a, dx, dy, dz) && this.clip(br, a, dx, dy, dz)) return false;
    }
    return true;
  }

  private ce = 0; private cl = 0; private cei = 0; private cli = 0;
  /** Recorta o segmento a + t*d (t em 0..1) contra um brush. */
  private clip(br: Brush, a: Vec3, dx: number, dy: number, dz: number): boolean {
    const p = br.planes;
    let enter = -Infinity, leave = Infinity, ei = 0, li = 0;
    for (let i = 0; i < br.n; i++) {
      const o = i * 4;
      const d1 = a.x * p[o] + a.y * p[o + 1] + a.z * p[o + 2] - p[o + 3];
      const dd = dx * p[o] + dy * p[o + 1] + dz * p[o + 2];
      if (Math.abs(dd) < 1e-9) { if (d1 > 0) return false; continue; }
      const t = -d1 / dd;
      if (dd < 0) { if (t > enter) { enter = t; ei = o; } } else if (t < leave) { leave = t; li = o; }
      if (enter > leave) return false;
    }
    if (leave < 0 || enter > 1) return false;
    this.ce = enter; this.cl = leave; this.cei = ei; this.cli = li;
    return true;
  }

  /** Todos os brushes atravessados por um raio, em ordem (t em metros). */
  ray(a: Vec3, dir: Vec3, maxDist: number): RayHit[] {
    const out: RayHit[] = [];
    const dx = dir.x * maxDist, dy = dir.y * maxDist, dz = dir.z * maxDist;
    const candidates=dx===0 && dz===0?this.gather(a.x,Math.min(a.y,a.y+dy),a.z,a.x,Math.max(a.y,a.y+dy),a.z,false):this.brushes;
    for (const br of candidates) {
      if (!br.shot || !slab(br, a, dx, dy, dz) || !this.clip(br, a, dx, dy, dz)) continue;
      if (this.ce < 0) continue;
      const p = br.planes, e = this.cei, l = this.cli;
      out.push({
        enter: this.ce * maxDist, exit: this.cl * maxDist, brush: br,
        normal: { x: p[e], y: p[e + 1], z: p[e + 2] }, exitNormal: { x: p[l], y: p[l + 1], z: p[l + 2] },
      });
    }
    if (this.shell) this.pierce(a, dir, maxDist, out);
    out.sort((q, w) => q.enter - w.enter);
    return out;
  }

  /** Junta entrada e saída de cada peça da malha. Parede sem a face de trás conta como maciça. */
  private pierce(a: Vec3, dir: Vec3, max: number, out: RayHit[]): void {
    const shot = this.shell!.mesh, open = new Map<number, RayHit>();
    for (const h of shot.hits(a, dir, max)) {
      const tag = shot.tag[h.tri], was = open.get(tag);
      if (h.front) { if (!was) { const n = shot.normal(h.tri), q: RayHit = { enter: h.t, exit: Infinity, normal: n, exitNormal: { x: -n.x, y: -n.y, z: -n.z }, brush: this.skin(tag) }; open.set(tag, q); out.push(q); } } else if (was) { was.exit = Math.max(h.t, was.enter + 0.03); was.exitNormal = scale(shot.normal(h.tri), 1); open.delete(tag); }
    }
  }

  /** Oclusão rápida para o cálculo de luz ambiente (raio curto). */
  occluded(a: Vec3, dir: Vec3, maxDist: number): number {
    const b = mad(a, dir, maxDist);
    const list = this.gather(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.min(a.z, b.z),
      Math.max(a.x, b.x), Math.max(a.y, b.y), Math.max(a.z, b.z), false);
    let best = 1;
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    for (const br of list) if (this.clip(br, a, dx, dy, dz)) best = Math.min(best, Math.max(0, this.ce));
    return best;
  }

  ground(p: Vec3, down = 50): Trace {
    return this.sweep(p, v3(p.x, p.y - down, p.z), 0.05, 0.05, 0.05, true);
  }
}

function slab(b: Brush, a: Vec3, dx: number, dy: number, dz: number): boolean {
  let t0 = 0, t1 = 1;
  if (Math.abs(dx) < 1e-9) { if (a.x < b.minX || a.x > b.maxX) return false; } else {
    const i = 1 / dx, u = (b.minX - a.x) * i, w = (b.maxX - a.x) * i;
    t0 = Math.max(t0, Math.min(u, w)); t1 = Math.min(t1, Math.max(u, w)); if (t0 > t1) return false;
  }
  if (Math.abs(dy) < 1e-9) { if (a.y < b.minY || a.y > b.maxY) return false; } else {
    const i = 1 / dy, u = (b.minY - a.y) * i, w = (b.maxY - a.y) * i;
    t0 = Math.max(t0, Math.min(u, w)); t1 = Math.min(t1, Math.max(u, w)); if (t0 > t1) return false;
  }
  if (Math.abs(dz) < 1e-9) { if (a.z < b.minZ || a.z > b.maxZ) return false; } else {
    const i = 1 / dz, u = (b.minZ - a.z) * i, w = (b.maxZ - a.z) * i;
    t0 = Math.max(t0, Math.min(u, w)); t1 = Math.min(t1, Math.max(u, w)); if (t0 > t1) return false;
  }
  return true;
}

export const penOf = (m: MatId): number => MATS[m].pen;
