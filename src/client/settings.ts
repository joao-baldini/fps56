export type AA = 'off' | 'fxaa' | 'smaa' | 'msaa2' | 'msaa4' | 'msaa8';
export type Filter = 'bi' | 'tri' | 'af2' | 'af4' | 'af8' | 'af16';
export type Preset = 'baixo' | 'medio' | 'alto' | 'ultra' | 'custom';

/** Opções que cada predefinição controla. */
export interface Graphics {
  /** Escala de resolução em %. */
  scale: number;
  tex: 128 | 256 | 512 | 1024; filter: Filter;
  /** Lado do mapa de sombras; 0 desliga. */
  shadow: 0 | 1024 | 2048 | 4096; playerShadow: boolean;
  aa: AA; shader: 'baixo' | 'alto'; fx: 'baixo' | 'medio' | 'alto'; ao: boolean; bloom: boolean;
}
export const PRESETS: Record<Exclude<Preset, 'custom'>, Graphics> = {
  baixo: { scale: 75, tex: 256, filter: 'bi', shadow: 0, playerShadow: false, aa: 'off', shader: 'baixo', fx: 'baixo', ao: false, bloom: false },
  medio: { scale: 100, tex: 512, filter: 'af4', shadow: 1024, playerShadow: false, aa: 'fxaa', shader: 'baixo', fx: 'medio', ao: false, bloom: false },
  alto: { scale: 100, tex: 512, filter: 'af8', shadow: 2048, playerShadow: true, aa: 'msaa4', shader: 'alto', fx: 'alto', ao: false, bloom: false },
  ultra: { scale: 100, tex: 1024, filter: 'af16', shadow: 4096, playerShadow: true, aa: 'msaa8', shader: 'alto', fx: 'alto', ao: true, bloom: true },
};

export interface Settings extends Graphics {
  name: string; sens: number; zoomSens: number; volume: number;
  preset: Preset; aspect: number; fpsMax: number; showFps: boolean; bright: number; contrast: number; satur: number; sharp: number;
  vmFov: number; vmX: number; vmY: number; vmZ: number; knife: string; leftHand: boolean; vmBob: number;
  crossColor: string; crossSize: number; crossGap: number; crossThick: number; crossOutline: number; crossAlpha: number; crossDot: boolean; crossT: boolean; crossDyn: boolean;
  /** Teclas trocadas, por ação: principal e segunda. O que não está aqui segue o padrão de binds.ts. */
  binds: Record<string, [string, string]>;
  /** Minimapa: girar com a mira, boneco no centro, zoom, tamanho e ícones em %, opacidade do mapa, redondo e mapa completo no placar. */
  mmOn: boolean; mmRotate: boolean; mmCenter: boolean; mmZoom: number; mmSize: number; mmIcon: number; mmAlpha: number; mmRound: boolean; mmFull: boolean;
  /** Sala de treino: as regras dos alvos e o recorde do desafio. */
  tr_count: number; tr_arc: number; tr_dist: string; tr_move: string; tr_armor: boolean; tr_head: boolean; tr_ammo: boolean; trBest: number;
  map: string; mode: string; diff: string; economy: boolean;
  /** Duelo e Bomba: jogadores da sua equipe, da outra, e rodadas para vencer. A economia da Bomba é separada. */
  duA: number; duB: number; duR: number; boA: number; boB: number; boR: number; boEco: boolean;
}
export const DEFAULTS: Settings = {
  name: 'Você', sens: 1.6, zoomSens: 1, volume: 0.6,
  preset: 'alto', ...PRESETS.alto, aspect: 0, fpsMax: 0, showFps: true, bright: 100, contrast: 100, satur: 100, sharp: 0,
  vmFov: 60, vmX: 1, vmY: 1, vmZ: 0, knife: 'padrao', leftHand: false, vmBob: 100,
  crossColor: '#5dff7f', crossSize: 6, crossGap: 3, crossThick: 2, crossOutline: 1, crossAlpha: 100, crossDot: false, crossT: false, crossDyn: true,
  binds: {}, mmOn: true, mmRotate: true, mmCenter: true, mmZoom: 100, mmSize: 100, mmIcon: 100, mmAlpha: 100, mmRound: false, mmFull: true,
  tr_count: 10, tr_arc: 180, tr_dist: 'medio', tr_move: 'parado', tr_armor: true, tr_head: false, tr_ammo: false, trBest: 0,
  map: 'poeira', mode: 'duelo', diff: 'medio', economy: false, duA: 1, duB: 1, duR: 7, boA: 5, boB: 5, boR: 7, boEco: true,
};
const KEY = 'rixa:v3', OLD = ['rixa:v2', 'rixa:v1'];

/** Só aproveita chaves conhecidas e do tipo certo: o que está salvo pode ser de outra versão. `old`: salvo antes de o zero da altura descer dois pontos. */
export function merge(raw: unknown, old = false): Settings {
  const out = { ...DEFAULTS } as unknown as Record<string, unknown>;
  if (raw && typeof raw === 'object') for (const [k, v] of Object.entries(raw)) if (k in out && typeof v === typeof out[k] && (typeof v !== 'number' || Number.isFinite(v))) out[k] = v;
  const q = (raw as { quality?: string } | null)?.quality, p = q === 'baixa' ? 'baixo' : q === 'media' ? 'medio' : null;
  if (p) Object.assign(out, PRESETS[p], { preset: p });
  out.binds = Object.fromEntries(Object.entries(out.binds ?? {}).filter(([, v]) => Array.isArray(v) && v.length === 2 && v.every((k) => typeof k === 'string' && k.length < 24)));
  // quem usava o padrão antigo passa para o novo; quem tinha mexido continua vendo a arma no mesmo lugar, até o limite
  if (old) { const z = (raw as { vmZ?: number } | null)?.vmZ; out.vmZ = typeof z !== 'number' || z === -1 ? 0 : Math.min(2, Math.max(-2, z + 2)); }
  return out as unknown as Settings;
}
export const settings: Settings = { ...DEFAULTS };
try { const cur = localStorage.getItem(KEY), was = OLD.map((k) => localStorage.getItem(k)).find(Boolean); Object.assign(settings, merge(JSON.parse(cur ?? was ?? '{}'), !cur && !!was)); } catch { /* armazenamento indisponível: segue com o padrão */ }
export function save(): void { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* idem */ } }
