import type { GameMap } from '../../shared/maps/builder.ts';
import { MATS } from '../../shared/materials.ts';

/** Vista de cima do mapa, desenhada a partir dos próprios blocos de colisão. */
export function drawPlan(map: GameMap, W: number, H: number): { canvas: HTMLCanvasElement; to: (x: number, z: number) => [number, number]; k: number } {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!, [x0, z0, x1, z1] = map.bounds, k = Math.min(W / (x1 - x0), H / (z1 - z0)) * 0.96;
  const to = (x: number, z: number): [number, number] => [W / 2 + (x - (x0 + x1) / 2) * k, H / 2 + (z - (z0 + z1) / 2) * k];
  const hex = (n: number) => '#' + n.toString(16).padStart(6, '0'); g.fillStyle = hex(map.theme.ground); g.fillRect(0, 0, W, H);
  for (const s of map.sites) { const [a, b] = to(s.x0, s.z0), [d, e] = to(s.x1, s.z1); g.fillStyle = 'rgba(255,210,31,.55)'; g.fillRect(a, b, d - a, e - b); }
  const list = map.solids.filter((s) => s.visible && s.clip).map((s) => ({ s, y: Math.max(...s.verts.map((v) => v.y)) })).filter((o) => o.y > 0.3).sort((a, b) => a.y - b.y);
  for (const { s, y } of list) { g.beginPath(); s.faces[0].forEach((i, n) => { const [a, b] = to(s.verts[i].x, s.verts[i].z); if (n) g.lineTo(a, b); else g.moveTo(a, b); }); g.closePath(); g.fillStyle = s.tint === 0xffffff ? hex(MATS[s.mat].dust) : hex(s.tint); g.fill(); g.fillStyle = `rgba(20,26,30,${y > 1.7 ? 0.5 : 0.12})`; g.fill(); }
  g.fillStyle = '#161a1d'; g.font = `800 ${Math.round(3 * k)}px "Archivo Variable",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const s of map.sites) { const [a, b] = to((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2); g.fillText(s.name, a, b); }
  return { canvas: c, to, k };
}
