import { STAND_H, HULL } from '../constants.ts';
import type { MatId } from '../materials.ts';
import { v3, type Vec3 } from '../math.ts';
import { World } from '../world.ts';
import { MapBuilder, type BoxOpts, type Court, type Floor, type Place, type Prop, type Spawn } from './builder.ts';

type Dir = 'x+' | 'x-' | 'z+' | 'z-';
export type Rect = [x0: number, z0: number, x1: number, z1: number];
/** Aparência de um prédio. `h` é a altura do topo, em metros, contada do piso mais baixo do mapa. */
export interface Style {
  mat: MatId; tint: number; h: number;
  /** Rodapé e cornija. */ trim: number; trimMat?: MatId;
  roof: MatId; roofTint: number; /** Telhado de quatro águas em vez de laje com beiral. */ hip?: boolean;
  /** Cor das folhas de janela; sem ela a parede fica cega. */ win?: number; door?: number; awn?: number; /** Portão de enrolar no lugar de porta. */ shutter?: boolean; /** Forro das passagens cobertas por este prédio. */ ceil?: MatId;
}
export interface ZoneOpts {
  /** Sobe até esta altura na direção `dir`, em rampa ou em escada. */ y1?: number; dir?: Dir; stairs?: boolean;
  mat?: MatId; tint?: number;
  /** Passagem coberta: pé-direito em metros e o estilo do prédio que fica por cima. */ roof?: number; over?: string;
  /** Sem fachada nas paredes em volta. */ bare?: boolean;
  /** Nome mostrado no radar e falado pelos bots; `false` para não nomear. */ label?: string | false;
}
interface Zone extends ZoneOpts { name: string; r: Rect; y: number }
interface House { style: string; h: number }

const hash = (a: number, b: number, c = 0): number => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };

/**
 * Cidade escavada: ruas, largos, rampas e túneis são abertos num quarteirão cheio, cada um com o seu piso.
 * O que sobra vira prédio, dividido em casas de cores e alturas diferentes, e cada parede voltada para a rua ganha
 * rodapé, cornija, portas e janelas sozinha. Células de 1 m.
 */
export class Town extends MapBuilder {
  readonly zones: Zone[] = [];
  readonly places: Place[] = [];
  readonly floors: Floor[] = [];
  private own: Int16Array; private lot: Int32Array; private lots: House[] = [];
  private w: number; private d: number; private from = 0; private deco: Prop[] = [];
  readonly r: Rect; readonly styles: Record<string, Style>;

  constructor(r: Rect, styles: Record<string, Style>, fill: string[], block: [number, number] = [11, 9]) {
    super(); this.r = r; this.styles = styles; this.w = r[2] - r[0]; this.d = r[3] - r[1];
    this.own = new Int16Array(this.w * this.d).fill(-1); this.lot = new Int32Array(this.w * this.d);
    const [bw, bd] = block, ids = new Map<string, number>();
    for (let j = 0; j < this.d; j++) for (let i = 0; i < this.w; i++) {
      const a = Math.floor(j / bd), b = Math.floor((i + (a % 2) * Math.floor(bw / 2)) / bw), k = `${a},${b}`; let id = ids.get(k);
      if (id === undefined) { const style = fill[(b * 3 + a * 2 + Math.floor(hash(a, b) * 2)) % fill.length]; ids.set(k, (id = this.lots.length)); this.lots.push({ style, h: styles[style].h + Math.round(hash(a, b, 5) * 8) / 5 }); }
      this.lot[j * this.w + i] = id;
    }
  }
  private each([x0, z0, x1, z1]: Rect, fn: (k: number) => void): void { for (let z = Math.max(z0, this.r[1]); z < Math.min(z1, this.r[3]); z++) for (let x = Math.max(x0, this.r[0]); x < Math.min(x1, this.r[2]); x++) fn((z - this.r[1]) * this.w + x - this.r[0]); }

  /** Abre um trecho de rua. Trechos posteriores ficam por cima dos anteriores. */
  open(name: string, r: Rect, y: number, o: ZoneOpts = {}): void {
    const id = this.zones.length; this.zones.push({ name, r, y, ...o }); this.each(r, (k) => { this.own[k] = id; });
    if (o.label !== false) this.places.push({ name: o.label ?? name, x0: r[0], z0: r[1], x1: r[2], z1: r[3] });
  }
  /** Prédio com estilo e altura próprios. Só ocupa o que não for rua. */
  house(r: Rect, style: string, h = this.styles[style].h): void { const id = this.lots.length; this.lots.push({ style, h }); this.each(r, (k) => { this.lot[k] = id; }); }

  private zoneAt(x: number, z: number): Zone | null { const i = Math.floor(x) - this.r[0], j = Math.floor(z) - this.r[1]; return i < 0 || j < 0 || i >= this.w || j >= this.d ? null : (this.zones[this.own[j * this.w + i]] ?? null); }
  /** Altura do piso da rua num ponto. */
  at(x: number, z: number): number { const q = this.zoneAt(x, z); return q ? this.level(q, x, z) : 0; }
  private level(q: Zone, x: number, z: number): number {
    if (q.y1 === undefined) return q.y; const [x0, z0, x1, z1] = q.r, t = q.dir === 'x+' ? (x - x0) / (x1 - x0) : q.dir === 'x-' ? (x1 - x) / (x1 - x0) : q.dir === 'z+' ? (z - z0) / (z1 - z0) : (z1 - z) / (z1 - z0);
    return q.y + (q.y1 - q.y) * Math.min(1, Math.max(0, t));
  }
  /** Junta células vizinhas com a mesma chave em retângulos. */
  private merge(key: (k: number) => number, out: (key: number, r: Rect) => void): void {
    const used = new Uint8Array(this.w * this.d);
    for (let j = 0; j < this.d; j++) for (let i = 0; i < this.w; i++) {
      const k = j * this.w + i, v = key(k); if (v < 0 || used[k]) continue; let a = 1, b = 1;
      while (i + a < this.w && !used[k + a] && key(k + a) === v) a++;
      grow: while (j + b < this.d) { for (let q = 0; q < a; q++) { const n = k + b * this.w + q; if (used[n] || key(n) !== v) break grow; } b++; }
      for (let m = 0; m < b; m++) used.fill(1, k + m * this.w, k + m * this.w + a);
      out(v, [i + this.r[0], j + this.r[1], i + a + this.r[0], j + b + this.r[1]]);
    }
  }

  /** Levanta pisos, prédios e fachadas. Depois disto só entram objetos. */
  raise(): void {
    const Z = this.zones;
    // pisos: planos juntos por célula, rampas e escadas inteiras
    this.merge((k) => { const q = this.own[k]; return q >= 0 && Z[q].y1 === undefined ? q : -1; }, (id, [x0, z0, x1, z1]) => { const q = Z[id]; this.box(x0, -1.2, z0, x1, q.y, z1, { mat: q.mat ?? 'tiles', tint: q.tint }); this.floors.push({ x0, z0, x1, z1, y: q.y, roof: !!q.roof }); });
    Z.forEach((q, id) => {
      if (q.y1 === undefined || !q.dir) return; const [x0, z0, x1, z1] = q.r, o: BoxOpts = { mat: q.mat ?? 'tiles', tint: q.tint };
      this.each(q.r, (k) => { if (this.own[k] !== id) throw new Error(`${q.name}: outro trecho por cima da rampa`); });
      this.box(x0, -1.2, z0, x1, q.y, z1, o); if (q.stairs) this.stairs(x0, z0, x1, z1, q.y, q.y1, q.dir, o); else this.ramp(x0, z0, x1, z1, q.y, q.y1, q.dir, o);
      const n = 5; for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, y = q.y + (q.y1 - q.y) * (q.dir.endsWith('+') ? (a + b) / 2 : 1 - (a + b) / 2); this.floors.push(q.dir[0] === 'x' ? { x0: x0 + (x1 - x0) * a, x1: x0 + (x1 - x0) * b, z0, z1, y, roof: !!q.roof } : { x0, x1, z0: z0 + (z1 - z0) * a, z1: z0 + (z1 - z0) * b, y, roof: !!q.roof }); }
    });
    const cap = (s: Style, h: number, [x0, z0, x1, z1]: Rect) => {
      const e = s.hip ? 0.35 : 0.14; if (s.hip) this.box(x0 - e, h, z0 - e, x1 + e, h + 1.25, z1 + e, { mat: s.roof, tint: s.roofTint, taper: Math.min(2.4, Math.min(x1 - x0, z1 - z0) * 0.46), clip: false, shot: false });
      else this.box(x0 - e, h, z0 - e, x1 + e, h + 0.3, z1 + e, { mat: s.roof, tint: s.roofTint, clip: false, shot: false });
    };
    this.merge((k) => (this.own[k] < 0 ? this.lot[k] : -1), (id, r) => { const L = this.lots[id], s = this.styles[L.style]; this.box(r[0], -1.2, r[1], r[2], L.h, r[3], { mat: s.mat, tint: s.tint }); cap(s, L.h, r); });
    for (const q of Z) if (q.roof) { const s = this.styles[q.over ?? Object.keys(this.styles)[0]], y = Math.max(q.y, q.y1 ?? q.y) + q.roof, h = Math.max(s.h, y + 1.6), [x0, z0, x1, z1] = q.r; this.box(x0, y, z0, x1, h, z1, { mat: s.mat, tint: s.tint }); if (s.ceil) this.box(x0, y - 0.02, z0, x1, y + 0.16, z1, { mat: s.ceil, tint: s.trim, clip: false, shot: false }); cap(s, h, q.r); }
    this.facades(); this.from = this.solids.length;
  }

  private facades(): void {
    const { w, d } = this, thin = (a0: number, a1: number, line: number, out: number, x: boolean, y0: number, y1: number, t: number, o: BoxOpts) => { const p = Math.min(line, line + out * t), q = Math.max(line, line + out * t), k = { ...o, clip: false, shot: false }; if (x) this.box(a0, y0, p, a1, y1, q, k); else this.box(p, y0, a0, q, y1, a1, k); };
    for (const [dx, dz, rot] of [[0, 1, 0], [0, -1, Math.PI], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]] as const) {
      const alongX = !!dz, A = alongX ? w : d, B = alongX ? d : w, out = dx + dz;
      for (let b = 0; b < B; b++) for (let a = 0; a < A;) {
        const key = (a: number): number => { const i = alongX ? a : b, j = alongX ? b : a, i2 = i + dx, j2 = j + dz; if (a >= A || i2 < 0 || j2 < 0 || i2 >= w || j2 >= d) return -1; const o = this.own[j2 * w + i2]; return this.own[j * w + i] >= 0 || o < 0 ? -1 : o * 100000 + this.lot[j * w + i]; };
        const v = key(a); if (v < 0) { a++; continue; } let e = a + 1; while (key(e) === v) e++;
        const q = this.zones[Math.floor(v / 100000)], L = this.lots[v % 100000], s = this.styles[L.style], a0 = a + (alongX ? this.r[0] : this.r[1]), a1 = e + (alongX ? this.r[0] : this.r[1]), line = b + (alongX ? this.r[1] : this.r[0]) + (out > 0 ? 1 : 0), len = a1 - a0; a = e;
        const pos = (t: number, o = 0): [number, number] => (alongX ? [t, line + out * o] : [line + out * o, t]), fl = (t: number) => this.level(q, ...pos(t, 0.5));
        const f0 = fl(a0 + 0.01), f1 = fl(a1 - 0.01), trim: BoxOpts = { mat: s.trimMat ?? 'sandstone', tint: s.trim };
        if (!q.stairs) { if (Math.abs(f0 - f1) < 0.05) thin(a0, a1, line, out, alongX, f0, f0 + 0.55, 0.06, trim); else this.prism([[a0, f0], [a1, f1], [a1, f1 + 0.55], [a0, f0 + 0.55]], alongX ? 'x' : 'z', line, line + out * 0.06, { ...trim, clip: false, shot: false }); }
        if (q.roof) continue; const top = L.h; if (!s.hip) thin(a0, a1, line, out, alongX, top - 0.42, top, 0.1, trim);
        if (q.bare || s.win === undefined || len < 2.6) continue;
        const n = Math.max(1, Math.floor((len - 0.4) / 3.5)), step = len / n;
        for (let i = 0; i < n; i++) {
          const t = a0 + step * (i + 0.5), [x, z] = pos(t), y = fl(t), h = hash(Math.round(x * 2), Math.round(z * 2)), room = top - 0.55; if (y + 2.6 > room) continue;
          for (let u = y + 4.35; u + 0.9 < room; u += 2.9) this.deco.push({ type: 'window', x, y: u, z, rot, s: 1, color: s.win });
          if (h < 0.2) this.deco.push({ type: s.shutter ? 'shutter' : 'door', x, y, z, rot, s: 1, color: s.door ?? s.win }); else if (h < 0.55) this.deco.push({ type: s.shutter ? 'grille' : 'window', x, y: y + 1.75, z, rot, s: 1, color: s.win });
          if (h < 0.09 && s.awn && !s.shutter) this.deco.push({ type: 'awning', x, y: y + 2.85, z, rot: rot - Math.PI / 2, s: 1, color: s.awn });
          if (h > 0.9 && room > y + 3.4) this.deco.push({ type: 'ac', x, y: y + 2.9, z, rot, s: 1 });
        }
        if (len > 4 && hash(a0, line, 3) > 0.55) { const [x, z] = pos(a1 - 0.35); this.deco.push({ type: 'pipe', x, y: fl(a1 - 0.35), z, rot, s: top - fl(a1 - 0.35) - 0.4, color: s.trim }); }
      }
    }
  }

  // ------------------------------------------------------------- peças
  /** Parede atravessada na rua, com vãos retos ou em arco. `axis` é a direção do comprimento; vão = [início, fim, altura, raio?]. */
  wall(axis: 'x' | 'z', a0: number, a1: number, t: number, y0: number, y1: number, gaps: { a: number; b: number; h: number; sill?: number; arch?: boolean }[] = [], o: BoxOpts & { thick?: number; trim?: BoxOpts } = {}): void {
    const w = (o.thick ?? 0.8) / 2, k: BoxOpts = { mat: o.mat, tint: o.tint }, put = (p: number, q: number, u: number, v: number, x = 0, m = k) => { if (q - p > 0.01 && v - u > 0.01) { if (axis === 'x') this.box(p, u, t - w - x, q, v, t + w + x, x ? { ...m, clip: false, shot: false } : m); else this.box(t - w - x, u, p, t + w + x, v, q, x ? { ...m, clip: false, shot: false } : m); } };
    let at = a0; for (const g of [...gaps].sort((p, q) => p.a - q.a)) {
      put(at, g.a, y0 - 0.6, y1); at = g.b; if (g.sill) { put(g.a, g.b, y0 - 0.6, y0 + g.sill); if (o.trim) put(g.a - 0.1, g.b + 0.1, y0 + g.sill - 0.1, y0 + g.sill + 0.02, 0.08, o.trim); }
      const top = y0 + (g.sill ?? 0) + g.h; put(g.a, g.b, top, y1);
      if (g.arch) {
        // aduelas: cada fatia fecha o canto entre o arco e a verga
        const r = (g.b - g.a) / 2, c = (g.a + g.b) / 2, rise = Math.min(r, g.h * 0.36), N = 8, p = (i: number, e = 0): [number, number] => { const f = (Math.PI * i) / N; return [c - Math.cos(f) * (r + e), top - rise + Math.sin(f) * (rise + e)]; };
        for (let i = 0; i < N; i++) { const [xa, ya] = p(i), [xb, yb] = p(i + 1); if (top - Math.min(ya, yb) > 0.02) this.prism(Math.abs(top - ya) < 0.01 ? [[xa, ya], [xb, yb], [xb, top]] : Math.abs(top - yb) < 0.01 ? [[xa, ya], [xb, yb], [xa, top]] : [[xa, ya], [xb, yb], [xb, top], [xa, top]], axis, t - w, t + w, k); }
        if (o.trim) for (let i = 0; i < N; i++) for (const s of [-1, 1]) this.prism([p(i), p(i + 1), p(i + 1, 0.28), p(i, 0.28)], axis, t + s * w, t + s * (w + 0.06), { ...o.trim, clip: false, shot: false });
      } else if (o.trim && !g.sill) put(g.a - 0.2, g.b + 0.2, top, top + 0.24, 0.06, o.trim);
      if (o.trim && !g.sill) for (const x of [g.a, g.b]) put(x - (x === g.a ? 0.22 : 0), x + (x === g.a ? 0 : 0.22), y0, g.arch ? top - Math.min((g.b - g.a) / 2, g.h * 0.36) : top, 0.06, o.trim);
    }
    put(at, a1, y0 - 0.6, y1); if (o.trim) put(a0, a1, y1, y1 + 0.2, 0.12, o.trim);
  }
  /** Caixas no nível do chão do lugar. */
  box1(x: number, z: number, s = 1.45, rot = 0, tint = 0xffffff): void { this.crate(x, this.at(x, z), z, s, rot, tint); }
  /** Pilha: caixa grande, outra em cima e, se pedido, um degrau ao lado para subir. */
  stack(x: number, z: number, rot = 0, step?: [number, number], tint = 0xffffff): void {
    const y = this.at(x, z); this.crate(x, y, z, 1.7, rot, tint); this.crate(x + 0.08, y + 1.7, z - 0.06, 1.3, rot + 0.22, tint); if (step) this.crate(x + step[0], this.at(x + step[0], z + step[1]), z + step[1], 1.1, rot - 0.15, tint);
  }
  drum(x: number, z: number, tint: number): void { this.barrel(x, z, tint, this.at(x, z)); }
  /** Bloco apoiado no piso. */
  low(x: number, z: number, w: number, h: number, d: number, o: BoxOpts = {}): void { this.block(x, this.at(x, z), z, w, h, d, o); }
  /** Faixa de outro piso pintada no chão, só visual. */
  patch([x0, z0, x1, z1]: Rect, mat: MatId, tint = 0xffffff, up = 0.008): void { const y = this.at((x0 + x1) / 2, (z0 + z1) / 2); this.box(x0, y - 0.05, z0, x1, y + up, z1, { mat, tint, clip: false, shot: false }); }
  put(type: Prop['type'], x: number, z: number, rot = 0, s = 1, extra: Partial<Prop> = {}): void { this.prop(type, x, this.at(x, z), z, rot, s, extra); }
  /** Árvore com tronco que segura bala. */
  tree(x: number, z: number, kind: 'tree' | 'palm' | 'cypress' = 'tree'): void { const y = this.at(x, z); if (kind !== 'palm') this.cyl(x, y, z, 0.22, kind === 'tree' ? 3 : 1.2, { mat: 'wood', sides: 8 }); else this.cyl(x, y, z, 0.2, 5, { visible: false, sides: 6 }); this.prop(kind, x, y, z); }
  /** Carro velho encostado: cobertura baixa na frente e alta na cabine. */
  car(x: number, z: number, along: 'x' | 'z', tint: number, van = false): void {
    const y = this.at(x, z), X = along === 'x', L = van ? 4.8 : 4.1, W = 1.75, put = (a: number, w: number, y0: number, h: number, d: number, o: BoxOpts) => this.block(x + (X ? a : 0), y + y0, z + (X ? 0 : a), X ? w : d, h, X ? d : w, o), body: BoxOpts = { mat: 'metal', tint }, ghost = { clip: false, shot: false }, glass: BoxOpts = { mat: 'metal', tint: 0x2b3a42, ...ghost };
    put(0, L, 0.32, van ? 0.95 : 0.62, W, body);
    if (van) { put(-0.55, L - 1.1, 1.27, 0.85, W - 0.1, body); put(L / 2 - 0.85, 0.75, 1.27, 0.7, W - 0.2, glass); put(-0.55, L - 1.3, 2.12, 0.06, W - 0.2, { ...body, ...ghost }); }
    else { put(-0.3, 2.1, 0.94, 0.5, W - 0.25, { ...glass, clip: true, shot: true }); put(-0.3, 1.9, 1.44, 0.07, W - 0.3, { ...body, ...ghost }); }
    for (const a of [-L / 2 + 0.75, L / 2 - 0.75]) for (const s of [-1, 1]) { const cx = X ? a : s * (W / 2 - 0.12), cz = X ? s * (W / 2 - 0.12) : a; this.block(x + cx, y, z + cz, X ? 0.66 : 0.26, 0.62, X ? 0.26 : 0.66, { mat: 'rubber', tint: 0x33363a }); }
    put(L / 2 + 0.02, 0.08, 0.42, 0.18, W, { mat: 'metal', tint: 0xc9ced2, ...ghost }); put(-L / 2 - 0.02, 0.08, 0.42, 0.18, W, { mat: 'metal', tint: 0xc9ced2, ...ghost });
  }
  /** Barraca de feira: balcão que cobre agachado e toldo de lona. */
  stall(x: number, z: number, along: 'x' | 'z', color: number, L = 2.8): void {
    const y = this.at(x, z), X = along === 'x', put = (a: number, b: number, w: number, y0: number, h: number, d: number, o: BoxOpts) => this.block(x + (X ? a : b), y + y0, z + (X ? b : a), X ? w : d, h, X ? d : w, o), g = { clip: false, shot: false };
    put(0, 0, L, 0, 1, 1, { mat: 'wood' }); put(0, 0, L + 0.15, 1, 0.07, 1.15, { mat: 'wood', tint: 0xd8b48a, ...g }); for (const a of [-L / 2, L / 2]) for (const b of [-0.7, 0.7]) put(a, b, 0.09, 0, 2.5, 0.09, { mat: 'wood', tint: 0xc89c6c, ...g });
    for (let i = 0; i < 6; i++) put(-L / 2 + (i + 0.5) * (L / 6), 0, L / 6 + (i ? 0 : 0.01), 2.45, 0.07, 2, { mat: 'plaster', tint: i % 2 ? 0xf4ead6 : color, ...g });
    for (let i = 0; i < 4; i++) put(-L / 2 + 0.45 + i * (L - 0.9) / 3, 0.05, 0.5, 1.06, 0.18, 0.6, { mat: 'crate', uv: 'fit', tint: [0xe8a24a, 0xd9624a, 0x9dbb5a, 0xe6c95a][i], ...g });
  }
  /** Tonel de vinho deitado. */
  cask(x: number, z: number, rot = 0, y = this.at(x, z), s = 1.15): void { this.block(x, y, z, s * 0.94, s * 0.96, s * 1.24, { mat: 'wood', rot, visible: false }); this.prop('cask', x, y, z, rot, s); }
  /** Muro de sacos de areia, da altura do peito. */
  sandbags(x: number, z: number, along: 'x' | 'z', L = 2.6, rows = 4): void { const y = this.at(x, z), X = along === 'x', n = Math.round(L / 0.62); this.block(x, y, z, X ? L : 0.6, rows * 0.27, X ? 0.6 : L, { mat: 'sand', visible: false }); for (let r = 0; r < rows; r++) for (let i = 0; i < n - (r % 2); i++) { const a = -L / 2 + (i + 0.5 + (r % 2) / 2) * (L / n); this.block(x + (X ? a : 0), y + r * 0.27, z + (X ? 0 : a), X ? L / n - 0.02 : 0.62, 0.26, X ? 0.62 : L / n - 0.02, { mat: 'plaster', tint: [0xc9bd9f, 0xbcae8c, 0xd3c8ad][(r + i) % 3], taper: 0.03, clip: false, shot: false }); } }
  /** Coluna com base e capitel. */
  column(x: number, z: number, h: number, o: BoxOpts = { mat: 'sandstone' }, w = 0.9): void { const y = this.at(x, z); this.block(x, y, z, w, h, w, o); this.block(x, y, z, w + 0.24, 0.35, w + 0.24, { ...o, clip: false, shot: false }); this.block(x, y + h - 0.3, z, w + 0.24, 0.3, w + 0.24, { ...o, clip: false, shot: false }); }

  // ------------------------------------------------------------- jogadas
  /** Lê pontos [x, z] ou [x, z, altura] e devolve com a altura do piso. */
  spots(l: number[][]): Vec3[] { return l.map(([x, z, y]) => v3(x, y ?? this.at(x, z), z)); }
  court(c: { [K in keyof Court]: Court[K] extends Vec3[] ? number[][] : number[] }): Court { const o: Record<string, Vec3 | Vec3[]> = {}; for (const [k, v] of Object.entries(c)) { const l = this.spots((Array.isArray(v[0]) ? v : [v]) as number[][]); o[k] = Array.isArray(v[0]) ? l : l[0]; } return o as unknown as Court; }

  // ------------------------------------------------------------- fecho
  /** Fileira de nascimentos: 5 na frente e 3 atrás. */
  spawns(x: number, z: number, yaw: number): Spawn[] { const s = Math.sin(yaw), c = Math.cos(yaw); return [[0, 0], [-2, 0], [2, 0], [-4, 0], [4, 0], [-3, 1.8], [-1, 1.8], [1, 1.8], [3, 1.8]].map(([a, b]) => { const px = x + a * c + b * s, pz = z - a * s + b * c; return { x: px, y: this.at(px, pz), z: pz, yaw }; }); }
  /** Pontos de mata-mata espalhados pelo mapa, em lugares livres e olhando para o lado mais aberto. */
  private scatter(): Spawn[] {
    const W = new World(this.solids), out: Spawn[] = [], hh = STAND_H / 2;
    for (let z = this.r[1] + 1.5; z < this.r[3]; z += 1.5) for (let x = this.r[0] + 1.5; x < this.r[2]; x += 1.5) {
      const q = this.zoneAt(x, z); if (!q || q.y1 !== undefined || out.some((s) => Math.hypot(s.x - x, s.z - z) < 10)) continue; const c = v3(x, q.y + 0.03 + hh, z); if (W.sweep(c, c, HULL * 2.4, hh, HULL * 2.4).startSolid) continue;
      let yaw = 0, best = -1; for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8, f = W.occluded(v3(x, q.y + 1.5, z), v3(-Math.sin(a), 0, -Math.cos(a)), 40); if (f > best) { best = f; yaw = a; } } out.push({ x, y: q.y, z, yaw });
    }
    return out;
  }
  finish(): Pick<import('./builder.ts').GameMap, 'solids' | 'ladders' | 'props' | 'places' | 'plan' | 'dmSpawns' | 'painted'> {
    // enfeite de fachada que ficaria atravessado por uma peça sai
    const W = new World(this.solids), signs = this.props.filter((p) => p.type === 'sign'); this.props.push(...this.deco.filter((p) => { const low = p.type === 'door' || p.type === 'shutter', y = p.type === 'pipe' ? p.y + 1.5 : p.y + (low ? 1.3 : 0), o = 0.32, c = v3(p.x + Math.sin(p.rot) * o, y, p.z + Math.cos(p.rot) * o), a = p.type === 'pipe' || p.type === 'awning' ? 0.15 : 0.75, side = Math.abs(Math.cos(p.rot)) > 0.5; if (signs.some((q) => Math.abs(q.x - p.x) + Math.abs(q.z - p.z) < 1.5 + q.s * (q.color ? 0.9 : 0.5) && Math.abs(q.y - y) < 1.2 + q.s * 0.4 && Math.cos(q.rot - p.rot) > 0.9)) return false; return p.type === 'awning' || !W.sweep(c, c, side ? a : 0.12, low ? 1.1 : 0.7, side ? 0.12 : a, false).startSolid; }));
    return { solids: this.solids, ladders: this.ladders, props: this.props, places: this.places, plan: { floors: this.floors, from: this.from }, dmSpawns: this.scatter(), painted: true };
  }
}
