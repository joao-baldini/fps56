// Converte um .glb de mapa para o formato do jogo: src/client/render/mapas/<id>.bin
// node tools/glb-mapa.mjs <prison|hangar> <arquivo.glb>
// Precisa do Chromium do Playwright só para gravar as texturas em WebP.
import fs from 'node:fs';
import os from 'node:os';
import { createRequire } from 'node:module';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
const { TriMesh, SHOT } = await import(new URL('../src/shared/trimesh.ts', import.meta.url).href);
/** Quanto de céu, ou de vão livre, cada ponto enxerga: média de raios no hemisfério da normal. */
function bake({ vs, tg, pts, sky }, a, b) {
  const mesh = new TriMesh(vs, tg), N = 40, DIR = Array.from({ length: N }, (_, i) => { const u = (i + 0.5) / N, q = i * 2.399963, s = Math.sqrt(u); return [Math.cos(q) * s, Math.sqrt(1 - u), Math.sin(q) * s]; }), out = new Float32Array(b - a);
  for (let i = a; i < b; i++) { const p = pts.subarray(i * 6, i * 6 + 3), n = pts.subarray(i * 6 + 3, i * 6 + 6), L = Math.hypot(n[0], n[2]) || 1, t = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [-n[2] / L, 0, n[0] / L], w = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]], o = { x: p[0] + n[0] * 0.05, y: p[1] + n[1] * 0.05, z: p[2] + n[2] * 0.05 }; let s = 0;
    for (const [x, h, z] of DIR) { const r = mesh.hits(o, { x: t[0] * x + n[0] * h + w[0] * z, y: t[1] * x + n[1] * h + w[1] * z, z: t[2] * x + n[2] * h + w[2] * z }, sky)[0]; s += r ? 0.55 * (r.t / sky) : 1; }
    out[i - a] = s / N; }
  return out;
}
if (!isMainThread) { const { a, b, ...d } = workerData; parentPort.postMessage(bake(d, a, b)); process.exit(0); }
const [id, file] = process.argv.slice(2), t0 = performance.now(), log = (...a) => console.log(((performance.now() - t0) / 1000).toFixed(1) + 's', ...a);
/** Regiões de cada atlas, em fração da imagem: [u0, v0, u1, v1, material]; a última vale para o resto. */
const ALL = [0, 0, 1, 1], R = (d, ...l) => [...l, [...ALL, d]];
/** Corredor entre a porta dupla do A e a Lavanderia do Prison, com moldura e degraus; texturas do próprio mapa. */
function corredor(quad) {
  const A = 17.57, B = 21.09, a = 17.65, b = 21.01, F = 1.72, T = 4.05, C = 4.13, Z0 = 2.03, Z1 = 5.505, zf = 1.62, up = [0, 1, 0], dn = [0, -1, 0], px = [1, 0, 0], nx = [-1, 0, 0], pz = [0, 0, 1], nz = [0, 0, -1];
  const verde = (k) => (p) => [p[k] * 0.1175, 2 + (p[1] - 1.99) * 0.0983], reboco = (p) => [p[2] * 0.12, 2.25 + (p[0] - A) * 0.045], moldura = (k) => (p) => [0.52 + 0.03 * Math.min(1, Math.abs(p[k] - (k ? zf : a)) / 0.4), 0.45 + (p[1] - F) * 0.175], trave = (p) => [0.52 + (p[1] - T) * 0.19 + Math.abs(p[2] - zf) * 0.05, 0.4 + (p[0] - A) * 0.16], degrau = (y) => (p) => [p[0] * 0.12, 2.63 + (p[1] - y + 0.1925) * 0.066], piso = (z) => (p) => [p[0] * 0.12, 2.64 + (p[2] - z) * 0.11], lado = (p) => [p[2] * 0.12, 2.632 + p[1] * 0.004];
  const V = (x, y0, y1, z0, z1, n, uv, m) => quad([[x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]], n, uv, m), W = (z, x0, x1, y0, y1, n, uv, m) => quad([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], n, uv, m), H = (y, x0, x1, z0, z1, n, uv, m) => quad([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], n, uv, m);
  V(A, F, C, Z0, Z1, px, verde(2), 'atlas1'); V(B, F, C, Z0, Z1, nx, verde(2), 'atlas1'); H(C, A, B, Z0, Z1, dn, reboco, 'atlas1');
  for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) { const w = (B - A) / 3, d = (Z1 - zf) / 3, x = A + i * w, z = zf + k * d; H(F, x, x + w, z, z + d, up, (p) => [0.85 + 0.15 * (p[0] - x) / w, 0.56 + 0.15 * (p[2] - z) / d], 'atlas5'); }
  // encontro do corredor, mais largo, com os dois vãos: é onde a folha aberta encosta
  for (const [z, n] of [[Z1, nz], [Z0, pz]]) { W(z, A, a, F, C, n, verde(0), 'atlas1'); W(z, b, B, F, C, n, verde(0), 'atlas1'); W(z, a, b, T, C, n, verde(0), 'atlas1'); }
  // moldura do lado da Lavanderia, funda o bastante para receber os canos cortados
  for (const [x, o, n, m] of [[a, 17.47, px, nx], [b, 21.19, nx, px]]) { V(x, F, T, zf, Z0, n, moldura(2), 'atlas5'); V(o, 0.95, 4.21, zf, 1.85, m, moldura(2), 'atlas5'); W(zf, Math.min(x, o), Math.max(x, o), 0.95, 4.21, nz, moldura(0), 'atlas5'); }
  H(T, a, b, zf, Z0, dn, trave, 'atlas5'); H(4.21, 17.47, 21.19, zf, 1.85, up, trave, 'atlas5'); W(zf, a, b, T, 4.21, nz, trave, 'atlas5');
  // quatro espelhos de 19 cm, do piso do corredor ao da Lavanderia
  for (let i = 0; i < 4; i++) { const y = F - i * 0.1925, z = zf - i * 0.28; W(z, 17.47, 21.19, y - 0.1925, y, nz, degrau(y), 'atlas2'); if (i) { H(y, 17.47, 21.19, z, z + 0.28, up, piso(z), 'atlas2'); V(17.47, 0.93, y, z, z + 0.28, nx, lado, 'atlas2'); V(21.19, 0.93, y, z, z + 0.28, px, lado, 'atlas2'); } }
}
const CFG = {
  prison: {
    // vãos abertos na malha: a folha da porta do A, a parede azul e os canos na frente dela; o sétimo valor limita o corte a um material
    cut: [[17.6, 1.5, 5.506, 21.05, 4.1, 5.518, 'GlassWindow_LOD0'], [17.65, 1.72, 1.8, 21.01, 4.05, 1.88], [17.47, 1.02, 0.7, 21.19, 4.21, 1.835]], build: corredor,
    // folhas da porta: figura e recorte [u0, v0, u1, v1] da esquerda e da direita
    leaf: { img: 5, uv: [[0.21, 0.66, 0.44, 1], [0.12, 0.66, 0.35, 1]] },
    scale: 100, at: [3, 0.45, 0], play: [-52, -30, 44, 48], cell: 1.7, sky: 14, floor: 0.4,
    mats: {
      mask13: null, decals10: null, decals12: null,
      atlas11: { img: 3, reg: R('neve', [0.12, 0, 0.5, 0.25, 'dirt'], [0.16, 0.5, 0.5, 0.65, 'metal'], [0, 0.65, 0.5, 1, 'concrete']) },
      atlas5: { img: 4, reg: R('metal', [0, 0.36, 0.5, 1, 'concrete']) },
      GlassWindow_LOD0: { img: 5, reg: R('metal', [0.52, 0, 1, 0.1, 'wood']) },
      atlas9: { img: 6, reg: R('metal', [0, 0, 0.48, 0.38, 'wood'], [0.5, 0.3, 0.68, 0.6, 'wood'], [0, 0.44, 0.42, 1, 'wood']) },
      atlas8: { img: 7, reg: R('metal', [0.64, 0, 1, 0.56, 'wood'], [0, 0.5, 0.35, 0.7, 'concrete'], [0.35, 0.5, 0.56, 0.7, 'neve'], [0, 0.7, 0.3, 1, 'metal'], [0.3, 0.7, 0.58, 1, 'plaster']) },
      atlas1: { img: 8, reg: R('brick') },
      atlas2: { img: 9, reg: R('wood', [-99, 0.5, 99, 0.7, 'brick'], [-99, 0.7, 99, 1, 'metal']) },
      atlas7: { img: 10, reg: R('brick', [0.2, 0.3, 0.63, 0.57, 'metal'], [0.5, 0.72, 1, 1, 'metal'], [0, 0.57, 0.5, 1, 'tiles']) },
      atlas3: { img: 11, reg: R('wood', [0.5, 0, 1, 1, 'plaster']) },
      atlas4: { img: 12, reg: R('brick', [0, 0, 0.5, 0.5, 'tiles'], [0.5, 0, 1, 0.5, 'plaster']) },
    },
  },
  hangar: {
    scale: 1, at: [-63.5, -35.82, 58.4], play: [-51, -23, 51, 23], cell: 2.4, sky: 7, floor: 0.5, fine: new Set(['container', 'brick', 'concrete']),
    mats: {
      'materialssimplenocollision_sh.001': null, 'decals.001': null, 'Objectseffectslightsvl_kosov.001': null, 'materialsspecialcollision_pro.001': null,
      'on.001': { mat: 'glow', tint: 0xfff2d4 }, 'metal_general.001': { mat: 'metal', tint: 0x59656d }, 'supply_palette.001': { mat: 'crate', tint: 0xc8d0b4 },
      'sides.001': { mat: 'container', by: [0xb8432f, 0x2f6f9f, 0xd9a126, 0x3c8f6a, 0xc9ccc8, 0x7a4a2c] }, 'wood.001': { mat: 'crate', tint: 0xffffff },
      'electro_loader_b.001': { mat: 'panel', tint: 0x3a4248 }, 'electro_loader_a.001': { mat: 'panel', tint: 0xf0b01e }, 'glass.001': { mat: 'panel', tint: 0x4d6a78 },
      'door.001': { mat: 'metal', tint: 0x8c9499 }, 'Wood.001': { mat: 'wood', tint: 0xe6d3b4 }, 'box.001': { mat: 'crate', tint: 0xb9c0a4 }, 'metal.001': { mat: 'metal', tint: 0x8a6a4a },
      'windows.001': { mat: 'glow', tint: 0xd6e8f4, pass: true }, 'roof.001': { mat: 'metal', tint: 0x8b949a }, 'metal_sheet.001': { mat: 'container', tint: 0x9aa7ae }, 'brick.001': { mat: 'brick', tint: 0xffffff },
      'grid.001': { mat: 'metal', tint: 0x4d565c }, 'barrels.001': { mat: 'metal', by: [0x2d62a8, 0xb8432f, 0x3f7f4c] }, 'tyre.001': { mat: 'rubber', tint: 0x4a4d50 }, 'details.001': { mat: 'metal', tint: 0x5f7360 },
      'metal_floor.001': { mat: 'metal', tint: 0x7d868c }, 'barrel.001': { mat: 'metal', by: [0xc8472f, 0x2f6f9f] }, 'main.001': { mat: 'metal', tint: 0x8f989e }, 'hangar_floor.001': { mat: 'concrete', tint: 0xffffff }, 'concrete.001': { mat: 'concrete', tint: 0xe6e6e0 }, fire_stand: { mat: 'metal', tint: 0xc0392b },
    },
  },
};
const cfg = CFG[id]; if (!cfg || !file) throw new Error('uso: node tools/glb-mapa.mjs <prison|hangar> <arquivo.glb>');

// ---- leitura do GLB em coordenadas do mundo
const b = fs.readFileSync(file), n0 = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n0).toString()), bin = b.subarray(28 + n0);
const mul = (a, c) => { const o = Array(16).fill(0); for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) for (let l = 0; l < 4; l++) o[k * 4 + i] += a[l * 4 + i] * c[k * 4 + l]; return o; };
const rd = (ai) => { const a = j.accessors[ai], v = j.bufferViews[a.bufferView], nc = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], f = { 5126: ['readFloatLE', 4], 5125: ['readUInt32LE', 4], 5123: ['readUInt16LE', 2], 5121: ['readUInt8', 1] }[a.componentType], st = v.byteStride || nc * f[1], o = (v.byteOffset || 0) + (a.byteOffset || 0), r = a.componentType === 5126 ? new Float32Array(a.count * nc) : new Uint32Array(a.count * nc); for (let k = 0; k < a.count; k++) for (let c = 0; c < nc; c++) r[k * nc + c] = bin[f[0]](o + k * st + c * f[1]); return r; };
const raw = []; { const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], walk = (i, m) => { const q = j.nodes[i]; if (q.matrix) m = mul(m, q.matrix); else if (q.translation || q.rotation || q.scale) throw new Error('nó com TRS: ' + q.name); if (q.mesh !== undefined) for (const p of j.meshes[q.mesh].primitives) { const c = cfg.mats[j.materials[p.material].name]; if (c === undefined) throw new Error('material sem regra: ' + j.materials[p.material].name); if (!c) continue; const v = rd(p.attributes.POSITION), w = new Float32Array(v.length); for (let k = 0; k < v.length; k += 3) for (let d = 0; d < 3; d++) w[k + d] = (m[d] * v[k] + m[4 + d] * v[k + 1] + m[8 + d] * v[k + 2] + m[12 + d]) * cfg.scale + cfg.at[d]; raw.push({ c, v: w, uv: rd(p.attributes.TEXCOORD_0), idx: rd(p.indices) }); } for (const c of q.children || []) walk(c, m); }; for (const r of j.scenes[0].nodes) walk(r, I); }
if (cfg.cut) for (const r of raw) {
  const v = [...r.v], uv = [...r.uv], idx = [];
  for (let i = 0; i < r.idx.length; i += 3) {
    const t = [0, 1, 2].map((k) => { const q = r.idx[i + k]; return [r.v[q * 3], r.v[q * 3 + 1], r.v[q * 3 + 2], r.uv[q * 2], r.uv[q * 2 + 1]]; }), on = cfg.cut.filter((c) => (!c[6] || r.c === cfg.mats[c[6]]) && [0, 1, 2].every((d) => Math.max(...t.map((q) => q[d])) > c[d] && Math.min(...t.map((q) => q[d])) < c[d + 3]));
    if (!on.length) { idx.push(r.idx[i], r.idx[i + 1], r.idx[i + 2]); continue; }
    let l = [t]; for (const c of on) l = l.flatMap((poly) => { const keep = []; let rest = poly; for (let d = 0; d < 6 && rest.length > 2; d++) { const x = d % 3, g = d < 3 ? 1 : -1, ins = [], out = []; rest.forEach((p, k) => { const q = rest[(k + 1) % rest.length], e = (p[x] - c[d]) * g, f = (q[x] - c[d]) * g; if (e >= 0) ins.push(p); if (e <= 0) out.push(p); if (e * f < 0) { const m = p.map((w, o) => w + (q[o] - w) * e / (e - f)); ins.push(m); out.push(m); } }); if (out.length > 2) keep.push(out); rest = ins; } return keep; });
    for (const o of l) for (let k = 1; k < o.length - 1; k++) for (const p of [o[0], o[k], o[k + 1]]) { idx.push(v.length / 3); v.push(p[0], p[1], p[2]); uv.push(p[3], p[4]); }
  }
  r.v = Float32Array.from(v); r.uv = Float32Array.from(uv); r.idx = Uint32Array.from(idx);
}
cfg.build?.((P, n, uv, m) => { const e = [0, 1, 2].map((k) => P[1][k] - P[0][k]), f = [0, 1, 2].map((k) => P[2][k] - P[0][k]), s = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2]; raw.push({ c: cfg.mats[m], v: Float32Array.from(P.flat()), uv: Float32Array.from(P.flatMap(uv)), idx: s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2] }); });
log('primitivas', raw.length);

// ---- triângulos por lote (material + textura), subdivididos na área de jogo para a luz gravada
const [X0, Z0, X1, Z1] = cfg.play, groups = new Map(), key3 = (x, y, z) => Math.round(x * 100) + ',' + Math.round(y * 100) + ',' + Math.round(z * 100);
for (const { c, v, uv, idx } of raw) {
  // peças soltas: cor por peça
  const up = new Map(), root = (a) => { while (up.get(a) !== a) { up.set(a, up.get(up.get(a))); a = up.get(a); } return a; }, id3 = [];
  if (c.by) for (let i = 0; i < v.length; i += 3) { const k = key3(v[i], v[i + 1], v[i + 2]); id3.push(k); if (!up.has(k)) up.set(k, k); }
  if (c.by) for (let i = 0; i < idx.length; i += 3) { const a = root(id3[idx[i]]); up.set(root(id3[idx[i + 1]]), a); up.set(root(id3[idx[i + 2]]), a); }
  const hue = new Map();
  for (let i = 0; i < idx.length; i += 3) {
    const T = [0, 1, 2].map((k) => { const a = idx[i + k]; return [v[a * 3], v[a * 3 + 1], v[a * 3 + 2], uv[a * 2], uv[a * 2 + 1]]; });
    const n = [0, 0, 0]; { const e = [0, 1, 2].map((k) => T[1][k] - T[0][k]), f = [0, 1, 2].map((k) => T[2][k] - T[0][k]); n[0] = e[1] * f[2] - e[2] * f[1]; n[1] = e[2] * f[0] - e[0] * f[2]; n[2] = e[0] * f[1] - e[1] * f[0]; const L = Math.hypot(...n); if (L < 1e-7) continue; for (let k = 0; k < 3; k++) n[k] /= L; }
    let mat = c.mat; if (c.reg) { const u = (T[0][3] + T[1][3] + T[2][3]) / 3, w = (T[0][4] + T[1][4] + T[2][4]) / 3, fu = u - Math.floor(u), fw = w - Math.floor(w); mat = c.reg.find(([a, d, e, f]) => fu >= a && fu <= e && fw >= d && fw <= f)[4]; }
    let tint = c.tint ?? 0xffffff; if (c.by) { const r = root(id3[idx[i]]); if (!hue.has(r)) { const [x, y, z] = r.split(',').map(Number); hue.set(r, c.by[Math.abs(Math.imul(Math.round(x / 40) * 31 + Math.round(z / 40) * 17 + Math.round(y / 100) * 7, 2654435761) >> 8) % c.by.length]); } tint = hue.get(r); }
    const g = mat + '|' + (c.img ?? '') + '|' + (c.pass ? 1 : 0); if (!groups.has(g)) groups.set(g, { mat, img: c.img, pass: !!c.pass, t: [] }); const fine = cfg.fine ? cfg.fine.has(mat) : true;
    const lim = (p, q) => { const x = (p[0] + q[0]) / 2, z = (p[2] + q[2]) / 2, y = (p[1] + q[1]) / 2; return fine && x > X0 && x < X1 && z > Z0 && z < Z1 && y < 9 ? cfg.cell : 1e9; };
    const cut = (P, dep) => { const s = [0, 1, 2].map((k) => { const p = P[k], q = P[(k + 1) % 3]; return dep < 7 && Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > lim(p, q); }), m = [0, 1, 2].map((k) => P[k].map((x, d) => (x + P[(k + 1) % 3][d]) / 2)), [A, B, C] = P, [ab, bc, ca] = m, d = dep + 1, k = s.filter(Boolean).length;
      if (!k) { groups.get(g).t.push({ P, n, tint }); return; }
      if (k === 3) { cut([A, ab, ca], d); cut([ab, B, bc], d); cut([ca, bc, C], d); cut([ab, bc, ca], d); return; }
      if (k === 1) { if (s[0]) { cut([A, ab, C], d); cut([ab, B, C], d); } else if (s[1]) { cut([A, B, bc], d); cut([A, bc, C], d); } else { cut([A, B, ca], d); cut([ca, B, C], d); } return; }
      if (!s[2]) { cut([ab, B, bc], d); cut([A, ab, bc], d); cut([A, bc, C], d); } else if (!s[0]) { cut([bc, C, ca], d); cut([A, B, bc], d); cut([A, bc, ca], d); } else { cut([ca, A, ab], d); cut([B, C, ca], d); cut([B, ca, ab], d); } };
    cut(T, 0);
  }
}
const total = [...groups.values()].reduce((s, g) => s + g.t.length, 0); log('lotes', groups.size, 'triângulos', total);

// ---- luz gravada: quanto do céu ou do vão cada vértice enxerga
const vs = new Float32Array(total * 9), tg = new Int32Array(total); { let o = 0; for (const g of groups.values()) for (const { P } of g.t) { for (const p of P) { vs[o * 9 + P.indexOf(p) * 3] = p[0]; vs[o * 9 + P.indexOf(p) * 3 + 1] = p[1]; vs[o * 9 + P.indexOf(p) * 3 + 2] = p[2]; } tg[o++] = g.pass ? 0 : SHOT; } }
const memo = new Map(), list = [], lk = (p, n) => key3(p[0], p[1], p[2]) + '|' + n.map((x) => Math.round(x * 4)).join();
for (const g of groups.values()) if (g.mat !== 'glow') for (const { P, n } of g.t) for (const p of P) { if (p[0] < X0 - 6 || p[0] > X1 + 6 || p[2] < Z0 - 6 || p[2] > Z1 + 6) continue; const k = lk(p, n); if (memo.has(k)) continue; memo.set(k, memo.size); list.push(p[0], p[1], p[2], ...n); }
const pts = new Float32Array(list), W = Math.max(1, os.availableParallelism() - 1), np = memo.size, baked = new Float32Array(np);
await Promise.all(Array.from({ length: W }, (_, i) => { const a = Math.floor(np * i / W), b = Math.floor(np * (i + 1) / W); return new Promise((ok, no) => new Worker(new URL(import.meta.url), { argv: process.argv.slice(2), workerData: { vs, tg, pts, sky: cfg.sky, a, b } }).on('message', (r) => { baked.set(r, a); ok(); }).on('error', no)); }));
const light = (p, n) => { const i = memo.get(lk(p, n)); return i === undefined ? 1 : baked[i]; };
// ---- normais suaves até 40 graus
const near = new Map(); for (const g of groups.values()) for (const { P, n } of g.t) for (const p of P) { const k = key3(p[0], p[1], p[2]); let l = near.get(k); if (!l) near.set(k, (l = [])); if (!l.some((m) => Math.abs(m[0] - n[0]) + Math.abs(m[1] - n[1]) + Math.abs(m[2] - n[2]) < 0.01)) l.push(n); }
const soft = (p, n) => { const o = [0, 0, 0]; for (const m of near.get(key3(p[0], p[1], p[2]))) if (m[0] * n[0] + m[1] * n[1] + m[2] * n[2] > 0.766) for (let k = 0; k < 3; k++) o[k] += m[k]; const L = Math.hypot(...o) || 1; return o.map((x) => x / L); };

// ---- gravação
const STEP = 200, chunks = [], head = { step: 1 / STEP, batches: [], images: [] }; let at = 0;
const put = (a) => { const q = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - (q.length & 3)) & 3, o = at; chunks.push(q, Buffer.alloc(pad)); at += q.length + pad; return o; };
const imgs = [...new Set([...groups.values()].map((g) => g.img).filter((x) => x !== undefined))];
for (const g of groups.values()) {
  let map = new Map(), pos = [], nor = [], col = [], uvs = [], ix = [];
  const flush = () => { if (!ix.length) return; const nv = pos.length / 3, B = { mat: g.mat, n: nv, ni: ix.length, pos: put(Int16Array.from(pos)), nor: put(Int8Array.from(nor)), col: put(Uint8Array.from(col)), idx: put(Uint16Array.from(ix)) }; if (g.pass) B.pass = 1; if (g.img !== undefined) { B.img = imgs.indexOf(g.img); B.uv = put(Float32Array.from(uvs)); } head.batches.push(B); map = new Map(); pos = []; nor = []; col = []; uvs = []; ix = []; };
  for (const { P, n, tint } of g.t) { if (pos.length / 3 > 65500) flush(); const add = [];
    for (const p of P) { const m = soft(p, n), l = g.mat === 'glow' ? 1 : cfg.floor + (1 - cfg.floor) * light(p, n), q = [Math.round(p[0] * STEP), Math.round(p[1] * STEP), Math.round(p[2] * STEP)], m8 = m.map((x) => Math.round(x * 127)), lin = (s) => { const x = ((tint >> s) & 255) / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }, c = [16, 8, 0].map((s) => Math.round(255 * lin(s) * l)), k = q + '|' + m8 + '|' + c + (g.img === undefined ? '' : '|' + p[3].toFixed(4) + ',' + p[4].toFixed(4)); let i = map.get(k);
      if (q.some((x) => Math.abs(x) > 32767)) { add.length = 0; break; } if (i === undefined) { map.set(k, (i = pos.length / 3)); pos.push(...q); nor.push(...m8, 0); col.push(...c, 255); if (g.img !== undefined) uvs.push(p[3], p[4]); } add.push(i); }
    if (add.length === 3 && add[0] !== add[1] && add[1] !== add[2] && add[0] !== add[2]) ix.push(...add); }
  flush();
}
log('luz gravada em', memo.size, 'pontos');
if (imgs.length) { const require = createRequire(import.meta.url), { chromium } = require('playwright'), br = await chromium.launch(), pg = await br.newPage();
  for (const i of imgs) { const v = j.bufferViews[j.images[j.textures[i]?.source ?? i].bufferView], src = 'data:image/png;base64,' + bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength).toString('base64'); const w = await pg.evaluate(async (s) => { const im = new Image(); im.src = s; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0); return c.toDataURL('image/webp', 0.82).split(',')[1]; }, src), buf = Buffer.from(w, 'base64'); head.images.push({ at: put(buf), n: buf.length }); }
  await br.close(); }
if (cfg.leaf) head.leaf = { img: imgs.indexOf(cfg.leaf.img), uv: cfg.leaf.uv };
let H = Buffer.from(JSON.stringify(head)); H = Buffer.concat([H, Buffer.alloc((4 - (H.length & 3)) & 3, 32)]); const L = Buffer.alloc(4); L.writeUInt32LE(H.length);
const out = new URL(`../src/client/render/mapas/${id}.bin`, import.meta.url); fs.writeFileSync(out, Buffer.concat([L, H, ...chunks]));
log('gravado', (fs.statSync(out).size / 1048576).toFixed(2), 'MB', 'vértices', head.batches.reduce((s, q) => s + q.n, 0), 'triângulos', head.batches.reduce((s, q) => s + q.ni / 3, 0), 'imagens', (head.images.reduce((s, q) => s + q.n, 0) / 1048576).toFixed(2), 'MB');
