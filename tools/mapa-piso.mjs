// Percorre um mapa importado andando, caindo e pulando a partir dos nascimentos.
// Com --telhados, tampa antes todo telhado, marquise e topo de muro alcançável (src/shared/maps/<id>Telhados.ts) e repete até não sobrar nenhum.
// node tools/mapa-piso.mjs <prison|hangar> [saida.json] [--telhados]: mostra vazamentos e lugares altos e grava o piso do radar em src/shared/maps/<id>Piso.ts.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const R = new URL('../src/shared/', import.meta.url).href, args = process.argv.slice(2), roofs = args.includes('--telhados'), [id, dump] = args.filter((a) => !a.startsWith('--'));
const { fit } = await import(R + 'maps/shell.ts'), { getMap } = await import(R + 'maps/index.ts'), { World } = await import(R + 'world.ts');
const d = fs.readFileSync(new URL(`../src/client/render/mapas/${id}.bin`, import.meta.url)), map = getMap(id); fit(map, d.buffer.slice(d.byteOffset, d.byteOffset + d.length));
const w = new World(map.solids, map.ladders), mesh = w.shell.mesh, G = 0.25, H = 0.4064, HS = 0.6858, HT = 0.9144, STEP = 0.4572, [X0, Z0, X1, Z1] = map.bounds, t0 = performance.now();
const v = (x, y, z) => ({ x, y, z }), key = (i, k) => (i + 2000) * 4096 + k + 2000, nodes = [], seen = new Map();
const add = (x, y, z, from, how) => { const k = key(Math.round(x / G), Math.round(z / G)), l = seen.get(k); if (l?.some((n) => Math.abs(nodes[n].y - y) < 0.16)) return; if (l) l.push(nodes.length); else seen.set(k, [nodes.length]); const q = nodes[from]; nodes.push({ x, y, z, from, how, d: q ? q.d + Math.hypot(x - q.x, z - q.z) : 0, a: q ? q.a : nodes.length }); };
const fall = (x, y, z, h, from, how) => { const a = v(x, y + h, z), g = w.sweep(a, v(x, a.y - 14, z), H, h, H); if (g.startSolid || g.fraction === 1 || g.normal.y < 0.7) return false; add(x, g.pos.y - h, z, from, how); return true; };
for (const s of [...map.bombSpawns.flat(), ...map.dmSpawns]) if (!fall(s.x, s.y + 0.1, s.z, HT, -1, 0)) console.log('nascimento preso', s);
const D = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]; let voids = 0;
for (let i = 0; i < nodes.length && performance.now() - t0 < 100000; i++) {
  const n = nodes[i], gx = Math.round(n.x / G) * G, gz = Math.round(n.z / G) * G, up = STEP * w.sweep(v(n.x, n.y + 0.01 + HS, n.z), v(n.x, n.y + 0.01 + HS + STEP, n.z), H, HS, H).fraction, y = n.y + 0.01 + up; let close = false;
  for (const [a, b] of D) { const x = gx + a * G, z = gz + b * G; if (x < X0 - 12 || x > X1 + 12 || z < Z0 - 12 || z > Z1 + 12) continue; const m = w.sweep(v(n.x, y + HS, n.z), v(x, y + HS, z), H, HS, H); if (m.startSolid || m.fraction < 1) { close = true; continue; } if (!fall(x, y, z, HS, i, 0)) voids++; }
  if (!close && ((Math.round(gx / G) & 7) || (Math.round(gz / G) & 7))) continue; if (close && ((Math.round(gx / G) & 1) || (Math.round(gz / G) & 1))) continue;
  // pulo agachado: 7,67 m/s para cima, 6,35 m/s para a frente
  for (const [a, b] of D) { const q = (a && b ? 0.7071 : 1) * 6.35 / 32; let p = v(n.x, n.y + 0.02 + HS, n.z), vy = 7.67; p = w.sweep(p, v(p.x, p.y + 0.229, p.z), H, HS, H).pos;
    for (let s = 0; s < 34; s++) { let m = w.sweep(p, v(p.x + a * q, p.y, p.z + b * q), H, HS, H); if (m.startSolid) break; p = m.pos; const dy = vy / 32 - 0.0099; vy -= 0.635; m = w.sweep(p, v(p.x, p.y + dy, p.z), H, HS, H); if (m.startSolid) break; p = m.pos; if (m.fraction < 1) { if (dy < 0) { if (m.normal.y >= 0.7) add(p.x, p.y - HS, p.z, i, 1); break; } vy = 0; } } }
}
console.log(id, 'pontos', nodes.length, 'quedas sem chão', voids, ((performance.now() - t0) / 1000).toFixed(0) + 's');
const out = nodes.filter((n) => n.x < X0 || n.x > X1 || n.z < Z0 || n.z > Z1); console.log('fora dos limites', out.length, out.slice(0, 5).map((n) => [n.x, n.y, n.z].map((q) => +q.toFixed(1)).join()).join(' ; '));
if (dump) fs.writeFileSync(dump, JSON.stringify(nodes.map((n) => [n.x, n.y, n.z, n.d, n.how, n.from].map((q) => +q.toFixed(2)))));

// ---- telhados: superfície a que só se chega pulando e que fica mais de 2,5 m acima do chão ao lado
if (roofs) {
  const HIGH = 2.5, walk = new Set(), grow = (q, ok, st, out) => { while (q.length) { const i = q.pop(), n = nodes[i]; for (const [a, b] of D) for (const m of seen.get(key(Math.round(n.x / G) + a, Math.round(n.z / G) + b)) ?? []) if (!out.has(m) && ok(m) && Math.abs(nodes[m].y - n.y) < st) { out.add(m); q.push(m); } } return out; };
  const first = nodes.flatMap((n, i) => (n.from < 0 ? [i] : [])); first.forEach((i) => walk.add(i)); grow(first, () => true, STEP, walk);
  const near = (n) => { let best = 1e9, y = 0; for (let r = 0; r < 14 && best > 1e8; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; for (const m of seen.get(key(Math.round(n.x / G) + a, Math.round(n.z / G) + b)) ?? []) if (walk.has(m) && nodes[m].y < n.y && Math.hypot(a, b) < best) { best = Math.hypot(a, b); y = nodes[m].y; } } return best > 1e8 ? -99 : y; };
  const file = new URL(`../src/shared/maps/${id}Telhados.ts`, import.meta.url), cell = new Map(), done = new Set(); let bad = 0;
  nodes.forEach((n, i) => {
    if (walk.has(i) || done.has(i)) return; const c = grow([i], (m) => !walk.has(m) && !done.has(m), 0.46, new Set([i])), l = [...c]; l.forEach((m) => done.add(m));
    const up = l.map((m) => nodes[m].y - near(nodes[m])).sort((a, b) => a - b); if (up[up.length >> 1] < HIGH) return; bad += l.length;
    const firm = l.map((m) => { const q = nodes[m], g = w.sweep(v(q.x, q.y + 0.3, q.z), v(q.x, q.y - 0.3, q.z), 0.01, 0.01, 0.01); return g.fraction < 1; }), at = new Set(l.flatMap((m, k) => (firm[k] ? [key(Math.round(nodes[m].x / G), Math.round(nodes[m].z / G))] : [])));
    // na beirada só conta o que está sobre o telhado, para a cabeça não bater no vazio ao lado dele
    l.forEach((m, k) => { const q = nodes[m], a = Math.round(q.x / G), b = Math.round(q.z / G); if (!firm[k]) for (let e = -2; e <= 2; e++) for (let f = -2; f <= 2; f++) if (at.has(key(a + e, b + f))) return; const h = Math.floor(q.y * 2) + 1, o = key(a, b); if (!cell.has(o) || cell.get(o) > h) cell.set(o, h); });
  });
  const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8').match(/= (\[.*\]);/s)[1]) : [], add = [];
  for (const k of [...cell.keys()].sort((a, b) => a - b)) { if (!cell.has(k)) continue; const h = cell.get(k), i = Math.floor(k / 4096) - 2000, z = (k % 4096) - 2000; let W = 1, E = 1; while (cell.get(key(i, z + W)) === h) W++; for (;;) { let ok = true; for (let r = 0; r < W && ok; r++) ok = cell.get(key(i + E, z + r)) === h; if (!ok) break; E++; } for (let a = 0; a < E; a++) for (let r = 0; r < W; r++) cell.delete(key(i + a, z + r)); add.push([i * G - G / 2, z * G - G / 2, (i + E) * G - G / 2, (z + W) * G - G / 2, h / 2]); }
  console.log('telhados: pontos', bad, 'blocos novos', add.length, 'total', old.length + add.length);
  if (add.length) { fs.writeFileSync(file, `// Gerado por tools/mapa-piso.mjs --telhados. Não editar à mão.\n/** Blocos só para o corpo em cima de telhados e muros: [x0, z0, x1, z1, y de baixo]. */\nexport const telhados: readonly (readonly number[])[] = ${JSON.stringify([...old, ...add])};\n`); process.exit(spawnSync(process.execPath, process.argv.slice(1), { stdio: 'inherit' }).status ?? 1); }
}
// ---- piso do radar: quadrados de 25 cm em volta de cada ponto; tipo 0 aberto, 1 coberto, 2 objeto baixo, 3 objeto alto
const base = nodes.filter((n) => n.how === 0 || true), cells = new Map(), done = new Set();
const floorAt = (x, y, z) => { const g = w.sweep(v(x, y, z), v(x, y - 6, z), 0.001, 0.001, 0.001); return g.fraction < 1 && !g.startSolid ? g.pos.y : -99; };
// só o que se alcança andando conta como chão; em cima de caixa é objeto
const foot = new Set(); { const q = []; nodes.forEach((n, i) => { if (n.from < 0) { foot.add(i); q.push(i); } }); while (q.length) { const i = q.pop(), n = nodes[i]; for (const [a, b] of D) for (const m of seen.get(key(Math.round(n.x / G) + a, Math.round(n.z / G) + b)) ?? []) if (!foot.has(m) && Math.abs(nodes[m].y - n.y) < STEP) { foot.add(m); q.push(m); } } }
for (const f of foot) { const n = nodes[f], ci = Math.round(n.x / G), ck = Math.round(n.z / G); for (let i = ci - 2; i <= ci + 2; i++) for (let k = ck - 2; k <= ck + 2; k++) { const dk = key(i, k) * 100 + Math.round(n.y / 0.4) + 50; if (done.has(dk)) continue; const x = i * G, z = k * G; if (!w.clear(v(n.x, n.y + 1, n.z), v(x, n.y + 1, z))) continue; done.add(dk); const y = floorAt(x, n.y + 1, z); if (Math.abs(y - n.y) > 0.6) continue; const l = cells.get(key(i, k)) ?? []; if (l.some((c) => Math.abs(c.y - y) < 0.8)) continue; l.push({ y, kind: mesh.hits(v(x, y + 1.4, z), v(0, 1, 0), 6).some((r) => r.front) ? 1 : 0 }); cells.set(key(i, k), l); } }
const at = (k) => [Math.floor(k / 4096) - 2000, (k % 4096) - 2000], fl = new Map([...cells].map(([k, l]) => [k, l.slice()])), vis = new Set();
for (const k of [...cells.keys()]) { const [i0, k0] = at(k); for (const [a, b] of D.slice(0, 4)) { const s = key(i0 + a, k0 + b); if (cells.has(s) || vis.has(s)) continue; const st = [s], g = []; vis.add(s); let big = false; while (st.length) { const c = st.pop(); g.push(c); const [i, q] = at(c); if (i * G < X0 - 3 || i * G > X1 + 3 || q * G < Z0 - 3 || q * G > Z1 + 3) { big = true; continue; } for (const [e, f] of D.slice(0, 4)) { const n = key(i + e, q + f); if (!cells.has(n) && !vis.has(n)) { vis.add(n); st.push(n); } } }
  if (big || g.length > 900) continue; for (const c of g) { const [i, q] = at(c); let y = -99; for (let r = 1; r < 24 && y < -90; r++) for (const [e, f] of D.slice(0, 4)) { const m = cells.get(key(i + e * r, q + f * r)); if (m) y = Math.max(y, ...m.map((z) => z.y)); } const t = floorAt(i * G, y + 4, q * G) - y; if (t > 3.4 || t < -2) continue; fl.set(c, [{ y, kind: t > 1.7 ? 3 : t > 0.3 ? 2 : 0 }]); } } }
const rects = [], lay = []; for (const [k, l] of fl) l.sort((a, b) => a.y - b.y).forEach((c, n) => { (lay[n] ??= new Map()).set(k, Math.round((c.y + 10) / 0.3) * 4 + c.kind); });
for (const m of lay) { const left = new Map(m); for (const k of [...m.keys()].sort((a, b) => a - b)) { if (!left.has(k)) continue; const q = left.get(k), [i, z] = at(k); let W = 1, E = 1; while (left.get(key(i, z + W)) === q) W++; for (;;) { let ok = true; for (let r = 0; r < W && ok; r++) if (left.get(key(i + E, z + r)) !== q) ok = false; if (!ok) break; E++; } for (let a = 0; a < E; a++) for (let r = 0; r < W; r++) left.delete(key(i + a, z + r)); rects.push([i + 1000, z + 1000, E, W, q]); } }
const F = Uint16Array.from(rects.flat()), file = new URL(`../src/shared/maps/${id}Piso.ts`, import.meta.url);
fs.writeFileSync(file, `// Gerado por tools/mapa-piso.mjs. Não editar à mão.\n/** Piso jogável em quadrados de 25 cm: [x, z, largura, fundo, altura*4 + tipo]. */\nexport const piso = '${Buffer.from(F.buffer).toString('base64')}';\n`);
console.log('radar: quadrados', cells.size, 'camadas', lay.length, 'retângulos', rects.length, 'kB', (fs.statSync(file).size / 1024) | 0, 'andando', foot.size);
// lugares a que só se chega pulando, agrupados
const cl = []; nodes.forEach((n, i) => { if (foot.has(i)) return; let c = cl.find((c) => Math.abs(c.y - n.y) < 0.4 && n.x > c.x0 - 0.8 && n.x < c.x1 + 0.8 && n.z > c.z0 - 0.8 && n.z < c.z1 + 0.8); if (!c) cl.push((c = { y: n.y, x0: n.x, x1: n.x, z0: n.z, z1: n.z, n: 0 })); c.n++; c.x0 = Math.min(c.x0, n.x); c.x1 = Math.max(c.x1, n.x); c.z0 = Math.min(c.z0, n.z); c.z1 = Math.max(c.z1, n.z); });
for (const c of cl.filter((c) => c.y > 1.7).sort((a, b) => b.n - a.n).slice(0, 40)) console.log('alto', c.y.toFixed(1), 'x', c.x0.toFixed(1), c.x1.toFixed(1), 'z', c.z0.toFixed(1), c.z1.toFixed(1), 'n', c.n);
