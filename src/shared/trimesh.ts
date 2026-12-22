import type { Vec3 } from './math.ts';

/** Face atravessada por um raio. `front`: o raio entrou pelo lado visível. */
export interface TriHit { t: number; tri: number; front: boolean }
/** Resultado parcial de uma varredura: menor fração até agora e a normal de quem a deu. */
export interface BoxClip { fraction: number; startSolid: boolean; allSolid: boolean; tri: number; nx: number; ny: number; nz: number }

const LEAF = 4;
/** Marcas no rótulo do triângulo: barra bala e visão, barra o corpo. */
export const SHOT = 32, CLIP = 64;

/**
 * Malha de triângulos com árvore de caixas. O que barra a bala e o corpo é a própria superfície desenhada,
 * sem sobra em volta das quinas. Distâncias na unidade dos vértices.
 */
export class TriMesh {
  /** Nove coordenadas por triângulo, já na ordem da árvore. */
  readonly v: Float32Array;
  /** Rótulo de cada triângulo (peça, marcas e material), na mesma ordem. */
  readonly tag: Int32Array;
  readonly count: number;
  /** Caixa de cada nó e, por nó, [primeiro triângulo ou filho direito, quantidade (0 = ramo)]. */
  private box: Float32Array; private link: Int32Array; private nodes = 0;
  private stack = new Int32Array(96);

  constructor(verts: Float32Array, tags: Int32Array) {
    const n = (this.count = tags.length), id = new Int32Array(n).map((_, i) => i), mid = [0, 1, 2].map(() => new Float32Array(n));
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const a = verts[i * 9 + k], b = verts[i * 9 + 3 + k], c = verts[i * 9 + 6 + k]; mid[k][i] = Math.min(a, b, c) + Math.max(a, b, c); }
    this.box = new Float32Array(Math.max(1, n) * 6); this.link = new Int32Array(Math.max(1, n) * 2);
    if (n) this.split(verts, id, mid, 0, n);
    this.v = new Float32Array(n * 9); this.tag = new Int32Array(n);
    for (let i = 0; i < n; i++) { this.v.set(verts.subarray(id[i] * 9, id[i] * 9 + 9), i * 9); this.tag[i] = tags[id[i]]; }
  }

  private split(v: Float32Array, id: Int32Array, mid: Float32Array[], a: number, b: number): number {
    const me = this.nodes++, o = me * 6; if (o + 6 > this.box.length) { const g = new Float32Array(this.box.length * 2), l = new Int32Array(this.link.length * 2); g.set(this.box); l.set(this.link); this.box = g; this.link = l; }
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = a; i < b; i++) for (let p = id[i] * 9, e = p + 9; p < e; p += 3) { const x = v[p], y = v[p + 1], z = v[p + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    this.box.set([x0, y0, z0, x1, y1, z1], o);
    if (b - a <= LEAF) { this.link[me * 2] = a; this.link[me * 2 + 1] = b - a; return me; }
    // corta na mediana do eixo em que os centros mais se espalham
    let axis = 0, best = -1; for (let k = 0; k < 3; k++) { let lo = Infinity, hi = -Infinity; const m = mid[k]; for (let i = a; i < b; i++) { const q = m[id[i]]; if (q < lo) lo = q; if (q > hi) hi = q; } if (hi - lo > best) { best = hi - lo; axis = k; } }
    const m = mid[axis], half = (a + b) >> 1; let l = a, r = b - 1;
    while (l < r) { const pivot = m[id[(l + r) >> 1]]; let i = l, j = r; while (i <= j) { while (m[id[i]] < pivot) i++; while (m[id[j]] > pivot) j--; if (i <= j) { const t = id[i]; id[i] = id[j]; id[j] = t; i++; j--; } } if (half <= j) r = j; else if (half >= i) l = i; else break; }
    this.split(v, id, mid, a, half); const right = this.split(v, id, mid, half, b); this.link[me * 2] = right; this.link[me * 2 + 1] = 0; return me;
  }

  /** Faces no caminho o + t·d, t em [0, max]. `visit` devolve verdadeiro para parar. */
  private walk(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, visit: (t: number, tri: number, front: boolean) => boolean): boolean {
    if (!this.count) return false; const B = this.box, K = this.link, T = this.tag, v = this.v, st = this.stack, ix = 1 / dx, iy = 1 / dy, iz = 1 / dz; let sp = 0, n = 0;
    for (;;) {
      const o = n * 6; let t0 = 0, t1 = max, hit = true;
      if (dx === 0) { if (ox < B[o] || ox > B[o + 3]) hit = false; } else { const p = (B[o] - ox) * ix, q = (B[o + 3] - ox) * ix; if (p < q) { if (p > t0) t0 = p; if (q < t1) t1 = q; } else { if (q > t0) t0 = q; if (p < t1) t1 = p; } }
      if (dy === 0) { if (oy < B[o + 1] || oy > B[o + 4]) hit = false; } else { const p = (B[o + 1] - oy) * iy, q = (B[o + 4] - oy) * iy; if (p < q) { if (p > t0) t0 = p; if (q < t1) t1 = q; } else { if (q > t0) t0 = q; if (p < t1) t1 = p; } }
      if (dz === 0) { if (oz < B[o + 2] || oz > B[o + 5]) hit = false; } else { const p = (B[o + 2] - oz) * iz, q = (B[o + 5] - oz) * iz; if (p < q) { if (p > t0) t0 = p; if (q < t1) t1 = q; } else { if (q > t0) t0 = q; if (p < t1) t1 = p; } }
      if (hit && t0 <= t1 + 1e-6) {
        const c = K[n * 2 + 1];
        if (!c) { st[sp++] = K[n * 2]; n++; continue; }
        for (let i = K[n * 2], e = i + c; i < e; i++) {
          if (!(T[i] & SHOT)) continue;
          const p = i * 9, ax = v[p], ay = v[p + 1], az = v[p + 2], ux = v[p + 3] - ax, uy = v[p + 4] - ay, uz = v[p + 5] - az, wx = v[p + 6] - ax, wy = v[p + 7] - ay, wz = v[p + 8] - az;
          const px = dy * wz - dz * wy, py = dz * wx - dx * wz, pz = dx * wy - dy * wx, det = ux * px + uy * py + uz * pz; if (det > -1e-12 && det < 1e-12) continue;
          const inv = 1 / det, sx = ox - ax, sy = oy - ay, sz = oz - az, a = (sx * px + sy * py + sz * pz) * inv; if (a < -1e-5 || a > 1.00001) continue;
          const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, b = (dx * qx + dy * qy + dz * qz) * inv; if (b < -1e-5 || a + b > 1.00001) continue;
          const t = (wx * qx + wy * qy + wz * qz) * inv; if (t >= 0 && t <= max && visit(t, i, det > 0)) return true;
        }
      }
      if (!sp) return false; n = st[--sp];
    }
  }

  /** Alguma face visível entre `a` e a + d? */
  blocked(a: Vec3, dx: number, dy: number, dz: number): boolean { return this.walk(a.x, a.y, a.z, dx, dy, dz, 1, (_t, _i, front) => front); }
  /** Todas as faces no caminho, da mais perto para a mais longe. */
  hits(o: Vec3, d: Vec3, max: number): TriHit[] { const out: TriHit[] = []; this.walk(o.x, o.y, o.z, d.x, d.y, d.z, max, (t, tri, front) => { out.push({ t, tri, front }); return false; }); return out.sort((p, q) => p.t - q.t || (p.front ? -1 : 1)); }
  normal(i: number): Vec3 { const v = this.v, p = i * 9, ux = v[p + 3] - v[p], uy = v[p + 4] - v[p + 1], uz = v[p + 5] - v[p + 2], wx = v[p + 6] - v[p], wy = v[p + 7] - v[p + 1], wz = v[p + 8] - v[p + 2], x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx, l = Math.hypot(x, y, z) || 1; return { x: x / l, y: y / l, z: z / l }; }

  /** Varre uma caixa (centro c, meias-extensões h) por d e recorta `out`. `eps` é a folga deixada antes da superfície. */
  sweep(cx: number, cy: number, cz: number, dx: number, dy: number, dz: number, hx: number, hy: number, hz: number, eps: number, out: BoxClip, mask = CLIP): void {
    if (!this.count) return; const B = this.box, K = this.link, T = this.tag, v = this.v, st = this.stack, pad = eps * 2;
    const x0 = Math.min(cx, cx + dx) - hx - pad, x1 = Math.max(cx, cx + dx) + hx + pad, y0 = Math.min(cy, cy + dy) - hy - pad, y1 = Math.max(cy, cy + dy) + hy + pad, z0 = Math.min(cz, cz + dz) - hz - pad, z1 = Math.max(cz, cz + dz) + hz + pad; let sp = 0, n = 0;
    for (;;) {
      const o = n * 6;
      if (B[o] <= x1 && B[o + 3] >= x0 && B[o + 1] <= y1 && B[o + 4] >= y0 && B[o + 2] <= z1 && B[o + 5] >= z0) {
        const c = K[n * 2 + 1]; if (!c) { st[sp++] = K[n * 2]; n++; continue; }
        for (let i = K[n * 2], e = i + c; i < e; i++) {
          const p = i * 9; if (!(T[i] & mask)) continue;
          if (Math.min(v[p], v[p + 3], v[p + 6]) > x1 || Math.max(v[p], v[p + 3], v[p + 6]) < x0 || Math.min(v[p + 1], v[p + 4], v[p + 7]) > y1 || Math.max(v[p + 1], v[p + 4], v[p + 7]) < y0 || Math.min(v[p + 2], v[p + 5], v[p + 8]) > z1 || Math.max(v[p + 2], v[p + 5], v[p + 8]) < z0) continue;
          this.tri(i, v[p] - cx, v[p + 1] - cy, v[p + 2] - cz, v[p + 3] - cx, v[p + 4] - cy, v[p + 5] - cz, v[p + 6] - cx, v[p + 7] - cy, v[p + 8] - cz, dx, dy, dz, hx, hy, hz, eps, out);
        }
      }
      if (!sp) return; n = st[--sp];
    }
  }

  private enter = 0; private leave = 0; private startOut = false; private getOut = false; private ax = 0; private ay = 0; private az = 0;
  /** Um eixo separador: dois planos opostos. Falso quando a caixa passa ao largo. */
  private axis(x: number, y: number, z: number, lo: number, hi: number, r: number, m: number, eps: number): boolean {
    for (let s = 1; s > -2; s -= 2) {
      const d1 = s > 0 ? -(hi + r) : lo - r, d2 = d1 + s * m; if (d2 > 0) this.getOut = true; if (d1 > 0) { this.startOut = true; if (d2 >= eps || d2 >= d1 || d1 - d2 < 1e-7) return false; }
      if (d1 <= 0 && d2 <= 0) continue;
      if (d1 > d2) { const f = (d1 - eps) / (d1 - d2); if (f > this.enter + 1e-9) { this.enter = f; this.ax = x * s; this.ay = y * s; this.az = z * s; } } else { const f = (d1 + eps) / (d1 - d2); if (f < this.leave) this.leave = f; }
    }
    return true;
  }
  private tri(i: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, dx: number, dy: number, dz: number, hx: number, hy: number, hz: number, eps: number, out: BoxClip): void {
    this.enter = -1; this.leave = 1; this.startOut = this.getOut = false;
    const e = [bx - ax, by - ay, bz - az, cx - bx, cy - by, cz - bz, ax - cx, ay - cy, az - cz];
    let x = e[1] * e[5] - e[2] * e[4], y = e[2] * e[3] - e[0] * e[5], z = e[0] * e[4] - e[1] * e[3], l = Math.sqrt(x * x + y * y + z * z); if (l < 1e-10) return; x /= l; y /= l; z /= l;
    const q = ax * x + ay * y + az * z; if (!this.axis(x, y, z, q, q, hx * Math.abs(x) + hy * Math.abs(y) + hz * Math.abs(z), dx * x + dy * y + dz * z, eps)) return;
    if (!this.axis(0, 1, 0, Math.min(ay, by, cy), Math.max(ay, by, cy), hy, dy, eps) || !this.axis(1, 0, 0, Math.min(ax, bx, cx), Math.max(ax, bx, cx), hx, dx, eps) || !this.axis(0, 0, 1, Math.min(az, bz, cz), Math.max(az, bz, cz), hz, dz, eps)) return;
    for (let k = 0; k < 9; k += 3) for (let a = 0; a < 3; a++) {
      const ex = e[k], ey = e[k + 1], ez = e[k + 2]; if (a === 0) { x = 0; y = ez; z = -ey; } else if (a === 1) { x = -ez; y = 0; z = ex; } else { x = ey; y = -ex; z = 0; }
      l = Math.sqrt(x * x + y * y + z * z); if (l < 1e-3 * (Math.abs(ex) + Math.abs(ey) + Math.abs(ez))) continue; x /= l; y /= l; z /= l;
      const p = ax * x + ay * y + az * z, r = bx * x + by * y + bz * z, s = cx * x + cy * y + cz * z;
      if (!this.axis(x, y, z, Math.min(p, r, s), Math.max(p, r, s), hx * Math.abs(x) + hy * Math.abs(y) + hz * Math.abs(z), dx * x + dy * y + dz * z, eps)) return;
    }
    if (!this.startOut) { out.startSolid = true; if (!this.getOut) { out.allSolid = true; } if (out.tri < 0) out.tri = i; return; }
    if (this.enter < this.leave && this.enter > -1 && this.enter < out.fraction) { out.fraction = Math.max(0, this.enter); out.tri = i; out.nx = this.ax; out.ny = this.ay; out.nz = this.az; }
  }

  /** Uma caixa parada encosta em alguma face? */
  touches(cx: number, cy: number, cz: number, hx: number, hy: number, hz: number): boolean { const o: BoxClip = { fraction: 1, startSolid: false, allSolid: false, tri: -1, nx: 0, ny: 0, nz: 0 }; this.sweep(cx, cy, cz, 0, 0, 0, hx, hy, hz, 0, o); return o.startSolid; }
}
