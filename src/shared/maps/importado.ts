import type { Vec3 } from '../math.ts';
import type { Solid } from '../world.ts';
import type { Floor, MapBuilder } from './builder.ts';

/** Peças comuns aos mapas vindos de arquivo .glb: barreiras que só seguram o corpo e o piso do radar. */
type XZ = readonly [number, number];
const GHOST = { mat: 'concrete', tint: 0xffffff, uv: 'world', clip: true, shot: false, visible: false } as const;
/** Prisma invisível sobre um polígono convexo, em qualquer sentido. Bala, granada e olhar passam. */
export function prisma(b: MapBuilder, pts: readonly XZ[], y0: number, y1: number): void {
  const a = pts.reduce((s, [x, z], i) => { const [u, w] = pts[(i + 1) % pts.length]; return s + x * w - u * z; }, 0), p = a > 0 ? [...pts].reverse() : pts, n = p.length;
  const verts: Vec3[] = [...p.map(([x, z]) => ({ x, y: y1, z })), ...p.map(([x, z]) => ({ x, y: y0, z }))];
  b.solids.push({ ...GHOST, verts, faces: [p.map((_, i) => i), p.map((_, i) => 2 * n - 1 - i), ...p.map((_, i) => [n + i, n + (i + 1) % n, (i + 1) % n, i])] } as Solid);
}
/** Divisa fechada: uma parede invisível por lado, com a espessura para fora. */
export function divisa(b: MapBuilder, pts: readonly XZ[], y0: number, y1: number): void {
  const a = pts.reduce((s, [x, z], i) => { const [u, w] = pts[(i + 1) % pts.length]; return s + x * w - u * z; }, 0), s = a > 0 ? 1 : -1;
  pts.forEach(([x, z], i) => { const [u, w] = pts[(i + 1) % pts.length], L = Math.hypot(u - x, w - z), dx = (u - x) / L, dz = (w - z) / L, nx = dz * s * 0.5, nz = -dx * s * 0.5; prisma(b, [[x, z], [u, w], [u + nx + dx * 0.3, w + nz + dz * 0.3], [x + nx - dx * 0.3, z + nz - dz * 0.3]], y0, y1); });
}
/** Piso do radar gravado por tools/mapa-piso.mjs. */
export function planta(text: string): Floor[] {
  const d = new Uint16Array(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer), out: Floor[] = [], G = 0.25;
  for (let i = 0; i < d.length; i += 5) { const x0 = (d[i] - 1000) * G - G / 2, z0 = (d[i + 1] - 1000) * G - G / 2, k = d[i + 4] & 3; out.push({ x0, z0, x1: x0 + d[i + 2] * G, z1: z0 + d[i + 3] * G, y: (d[i + 4] >> 2) * 0.3 - 10, roof: k === 1, block: k > 1 ? k - 1 : undefined }); }
  return out;
}
/** Teto só para o corpo: `y` no geral e mais alto dentro de cada zona [x0, z0, x1, z1, y]. Telhado e topo de muro ficam fora do alcance. */
export function teto(b: MapBuilder, [x0, z0, x1, z1]: readonly number[], y: number, zones: readonly (readonly number[])[]): void {
  let free = [[x0, z0, x1, z1]];
  for (const [a, c, d, e, h] of zones) {
    prisma(b, [[a, c], [d, c], [d, e], [a, e]], h, h + 0.4);
    // parede entre as duas alturas, para ninguém entrar por cima do teto baixo
    for (const [p, q, r, s] of [[a - 0.3, c, a, e], [d, c, d + 0.3, e], [a, c - 0.3, d, c], [a, e, d, e + 0.3]]) prisma(b, [[p, q], [r, q], [r, s], [p, s]], y, h + 0.4);
    free = free.flatMap(([p, q, r, s]) => { if (r <= a || p >= d || s <= c || q >= e) return [[p, q, r, s]]; const o: number[][] = [], m = Math.max(q, c), n = Math.min(s, e); if (q < c) o.push([p, q, r, c]); if (s > e) o.push([p, e, r, s]); if (p < a) o.push([p, m, a, n]); if (r > d) o.push([d, m, r, n]); return o; });
  }
  for (const [p, q, r, s] of free) prisma(b, [[p, q], [r, q], [r, s], [p, s]], y, y + 0.4);
}
