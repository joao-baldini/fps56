import * as THREE from 'three';
import type { MatId } from '../../shared/materials.ts';
import { rng } from '../../shared/math.ts';
import { settings, type Filter } from '../settings.ts';

const N = 512;
type G = CanvasRenderingContext2D;

/** [cor base, metros por repetição, desenho]. Tudo é gerado aqui: nenhum arquivo de imagem é baixado. */
const DEFS: Record<MatId, [string, number, (g: G, r: () => number) => void]> = {
  sand: ['#dcc296', 6, (g, r) => { blot(g, r, 60, '#c9a977', 0.1); blot(g, r, 40, '#efdcb6', 0.12); specks(g, r, 2600, ['#b8976a', '#f3e4c4'], 2); }],
  sandstone: ['#d9bd8f', 3, (g, r) => { blocks(g, r, 4, 2, ['#d9bd8f', '#cfae7d', '#e2caa0', '#d3b486'], 5, '#a98a5e'); specks(g, r, 1500, ['#b8976a', '#efdcb6'], 2); }],
  sandbrick: ['#cda776', 3, (g, r) => { blocks(g, r, 8, 4, ['#cda776', '#c39a68', '#d8b586', '#c8a070'], 4, '#97774c'); blot(g, r, 14, '#8f6d43', 0.08); }],
  plaster: ['#eee3cf', 4, (g, r) => { blot(g, r, 50, '#d9c9ad', 0.13); blot(g, r, 30, '#fff8ea', 0.2); cracks(g, r, 4, '#b7a587'); }],
  concrete: ['#b4b5b1', 4, (g, r) => { blot(g, r, 60, '#9c9e9b', 0.12); specks(g, r, 1800, ['#8f918f', '#cfd0cc'], 2); lines(g, 2, '#8c8e8b'); }],
  asphalt: ['#7e8184', 5, (g, r) => { blot(g, r, 40, '#6b6e72', 0.14); specks(g, r, 5200, ['#5f6266', '#9a9da0', '#6e7175'], 2); cracks(g, r, 3, '#55585c'); }],
  brick: ['#b0674c', 2, (g, r) => blocks(g, r, 8, 4, ['#b0674c', '#a25a41', '#bb7558', '#97533c'], 5, '#d2c3ae')],
  marble: ['#efebe2', 4, (g, r) => { blocks(g, r, 4, 2, ['#efebe2', '#f4f1ea', '#e8e3d8'], 3, '#c9c2b3'); cracks(g, r, 6, '#d6cfc1'); }],
  azulejo: ['#f3eee0', 2.4, (g,r) => {
    for (let y=0;y<N;y+=128) for (let x=0;x<N;x+=128) {
      g.save(); g.translate(x+64,y+64);
      g.strokeStyle='#9aaab1'; g.lineWidth=3; g.strokeRect(-64,-64,128,128);
      for(let i=0;i<4;i++){
        g.rotate(Math.PI/2);
        g.fillStyle=r()<0.5?'#245281':'#2d628f';
        g.beginPath(); g.moveTo(0,0); g.quadraticCurveTo(-37,-28,0,-56);
        g.quadraticCurveTo(37,-28,0,0); g.fill();
        g.strokeStyle='#5d91af'; g.lineWidth=6;
        g.beginPath(); g.arc(64,64,44,Math.PI,Math.PI*1.5); g.stroke();
        g.fillStyle='#b9d6d5'; g.fillRect(-4,-36,8,17);
      }
      g.fillStyle='#dea044'; g.fillRect(-8,-8,16,16); g.restore();
    }
  }],
  tiles: ['#d8cdb8', 4, (g, r) => blocks(g, r, 4, 4, ['#d8cdb8', '#cfc2aa', '#e0d7c5', '#d3c7b0'], 4, '#ab9f88', true)],
  roof: ['#ffffff', 2, (g, r) => blocks(g, r, 8, 8, ['#f3f3f3', '#dedede', '#ffffff'], 6, '#a9a9a9')],
  grass: ['#7d9a4c', 4, (g, r) => specks(g, r, 9000, ['#6c8a3f', '#94b05d', '#5e7a37'], 3)],
  hedge: ['#4f7a3a', 2, (g, r) => { for (let i = 0; i < 2600; i++) { g.fillStyle = ['#3f682f', '#5f8d45', '#74a355', '#345a28'][Math.floor(r() * 4)]; g.beginPath(); g.ellipse(r() * N, r() * N, 9, 5, r() * 6, 0, 7); g.fill(); } }],
  crate: ['#c1935a', 1, (g, r) => {
    for (let i = 0; i < 6; i++) { g.fillStyle = ['#c1935a', '#b5864e', '#cb9f67'][i % 3]; g.fillRect(0, (i * N) / 6, N, N / 6 - 4); grain(g, r, 0, (i * N) / 6, N, N / 6, '#9a7040'); }
    g.fillStyle = '#a87842'; const w = 62; for (const [x, y, a, b] of [[0, 0, N, w], [0, N - w, N, w], [0, 0, w, N], [N - w, 0, w, N]]) { g.fillRect(x, y, a, b); g.strokeStyle = '#6f4c26'; g.lineWidth = 5; g.strokeRect(x, y, a, b); }
    g.save(); g.translate(N / 2, N / 2); g.rotate(-Math.PI / 4); g.fillStyle = '#ad7d46'; g.fillRect(-N * 0.56, -30, N * 1.12, 60); g.strokeRect(-N * 0.56, -30, N * 1.12, 60); g.restore();
    g.fillStyle = '#4b3218'; for (const x of [30, N - 30]) for (const y of [30, N - 30]) { g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); }
  }],
  // caixote de porto: tábuas claras, para a pintura dar a cor
  caixote: ['#f1f0ec', 1, (g, r) => {
    for (let i = 0; i < 6; i++) { g.fillStyle = ['#efeeea', '#e2e1dc', '#f8f7f4'][i % 3]; g.fillRect(0, (i * N) / 6, N, N / 6 - 4); g.fillStyle = 'rgba(40,46,54,.55)'; g.fillRect(0, ((i + 1) * N) / 6 - 5, N, 5); grain(g, r, 0, (i * N) / 6, N, N / 6, '#a9a7a0'); }
    const w = 52; g.fillStyle = '#d9d7d0'; g.strokeStyle = 'rgba(60,58,54,.6)'; g.lineWidth = 4; for (const [x, y, a, b] of [[0, 0, w, N], [N - w, 0, w, N], [0, 0, N, w], [0, N - w, N, w], [N / 2 - w / 2, 0, w, N]]) { g.fillRect(x, y, a, b); g.strokeRect(x, y, a, b); }
    g.fillStyle = '#6a6458'; for (const x of [26, N / 2, N - 26]) for (const y of [26, N - 26]) { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); }
  }],
  wood: ['#a97e4d', 2, (g, r) => { for (let i = 0; i < 6; i++) { g.fillStyle = ['#a97e4d', '#9c7242', '#b58a58'][i % 3]; g.fillRect((i * N) / 6, 0, N / 6 - 4, N); } grain(g, r, 0, 0, N, N, '#80592e'); }],
  metal: ['#dfe2e5', 2, (g, r) => { blot(g, r, 30, '#c3c8cc', 0.16); specks(g, r, 500, ['#b4b9bd', '#ffffff'], 2); }],
  container: ['#e6e8ea', 1.2, (g, r) => {
    const n = 4; for (let i = 0; i < n; i++) { const x = (i * N) / n, w = N / n, l = g.createLinearGradient(x, 0, x + w, 0); l.addColorStop(0, '#8d9296'); l.addColorStop(0.16, '#ffffff'); l.addColorStop(0.5, '#eceef0'); l.addColorStop(0.62, '#a3a8ac'); l.addColorStop(1, '#c4c8cb'); g.fillStyle = l; g.fillRect(x, 0, w, N); }
    blot(g, r, 14, '#7a5a40', 0.07);
  }],
  panel: ['#f2f4f5', 2, (g, r) => { blot(g, r, 20, '#dfe4e7', 0.2); lines(g, 2, '#bcc4c9'); }],
  rubber: ['#d6dade', 2, (g, r) => { specks(g, r, 2200, ['#c2c8cd', '#eaedef'], 2); lines(g, 2, '#b3bbc1'); }],
  water: ['#7fcbd6', 4, (g, r) => blot(g, r, 60, '#b5e7ea', 0.2)],
  // paralelepípedo assentado em fiadas, com as quinas gastas
  cobble: ['#8f8474', 2.6, (g, r) => {
    const c = ['#c3b8a4', '#b5a993', '#cdc3b0', '#a99d88', '#bcae98'], h = N / 12;
    for (let y = 0; y < 12; y++) { let x = -(y % 2) * 26; while (x < N) { const w = 38 + ((x * 7 + y * 31) % 23); g.fillStyle = c[Math.floor(r() * 5)]; g.beginPath(); g.roundRect(x + 2, y * h + 2, w - 4, h - 4, 9); g.fill(); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x + 8, y * h + 4, w - 16, 4); g.fillStyle = 'rgba(0,0,0,.13)'; g.fillRect(x + 8, y * h + h - 8, w - 16, 4); x += w; } }
    blot(g, r, 14, '#6d6353', 0.07);
  }],
  // reboco antigo: manchas largas e tijolo aparecendo em poucos lugares
  stucco: ['#f2e6d0', 5, (g, r) => {
    blot(g, r, 46, '#d2bd98', 0.13); blot(g, r, 26, '#fffaf0', 0.22);
    for (const [x, y, w] of [[96, 420, 3], [360, 150, 2]]) for (let j = 0; j < 4; j++) for (let i = 0; i < w + (j % 2); i++) { g.fillStyle = ['#c08a68', '#b57d5c', '#c99775'][(i + j) % 3]; g.globalAlpha = 0.75; g.fillRect(x + i * 38 - (j % 2) * 19, y + j * 17, 34, 13); }
    g.globalAlpha = 1; cracks(g, r, 6, '#a58e6a');
  }],
  neve: ['#f4f7fa', 5, (g, r) => { blot(g, r, 50, '#d5e1ea', 0.14); blot(g, r, 30, '#ffffff', 0.4); specks(g, r, 900, ['#ffffff', '#dfe8ef'], 2); }],
  dirt: ['#a8987a', 6, (g, r) => { blot(g, r, 60, '#8d7d60', 0.12); blot(g, r, 34, '#8ea05c', 0.12); specks(g, r, 2600, ['#7d6d52', '#c4b596', '#8a9a58'], 3); }],
  // cal passada a brocha: quase branca, com camadas largas e leves
  cal: ['#f8f6f0', 5, (g, r) => {
    blot(g, r, 36, '#dfe1e2', 0.1); blot(g, r, 30, '#ffffff', 0.35); g.lineWidth = 5;
    for (let i = 0; i < 60; i++) { const x = r() * N, y = r() * N, w = 40 + r() * 90, a = (r() - 0.5) * 0.7; g.strokeStyle = i % 2 ? 'rgba(255,255,255,.3)' : 'rgba(206,212,216,.07)'; for (const dx of [-N, 0]) for (const dy of [-N, 0]) { g.beginPath(); g.moveTo(x + dx, y + dy); g.quadraticCurveTo(x + dx + w / 2, y + dy + a * 30, x + dx + w, y + dy + a * w); g.stroke(); } }
    specks(g, r, 160, ['#e6e5df', '#ffffff'], 2);
  }],
  // pedra irregular com a junta pintada de branco, como nas ruas das Cíclades
  lages: ['#ebe7da', 4, (g, r) => {
    const n = 10, q = N / n, c = ['#bdb7ab', '#c8c1b3', '#b3aea4', '#d0c8b9', '#bab6ae', '#c4baa6'], pt: number[][] = []; for (let i = 0; i < n * n; i++) pt.push([(i % n + 0.12 + r() * 0.76) * q, (Math.floor(i / n) + 0.12 + r() * 0.76) * q, r()]);
    const at = (i: number, j: number) => { const p = pt[((j + n) % n) * n + (i + n) % n]; return [p[0] + Math.floor(i / n) * N, p[1] + Math.floor(j / n) * N, p[2]]; };
    for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) {
      const [x, y, k] = at(i, j); let poly: number[][] = [[x - q * 2, y - q * 2], [x + q * 2, y - q * 2], [x + q * 2, y + q * 2], [x - q * 2, y + q * 2]];
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (a || b) { const [u, v] = at(i + a, j + b), dx = u - x, dy = v - y, L = Math.hypot(dx, dy), d = L / 2 - 2.8, side = (p: number[]) => ((p[0] - x) * dx + (p[1] - y) * dy) / L - d, out: number[][] = []; poly.forEach((p, h) => { const o = poly[(h + 1) % poly.length], s = side(p), t = side(o); if (s <= 0) out.push(p); if (s * t < 0) out.push([p[0] + (o[0] - p[0]) * s / (s - t), p[1] + (o[1] - p[1]) * s / (s - t)]); }); poly = out; }
      if (poly.length < 3) continue; const mid = (a: number[], b: number[]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], m0 = mid(poly[poly.length - 1], poly[0]);
      g.beginPath(); g.moveTo(m0[0], m0[1]); poly.forEach((p, h) => { const m = mid(p, poly[(h + 1) % poly.length]); g.quadraticCurveTo(p[0], p[1], m[0], m[1]); }); g.closePath(); g.fillStyle = c[Math.floor(k * 6)]; g.fill(); g.strokeStyle = 'rgba(90,84,74,.28)'; g.lineWidth = 2; g.stroke();
    }
    specks(g, r, 1500, ['#8d887e', '#d9d3c6'], 2); blot(g, r, 10, '#8f897c', 0.06);
  }],
  // tábuas pintadas: a cor vem do vértice
  pintura: ['#f1f1ee', 1.6, (g, r) => { for (let i = 0; i < 6; i++) { g.fillStyle = ['#f4f4f1', '#e9e9e6', '#ffffff'][i % 3]; g.fillRect((i * N) / 6, 0, N / 6 - 3, N); g.fillStyle = 'rgba(40,46,54,.5)'; g.fillRect(((i + 1) * N) / 6 - 4, 0, 4, N); } grain(g, r, 0, 0, N, N, '#a9aeb2'); }],
  glow: ['#ffffff', 1, () => {}],
};

function blot(g: G, r: () => number, n: number, c: string, a: number): void {
  g.globalAlpha = a; g.fillStyle = c;
  for (let i = 0; i < n; i++) { const x = r() * N, y = r() * N, q = 20 + r() * 80, f = 0.4 + r() * 0.6; for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) { g.beginPath(); g.ellipse(x + dx, y + dy, q, q * f, 0, 0, 7); g.fill(); } }
  g.globalAlpha = 1;
}
function specks(g: G, r: () => number, n: number, c: string[], s: number): void {
  g.globalAlpha = 0.5; for (let i = 0; i < n; i++) { g.fillStyle = c[i % c.length]; g.fillRect(r() * N, r() * N, s * (0.5 + r()), s * (0.5 + r())); } g.globalAlpha = 1;
}
function blocks(g: G, r: () => number, rows: number, cols: number, c: string[], gap: number, mortar: string, aligned = false): void {
  g.fillStyle = mortar; g.fillRect(0, 0, N, N);
  const h = N / rows, w = N / cols;
  for (let y = 0; y < rows; y++) for (let x = -1; x <= cols; x++) {
    const off = aligned ? 0 : (y % 2) * w * 0.5, X = x * w + off + gap / 2, Y = y * h + gap / 2, W = w - gap, H = h - gap;
    g.fillStyle = c[(y * 7 + ((x + cols) % cols) * 3) % c.length]; g.fillRect(X, Y, W, H);
    g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(X, Y, W, 4); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(X, Y + H - 5, W, 5);
  }
  specks(g, r, 900, ['#0002', '#fff3'], 3);
}
function grain(g: G, r: () => number, x: number, y: number, w: number, h: number, c: string): void {
  g.strokeStyle = c; g.globalAlpha = 0.28; g.lineWidth = 2; const v = h >= w;
  for (let i = 0; i < 16; i++) { const k = r(); g.beginPath(); if (v) { g.moveTo(x + k * w, y); g.lineTo(x + k * w + r() * 8, y + h); } else { g.moveTo(x, y + k * h); g.lineTo(x + w, y + k * h + r() * 8 - 4); } g.stroke(); }
  g.globalAlpha = 1;
}
function cracks(g: G, r: () => number, n: number, c: string): void {
  g.strokeStyle = c; g.globalAlpha = 0.5; g.lineWidth = 2;
  for (let i = 0; i < n; i++) { let x = 60 + r() * 390, y = 60 + r() * 390; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 70; y += r() * 34; g.lineTo(x, y); } g.stroke(); }
  g.globalAlpha = 1;
}
function lines(g: G, n: number, c: string): void {
  g.fillStyle = c; for (let i = 0; i < n; i++) { g.fillRect(0, (i * N) / n, N, 4); g.fillRect((i * N) / n, 0, 4, N); }
}

export const tileSize = (m: MatId): number => DEFS[m][1];
const cache = new Map<MatId, THREE.CanvasTexture<HTMLCanvasElement>>();
const ANISO: Record<Filter, number> = { bi: 1, tri: 1, af2: 2, af4: 4, af8: 8, af16: 16 };
/** Aplica filtro a uma textura e devolve ela mesma. */
function filter<T extends THREE.Texture>(t: T): T { t.minFilter = settings.filter === 'bi' ? THREE.LinearMipmapNearestFilter : THREE.LinearMipmapLinearFilter; t.anisotropy = ANISO[settings.filter] ?? 1; t.needsUpdate = true; return t; }
function paint(m: MatId, c: HTMLCanvasElement): void {
  const n = settings.tex; c.width = c.height = n;
  const g = c.getContext('2d')!; g.scale(n / N, n / N); g.fillStyle = DEFS[m][0]; g.fillRect(0, 0, N, N); DEFS[m][2](g, rng(m.length * 971 + m.charCodeAt(0)));
}
/** Redesenha tudo depois de mudar qualidade ou filtragem de textura. */
export function refreshTextures(): void { for (const [m, t] of cache) { if (t.image.width !== settings.tex) { t.dispose(); paint(m, t.image); } filter(t); } }
export function texture(m: MatId): THREE.Texture {
  let t = cache.get(m);
  if (t) return t;
  const c = document.createElement('canvas'); paint(m, c);
  t = filter(new THREE.CanvasTexture(c)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  cache.set(m, t); return t;
}
/** Disco suave para fumaça, poeira e clarões. */
export function softDot(noise = false): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, r = rng(5);
  for (let i = 0; i < (noise ? 26 : 1); i++) {
    const x = noise ? 64 + (r() - 0.5) * 58 : 64, y = noise ? 64 + (r() - 0.5) * 58 : 64, q = noise ? 18 + r() * 18 : 62, l = g.createRadialGradient(x, y, 0, x, y, q);
    l.addColorStop(0, noise ? 'rgba(255,255,255,.34)' : 'rgba(255,255,255,1)'); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l; g.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(c);
}
