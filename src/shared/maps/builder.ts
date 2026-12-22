import type { Door } from '../doors.ts';
import { type Vec3, cross, dot, normalize, sub, v3 } from '../math.ts';
import type { MatId } from '../materials.ts';
import type { Ladder, Solid } from '../world.ts';

export type PropType =
  | 'palm' | 'bush' | 'lamp' | 'walllamp' | 'banner' | 'pot' | 'cable' | 'ac' | 'awning' | 'crane' | 'bollard'
  | 'tree' | 'fountain' | 'sign' | 'window' | 'door' | 'vines' | 'pipe' | 'tire' | 'flowerbox' | 'antenna' | 'dome' | 'tarp'
  | 'cypress' | 'cloth' | 'wire' | 'shutter' | 'cask' | 'hill' | 'cooling' | 'chimney' | 'minaret' | 'grille' | 'well';

/** Enfeite só visual (a colisão, quando existe, vem de um Solid separado). */
export interface Prop { type: PropType; x: number; y: number; z: number; rot: number; s: number; color?: number; to?: Vec3; text?: string }

export interface Theme {
  sunDir: Vec3;
  sun: number; sunI: number;
  sky: number; ground: number; ambI: number;
  zenith: number; horizon: number; haze: number;
  fog: number; fogNear: number; fogFar: number;
  clouds: number;
  /** Altura do mar em volta do mapa. Sem ela, o horizonte é só céu. */
  sea?: number;
  exposure: number;
}

export interface Spawn { x: number; y: number; z: number; yaw: number }
export interface Site { tolerance?: number; name: 'A' | 'B'; x0: number; z0: number; x1: number; z1: number; y: number }

/** Piso de um trecho, para o radar mostrar onde se anda e a altura de cada lugar. */
export interface Floor { x0: number; z0: number; x1: number; z1: number; y: number; roof?: boolean; /** Objeto em cima do piso: 1 baixo, 2 alto. */ block?: number }

export interface Place { name: string; x0: number; z0: number; x1: number; z1: number }

/** Lugares de uma execução: por onde se entra, onde se espera, o que se queima e o que se segura. */
export interface Court {
  /** Passagem dos que vão pela entrada principal e dos que dividem pelo meio. */ through: Vec3; via: Vec3;
  /** Entrada principal, a segunda entrada e, quando há, uma terceira que a defesa também confere. */ entry: Vec3; short: Vec3; third?: Vec3;
  /** Espera antes de entrar: 5 da entrada principal, o último com a bomba, e 3 da divisão. */ line: Vec3[]; balcony: Vec3[];
  plant: Vec3;
  /** Fumaça na volta da defesa, segunda fumaça, fogo no canto de quem segura e luz. */ smoke: Vec3; cut: Vec3; fire: Vec3; splitFire?: Vec3; flash: Vec3;
  splitSmoke?: Vec3; splitCut?: Vec3;
  flank?: { via:Vec3; stage:Vec3; fire:Vec3 };
  /** Cantos a limpar, 6 postos da defesa (0 e 4 vigiam a entrada, 1 e 3 a segunda), pós-plante e retomada. */ clear: Vec3[]; hold: Vec3[]; after: Vec3[]; recover: Vec3[];
}
/** Jogadas de um mapa: ponto A, ponto B e os postos do meio. */
export interface GuardPost {
  long:Vec3[]; cross:Vec3[]; lane:Vec3[]; link:Vec3[];
  choke:Vec3; connection:Vec3; swing:Vec3; trail:Vec3; ready:Vec3; follow:Vec3; spare:Vec3; flash:Vec3;
}
export interface Play {
  courts: Court[]; mid: Vec3[]; midLook: Vec3[];
  defense?: GuardPost[];
  palace?: { via:Vec3; exit:Vec3 };
  midUtility?: { cart:Vec3; flash:Vec3; smoke:Vec3; peek:Vec3[] };
}

export interface GameMap {
  id: string;
  name: string;
  place: string;
  blurb: string;
  /** Duelo, mapa grande (mata-mata e bomba), só bomba ou sala de treino. */
  kind: 'duelo' | 'grande' | 'tdm' | 'bomba' | 'treino';
  theme: Theme;
  solids: Solid[];
  /** A física usa a malha desenhada (maps/shell.ts), que precisa ser baixada antes. */
  shell?: boolean;
  ladders: Ladder[];
  props: Prop[];
  /** Duelo: um lado por equipe, com distâncias iguais. */
  spawns: [Spawn[], Spawn[]];
  /** Bomba: [ataque, defesa]. */
  bombSpawns: [Spawn[], Spawn[]];
  dmSpawns: Spawn[];
  /** Onde os bonecos posam no menu; sem ele, no primeiro nascimento. */
  stage?: Spawn;
  /** Portas que abrem e fecham com a tecla de usar. */
  doors?: Door[];
  sites: Site[];
  /** Nome dos lugares, do mais específico para o mais amplo: o bot avisa por eles e o radar mostra onde você está. */
  places?: Place[];
  /** Mapas com desnível: pisos e o índice do primeiro bloco que é objeto, e não prédio. */
  plan?: { floors: Floor[]; from: number };
  /** Jogadas dos bots neste mapa. Sem elas, eles leem o mapa pela malha. */
  play?: Play;
  /** Saltos de descida, da varanda até o piso inferior. */
  drops?: [Vec3,Vec3][];
  /** Passagem baixa e estreita entre duas superfícies navegáveis. */
  crawl?: [Vec3,Vec3];
  /** Pinta no chão a letra e o contorno dos bombsites. */
  painted?: boolean;
  /** Limites jogáveis (x0, z0, x1, z1), usados pelo radar e pela malha dos bots. */
  bounds: [number, number, number, number];
}

/** Mapas em que os bots jogam com utilitárias completas e jogadas sorteadas. */
export const tuned = (m: GameMap): boolean => !!m.plan || m.id === 'cais' || m.id === 'azulejo';

export interface BoxOpts { mat?: MatId; tint?: number; uv?: 'world' | 'fit'; rot?: number; clip?: boolean; shot?: boolean; visible?: boolean; taper?: number }

const BOX_FACES = [[0, 1, 2, 3], [7, 6, 5, 4], [4, 5, 1, 0], [5, 6, 2, 1], [6, 7, 3, 2], [7, 4, 0, 3]];

export class MapBuilder {
  solids: Solid[] = [];
  ladders: Ladder[] = [];
  props: Prop[] = [];

  private add(verts: Vec3[], faces: number[][], o: BoxOpts): Solid {
    const s: Solid = {
      verts, faces, mat: o.mat ?? 'concrete', tint: o.tint ?? 0xffffff, uv: o.uv ?? 'world',
      clip: o.clip ?? true, shot: o.shot ?? true, visible: o.visible ?? true,
    };
    this.solids.push(s);
    return s;
  }

  /** Caixa por cantos. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, o: BoxOpts = {}): Solid {
    const t = o.taper ?? 0;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    // topo 0..3 (anti-horário visto de cima), base 4..7
    let vs = [
      v3(x0 + t, y1, z1 - t), v3(x1 - t, y1, z1 - t), v3(x1 - t, y1, z0 + t), v3(x0 + t, y1, z0 + t),
      v3(x0, y0, z1), v3(x1, y0, z1), v3(x1, y0, z0), v3(x0, y0, z0),
    ];
    if (o.rot) {
      const c = Math.cos(o.rot), s = Math.sin(o.rot);
      vs = vs.map((p) => v3(cx + (p.x - cx) * c + (p.z - cz) * s, p.y, cz - (p.x - cx) * s + (p.z - cz) * c));
    }
    return this.add(vs, BOX_FACES, o);
  }

  /** Prisma: contorno convexo em (ao longo, altura), esticado de t0 a t1 na outra direção. */
  prism(pts: [number, number][], along: 'x' | 'z', t0: number, t1: number, o: BoxOpts = {}): Solid {
    const n = pts.length, at = ([a, y]: [number, number], t: number) => (along === 'x' ? v3(a, y, t) : v3(t, y, a)), vs = [...pts.map((p) => at(p, t0)), ...pts.map((p) => at(p, t1))];
    const faces = [pts.map((_, i) => i), pts.map((_, i) => n + i), ...pts.map((_, i) => [i, (i + 1) % n, n + ((i + 1) % n), n + i])], c = v3(); for (const v of vs) { c.x += v.x / vs.length; c.y += v.y / vs.length; c.z += v.z / vs.length; }
    for (const f of faces) { const m = normalize(cross(sub(vs[f[1]], vs[f[0]]), sub(vs[f[2]], vs[f[0]]))); if (dot(m, sub(vs[f[0]], c)) < 0) f.reverse(); }
    return this.add(vs, faces, o);
  }

  /** Caixa por centro na base e dimensões. */
  block(x: number, y: number, z: number, w: number, h: number, d: number, o: BoxOpts = {}): Solid {
    return this.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, o);
  }

  crate(x: number, y: number, z: number, s = 1.25, rot = 0, tint = 0xffffff): void {
    this.block(x, y, z, s, s, s, { mat: 'crate', uv: 'fit', rot, tint });
  }

  /** Rampa que sobe na direção dada, de y0 até y1. */
  ramp(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, dir: 'x+' | 'x-' | 'z+' | 'z-', o: BoxOpts = {}): Solid {
    const h = (x: number, z: number) => {
      const t = dir === 'x+' ? (x - x0) / (x1 - x0) : dir === 'x-' ? (x1 - x) / (x1 - x0) : dir === 'z+' ? (z - z0) / (z1 - z0) : (z1 - z) / (z1 - z0);
      return y0 + (y1 - y0) * t + (t === 0 ? 0.002 : 0);
    };
    const vs = [
      v3(x0, h(x0, z1), z1), v3(x1, h(x1, z1), z1), v3(x1, h(x1, z0), z0), v3(x0, h(x0, z0), z0),
      v3(x0, y0 - 0.2, z1), v3(x1, y0 - 0.2, z1), v3(x1, y0 - 0.2, z0), v3(x0, y0 - 0.2, z0),
    ];
    return this.add(vs, BOX_FACES, o);
  }

  stairs(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, dir: 'x+' | 'x-' | 'z+' | 'z-', o: BoxOpts = {}): void {
    const n = Math.max(2, Math.round((y1 - y0) / 0.2));
    for (let i = 0; i < n; i++) {
      const a = i / n, top = y0 + ((y1 - y0) * (i + 1)) / n;
      if (dir === 'x+') this.box(x0 + (x1 - x0) * a, y0, z0, x1, top, z1, { ...o, shot: true });
      else if (dir === 'x-') this.box(x0, y0, z0, x1 - (x1 - x0) * a, top, z1, o);
      else if (dir === 'z+') this.box(x0, y0, z0 + (z1 - z0) * a, x1, top, z1, o);
      else this.box(x0, y0, z0, x1, top, z1 - (z1 - z0) * a, o);
    }
  }

  /** Prisma vertical (barris, colunas, vasos). r1 = raio do topo. */
  cyl(x: number, y: number, z: number, r: number, h: number, o: BoxOpts & { sides?: number; r1?: number } = {}): Solid {
    const n = o.sides ?? 12, r1 = o.r1 ?? r, vs: Vec3[] = [], top: number[] = [], bot: number[] = [], faces: number[][] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (o.rot ?? 0);
      vs.push(v3(x + Math.sin(a) * r1, y + h, z + Math.cos(a) * r1), v3(x + Math.sin(a) * r, y, z + Math.cos(a) * r));
      top.push(i * 2); bot.unshift(i * 2 + 1);
      const j = (i + 1) % n;
      faces.push([i * 2, i * 2 + 1, j * 2 + 1, j * 2]);
    }
    return this.add(vs, [top, bot, ...faces], o);
  }

  barrel(x: number, z: number, tint: number, y = 0): void {
    this.cyl(x, y, z, 0.31, 0.92, { mat: 'panel', tint, uv: 'fit' });
    this.cyl(x, y + 0.29, z, 0.33, 0.05, { mat: 'metal', tint, clip: false, shot: false });
    this.cyl(x, y + 0.6, z, 0.33, 0.05, { mat: 'metal', tint, clip: false, shot: false });
    this.cyl(x, y + 0.9, z, 0.33, 0.04, { mat: 'metal', tint, clip: false, shot: false });
  }

  /** Contêiner de 6 m (ou 3 m) com moldura. along = eixo do comprimento. */
  container(x: number, y: number, z: number, along: 'x' | 'z', tint: number, L = 6.1): void {
    const W = 2.44, H = 2.6, w = along === 'x' ? L : W, d = along === 'x' ? W : L;
    this.block(x, y, z, w, H, d, { mat: 'container', tint });
    const f = 0.13, o: BoxOpts = { mat: 'metal', tint, clip: false, shot: false };
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.block(x + sx * (w / 2 - f / 2 + 0.03), y, z + sz * (d / 2 - f / 2 + 0.03), f, H + 0.02, f, o);
    for (const yy of [y, y + H - f + 0.03]) {
      for (const sz of [-1, 1]) this.block(x, yy, z + sz * (d / 2 - f / 2 + 0.03), w, f, f, o);
      for (const sx of [-1, 1]) this.block(x + sx * (w / 2 - f / 2 + 0.03), yy, z, f, f, d, o);
    }
    // travas das portas
    const e = along === 'x' ? 1 : 0;
    for (const k of [-0.7, -0.25, 0.25, 0.7]) {
      if (e) this.block(x + w / 2 + 0.03, y + 0.15, z + k, 0.05, H - 0.3, 0.05, { ...o, tint: 0xd5d8dc });
      else this.block(x + k, y + 0.15, z + d / 2 + 0.03, 0.05, H - 0.3, 0.05, { ...o, tint: 0xd5d8dc });
    }
  }

  /** Escada de mão presa a uma parede; (fx, fz) aponta para fora dela. */
  ladder(x: number, y: number, z: number, h: number, fx: number, fz: number): void {
    const w = 0.5, ax = Math.abs(fz), az = Math.abs(fx), o: BoxOpts = { mat: 'metal', tint: 0xd9a126, clip: false, shot: false };
    const px = x + fx * 0.07, pz = z + fz * 0.07;
    for (const k of [-1, 1]) this.block(px + (ax * k * w) / 2, y, pz + (az * k * w) / 2, 0.05, h + 0.1, 0.05, o);
    for (let i = 0.25; i < h; i += 0.3) this.block(px, y + i, pz, ax ? w : 0.035, 0.035, az ? w : 0.035, o);
    const d = 0.14, hw = w / 2 + 0.05;
    this.ladders.push({
      min: v3(Math.min(x, x + fx * d) - ax * hw, y, Math.min(z, z + fz * d) - az * hw),
      max: v3(Math.max(x, x + fx * d) + ax * hw, y + h, Math.max(z, z + fz * d) + az * hw), facing: v3(fx, 0, fz),
    });
  }

  prop(type: PropType, x: number, y: number, z: number, rot = 0, s = 1, extra: Partial<Prop> = {}): void {
    this.props.push({ type, x, y, z, rot, s, ...extra });
  }

  /**
   * Converte uma planta em ASCII (células de `cell` m, centrada na origem) em blocos.
   * Letras iguais e vizinhas viram um único bloco; '.' é chão livre.
   */
  plan(rows: string[], cell: number, legend: Record<string, { h: number; mat: MatId; tint?: number; cap?: MatId; capTint?: number; /** Telhado de quatro águas em vez de laje. */ hip?: boolean }>): void {
    const H = rows.length, W = rows[0].length, used = rows.map(() => new Array<boolean>(W).fill(false));
    const ox = (-W * cell) / 2, oz = (-H * cell) / 2;
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      const ch = rows[r][c], L = legend[ch];
      if (!L || used[r][c]) continue;
      let w = 1, h = 1;
      while (c + w < W && rows[r][c + w] === ch && !used[r][c + w]) w++;
      grow: while (r + h < H) {
        for (let k = 0; k < w; k++) if (rows[r + h][c + k] !== ch || used[r + h][c + k]) break grow;
        h++;
      }
      for (let i = 0; i < h; i++) for (let k = 0; k < w; k++) used[r + i][c + k] = true;
      const x0 = ox + c * cell, z0 = oz + r * cell, x1 = x0 + w * cell, z1 = z0 + h * cell;
      this.box(x0, -0.5, z0, x1, L.h, z1, { mat: L.mat, tint: L.tint });
      if (L.cap && L.hip) this.box(x0 - 0.3, L.h, z0 - 0.3, x1 + 0.3, L.h + 1.3, z1 + 0.3, { mat: L.cap, tint: L.capTint, taper: Math.min(2.2, Math.min(x1 - x0, z1 - z0) * 0.45), clip: false, shot: false });
      else if (L.cap) {
        const e = 0.12;
        this.box(x0 - e, L.h, z0 - e, x1 + e, L.h + 0.28, z1 + e, { mat: L.cap, tint: L.capTint, clip: false, shot: false });
      }
    }
  }

  /** Espelha por rotação de 180° em torno da origem. */
  twice(fn: (m: (x: number, z: number) => [number, number], flip: boolean) => void): void {
    fn((x, z) => [x, z], false);
    fn((x, z) => [-x, -z], true);
  }
}
