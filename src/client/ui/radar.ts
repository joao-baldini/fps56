import type { GameMap } from '../../shared/maps/builder.ts';
import { MATS } from '../../shared/materials.ts';
import { clamp } from '../../shared/math.ts';
import type { Settings } from '../settings.ts';

export interface Plan { canvas: HTMLCanvasElement; to: (x: number, z: number) => [number, number]; k: number }
/** Vista de cima do mapa, desenhada a partir dos próprios blocos de colisão. `letters`: escreve o nome dos bombsites. */
export function drawPlan(map: GameMap, W: number, H: number, letters = true): Plan {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!, [x0, z0, x1, z1] = map.bounds, k = Math.min(W / (x1 - x0), H / (z1 - z0)) * 0.96;
  const to = (x: number, z: number): [number, number] => [W / 2 + (x - (x0 + x1) / 2) * k, H / 2 + (z - (z0 + z1) / 2) * k];
  const hex = (n: number) => '#' + n.toString(16).padStart(6, '0'); g.fillStyle = hex(map.theme.ground); g.fillRect(0, 0, W, H);
  const sites = () => { for (const s of map.sites) { const [a, b] = to(s.x0, s.z0), [d, e] = to(s.x1, s.z1); g.fillStyle = 'rgba(255,210,31,.55)'; g.fillRect(a, b, d - a, e - b); } };
  if (map.plan) { layered(g, map, to, k); sites(); objects(g, map, to); } else {
  sites();
  const list = map.solids.filter((s) => s.visible && s.clip).map((s) => ({ s, y: Math.max(...s.verts.map((v) => v.y)) })).filter((o) => o.y > 0.3).sort((a, b) => a.y - b.y);
  for (const { s, y } of list) { g.beginPath(); s.faces[0].forEach((i, n) => { const [a, b] = to(s.verts[i].x, s.verts[i].z); if (n) g.lineTo(a, b); else g.moveTo(a, b); }); g.closePath(); g.fillStyle = s.tint === 0xffffff ? hex(MATS[s.mat].dust) : hex(s.tint); g.fill(); g.fillStyle = `rgba(20,26,30,${y > 1.7 ? 0.5 : 0.12})`; g.fill(); }
  }
  if (letters) {
    g.fillStyle = '#161a1d'; g.font = `800 ${Math.round(3 * k)}px "Archivo Variable",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const s of map.sites) { const [a, b] = to((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2); g.fillText(s.name, a, b); }
  }
  return { canvas: c, to, k };
}
type G = CanvasRenderingContext2D; type To = (x: number, z: number) => [number, number];
/** Mapas com desnível: só aparece onde se anda, mais claro quanto mais alto, com contorno e linha nos degraus. */
function layered(g: G, map: GameMap, to: To, k: number): void {
  const F = [...map.plan!.floors].sort((a, b) => a.y - b.y), lo = F[0].y, hi = Math.max(F[F.length - 1].y, lo + 1), rect = (f: typeof F[number], e = 0) => { const [a, b] = to(f.x0, f.z0), [c, d] = to(f.x1, f.z1); g.fillRect(a - e, b - e, c - a + e * 2, d - b + e * 2); };
  g.fillStyle = '#2b3237'; g.fillRect(0, 0, g.canvas.width, g.canvas.height); g.fillStyle = '#eef1f0'; for (const f of F) rect(f, Math.max(1, k * 0.32));
  for (const f of F) { const t = (f.y - lo) / (hi - lo), v = Math.round(104 + t * 74); g.fillStyle = f.block ? (f.block > 1 ? '#3a4248' : '#5d666b') : f.roof ? `rgb(${v - 22},${v - 16},${v - 10})` : `rgb(${v},${v + 3},${v + 2})`; rect(f, 0.4); }
}
/** Caixas, muros e colunas em cima do piso de cada lugar. */
function objects(g: G, map: GameMap, to: To): void {
  const F = map.plan!.floors, floor = (x: number, z: number, top: number) => { let y = -Infinity; for (const f of F) if (x >= f.x0 - 0.01 && x <= f.x1 + 0.01 && z >= f.z0 - 0.01 && z <= f.z1 + 0.01 && f.y < top - 0.05) y = Math.max(y, f.y); return y; };
  for (const s of map.solids.slice(map.plan!.from)) {
    if (!s.clip || !s.visible && !s.shot) continue; let lo = Infinity, hi = -Infinity, x = 0, z = 0; for (const v of s.verts) { lo = Math.min(lo, v.y); hi = Math.max(hi, v.y); x += v.x / s.verts.length; z += v.z / s.verts.length; }
    const y = floor(x, z, hi), h = hi - y; if (h < 0.3 || h === Infinity || lo > y + 1.9) continue; const pts = s.verts.map((v) => to(v.x, v.z)).sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (l: [number, number][]) => { const o: [number, number][] = []; for (const p of l) { while (o.length > 1 && (o[o.length - 1][0] - o[o.length - 2][0]) * (p[1] - o[o.length - 2][1]) - (o[o.length - 1][1] - o[o.length - 2][1]) * (p[0] - o[o.length - 2][0]) <= 0) o.pop(); o.push(p); } o.pop(); return o; };
    g.beginPath(); [...half(pts), ...half([...pts].reverse())].forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath(); g.fillStyle = h > 1.6 ? '#3a4248' : '#5d666b'; g.fill();
  }
}

/** Planta nítida o bastante para o minimapa aproximado e para o mapa completo. */
export function radarPlan(map: GameMap): Plan { const [x0, z0, x1, z1] = map.bounds, k = Math.min(16, 1200 / Math.max(x1 - x0, z1 - z0)); return drawPlan(map, Math.ceil((x1 - x0) * k), Math.ceil((z1 - z0) * k), false); }

/** Pontos de tela por metro com zoom 100%, para um minimapa de 190 px. */
const SCALE = 5.25;
export interface View { cx: number; cz: number; s: number; rot: number }
/** Recorte do mapa mostrado em `px` pontos: centro, escala e giro. Sem centralizar, o quadro para na borda do mapa e o boneco é que anda. */
export function radarView(b: GameMap['bounds'], px: number, x: number, z: number, yaw: number, S: Pick<Settings, 'mmRotate' | 'mmCenter' | 'mmZoom'>, full = false): View {
  const [x0, z0, x1, z1] = b, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
  if (full) return { cx: mx, cz: mz, s: (px * 0.97) / Math.max(x1 - x0, z1 - z0), rot: 0 };
  const rot = S.mmRotate ? yaw : 0, s = (SCALE * (px / 190) * S.mmZoom) / 100; if (S.mmCenter) return { cx: x, cz: z, s, rot };
  const h = (px / 2 / s) * (Math.abs(Math.cos(rot)) + Math.abs(Math.sin(rot))), fit = (v: number, a: number, c: number) => (c - a <= h * 2 ? (a + c) / 2 : clamp(v, a + h, c - h));
  return { cx: fit(x, x0, x1), cz: fit(z, z0, z1), s, rot };
}
/** Lugar de um ponto do mundo no quadro. */
export function radarAt(v: View, px: number, x: number, z: number): [number, number] { const a = (x - v.cx) * v.s, b = (z - v.cz) * v.s, c = Math.cos(v.rot), n = Math.sin(v.rot); return [px / 2 + a * c - b * n, px / 2 + a * n + b * c]; }

/** `yaw`: desenha para onde a pessoa olha. `stick`: fora do quadro, fica preso na borda. */
export interface Mark { x: number; z: number; color: string; r: number; yaw?: number; stick?: boolean }
export function paintRadar(el: HTMLCanvasElement, px: number, map: GameMap, plan: Plan, me: { x: number; z: number; yaw: number }, marks: Mark[], S: Settings, full = false): void {
  const N = Math.round(px * Math.min(2, devicePixelRatio || 1)); if (el.width !== N) el.width = el.height = N;
  const g = el.getContext('2d')!, v = radarView(map.bounds, px, me.x, me.z, me.yaw, S, full), q = N / px, icon = (S.mmIcon / 100) * (full ? 1.25 : 1), round = !full && S.mmRound;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, N, N); g.globalAlpha = full ? 1 : S.mmAlpha / 100;
  const [x, y] = plan.to(v.cx, v.cz), z = (v.s * q) / plan.k; g.translate(N / 2, N / 2); g.rotate(v.rot); g.scale(z, z); g.translate(-x, -y); g.drawImage(plan.canvas, 0, 0);
  g.setTransform(q, 0, 0, q, 0, 0); g.globalAlpha = 1; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.font = `800 ${Math.max(13, Math.min(30, 3 * v.s))}px "Archivo Variable",sans-serif`;
  for (const s of map.sites) { const [a, b] = radarAt(v, px, (s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.7)'; g.strokeText(s.name, a, b); g.fillStyle = '#161a1d'; g.fillText(s.name, a, b); }
  for (const m of marks) {
    let [a, b] = radarAt(v, px, m.x, m.z); const r = m.r * icon, e = px / 2 - r - 1;
    if (m.stick) { const i = a - px / 2, j = b - px / 2, k = round ? Math.min(1, e / (Math.hypot(i, j) || 1)) : 1; a = px / 2 + clamp(i * k, -e, e); b = px / 2 + clamp(j * k, -e, e); }
    g.save(); g.translate(a, b); g.fillStyle = m.color; g.strokeStyle = 'rgba(22,26,29,.85)'; g.lineWidth = 1.5; g.beginPath();
    if (m.yaw === undefined) g.arc(0, 0, r, 0, 7); else { g.rotate(v.rot - m.yaw); g.arc(0, 0, r, -Math.PI / 2 + 0.75, -Math.PI / 2 - 0.75); g.lineTo(0, -r * 1.9); g.closePath(); }
    g.stroke(); g.fill(); g.restore();
  }
  const [a, b] = radarAt(v, px, me.x, me.z); g.translate(a, b); g.rotate(v.rot - me.yaw); g.scale(icon, icon); g.fillStyle = '#fff'; g.strokeStyle = '#161a1d'; g.lineWidth = 1.8;
  g.beginPath(); g.moveTo(0, -7.5); g.lineTo(5.5, 5.5); g.lineTo(0, 2.5); g.lineTo(-5.5, 5.5); g.closePath(); g.stroke(); g.fill();
}
