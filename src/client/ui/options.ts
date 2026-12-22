import { PRESETS, settings as S, save, type Graphics, type Settings } from '../settings.ts';
import { crossOpen, drawCross, esc } from './hud.ts';
import { KNIVES } from '../../shared/knives.ts';
import { WEAPONS } from '../../shared/weapons.ts';

export type Tab = 'mira' | 'video' | 'arma' | 'faca' | 'geral';
type Key = keyof Settings;
type Opt = [string | number, string];
const TABS: [Tab, string][] = [['geral', 'Geral'], ['mira', 'Mira'], ['video', 'Vídeo'], ['arma', 'Arma na tela'], ['faca', 'Faca']];

const sel = (k: Key, l: string, o: Opt[], tip = ''): string => `<label for="s-${k}">${l}${tip ? `<small>${tip}</small>` : ''}</label><select id="s-${k}" data-k="${k}">${o.map(([v, t]) => `<option value="${v}" ${String(S[k]) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
const rng = (k: Key, l: string, a: number, b: number, st: number, u = '', tip = ''): string => `<label for="s-${k}">${l}${tip ? `<small>${tip}</small>` : ''}</label><input id="s-${k}" data-k="${k}" data-u="${u}" type="range" min="${a}" max="${b}" step="${st}" value="${S[k]}"><output for="s-${k}">${S[k]}${u}</output>`;
const chk = (k: Key, l: string, tip = ''): string => `<label for="s-${k}">${l}${tip ? `<small>${tip}</small>` : ''}</label><input id="s-${k}" data-k="${k}" type="checkbox" ${S[k] ? 'checked' : ''}><span></span>`;
const head = (t: string): string => `<h3>${t}</h3>`;
const valorant = (): string => `No Valorant: ${(S.sens / 3.18).toFixed(3)}`;

const BODY: Record<Tab, () => string> = {
  geral: () => `<label for="s-name">Nome</label><input id="s-name" data-k="name" type="text" maxlength="16" value="${esc(S.name)}">${rng('sens', 'Sensibilidade', 0.1, 6, 0.01, '', 'Mesma escala do CS:GO')}<span></span><span class="note" id="val">${valorant()}</span><span></span>${rng('zoomSens', 'Sensibilidade com luneta', 0.2, 2, 0.01)}${rng('volume', 'Volume', 0, 1, 0.05)}`,
  mira: () => `${sel('crossDyn', 'Estilo', [['false', 'Estática'], ['true', 'Dinâmica, abre com a imprecisão']])}<label for="s-crossColor">Cor</label><input id="s-crossColor" data-k="crossColor" type="color" value="${S.crossColor}"><span></span>${rng('crossSize', 'Tamanho', 0, 30, 1, ' px')}${rng('crossGap', 'Abertura', -5, 15, 1, ' px')}${rng('crossThick', 'Espessura', 1, 8, 1, ' px')}${rng('crossOutline', 'Contorno', 0, 3, 1, ' px')}${rng('crossAlpha', 'Opacidade', 10, 100, 5, '%')}${chk('crossDot', 'Ponto central')}${chk('crossT', 'Sem a linha de cima')}`,
  arma: () => `${rng('vmFov', 'Campo de visão da arma', 54, 68, 1, '°', 'viewmodel_fov')}${rng('vmX', 'Para o lado', -2.5, 2.5, 0.5, '', 'viewmodel_offset_x')}${rng('vmY', 'Para a frente', -2, 2, 0.5, '', 'viewmodel_offset_y')}${rng('vmZ', 'Altura', -2, 2, 0.5, '', 'viewmodel_offset_z')}${rng('vmBob', 'Balanço ao correr', 0, 100, 5, '%')}${chk('leftHand', 'Arma na mão esquerda')}`,
  faca: () => `</div><div class="knives">${Object.entries(KNIVES).map(([k, n]) => `<button class="item ${S.knife === k ? 'own' : ''}" data-knife="${k}" aria-pressed="${S.knife === k}"><img src="${pics[`knife:${k}`] ?? pics.knife}" alt=""><span>${n}</span></button>`).join('')}</div><p class="note">Muda só a aparência. Na partida, aperte 3 para pegar e F para inspecionar.</p><div>`,
  video: () => `${sel('preset', 'Predefinição', [['baixo', 'Baixo'], ['medio', 'Médio'], ['alto', 'Alto'], ['ultra', 'Muito alto'], ...(S.preset === 'custom' ? [['custom', 'Personalizado'] as Opt] : [])])}
    ${head('Tela')}<label for="s-full">Tela cheia</label><input id="s-full" type="checkbox" data-full ${document.fullscreenElement ? 'checked' : ''}><span></span>${sel('aspect', 'Proporção', [[0, 'Nativa'], [1.6, '16:10 esticada'], [4 / 3, '4:3 esticada']])}${rng('scale', 'Escala de resolução', 50, 150, 5, '%')}${sel('fpsMax', 'Limite de FPS', [[0, 'Taxa do monitor'], [240, '240'], [144, '144'], [120, '120'], [60, '60'], [30, '30']])}${chk('showFps', 'Mostrar FPS')}
    ${head('Qualidade')}${sel('tex', 'Detalhe das texturas', [[128, 'Muito baixo'], [256, 'Baixo'], [512, 'Médio'], [1024, 'Alto']])}${sel('filter', 'Filtragem de texturas', [['bi', 'Bilinear'], ['tri', 'Trilinear'], ['af2', 'Anisotrópica 2x'], ['af4', 'Anisotrópica 4x'], ['af8', 'Anisotrópica 8x'], ['af16', 'Anisotrópica 16x']])}${sel('shadow', 'Qualidade das sombras', [[0, 'Desligadas'], [1024, 'Baixa'], [2048, 'Média'], [4096, 'Alta']])}${chk('playerShadow', 'Sombra dos jogadores')}${sel('shader', 'Detalhe do sombreador', [['baixo', 'Baixo'], ['alto', 'Alto, com relevo e brilho']])}${sel('fx', 'Detalhe dos efeitos', [['baixo', 'Baixo'], ['medio', 'Médio'], ['alto', 'Alto']])}
    ${sel('aa', 'Suavização de serrilhado', [['off', 'Nenhuma'], ['fxaa', 'FXAA'], ['smaa', 'SMAA'], ['msaa2', 'MSAA 2x'], ['msaa4', 'MSAA 4x'], ['msaa8', 'MSAA 8x']])}${chk('ao', 'Oclusão de ambiente')}${chk('bloom', 'Brilho difuso (bloom)')}
    ${head('Imagem')}${rng('bright', 'Brilho', 60, 160, 5, '%')}${rng('contrast', 'Contraste', 70, 140, 5, '%')}${rng('satur', 'Vibração das cores', 0, 180, 5, '%')}${rng('sharp', 'Nitidez', 0, 100, 5, '%')}`,
};

let pics: Record<string, string> = {};
export const setPics = (p: Record<string, string>): void => { pics = p; };
let tab: Tab = 'geral', demo: 'parado' | 'correndo' | 'atirando' = 'parado', since = 0;
export function setTab(t: string): void { if (TABS.some(([k]) => k === t)) tab = t as Tab; }
export function setDemo(d: string): void { demo = d as typeof demo; since = performance.now(); }

/** Conteúdo do painel. `shot` é uma imagem do mapa para o fundo da prévia da mira. */
export function optionsHtml(shot: () => string): string {
  const pre = tab === 'mira' ? `<div class="preview" id="preview" role="img" aria-label="Prévia da mira" style="background-image:url(${shot()})"><div class="cross"></div></div><div class="seg small" role="group" aria-label="Situação da prévia">${(['parado', 'correndo', 'atirando'] as const).map((d) => `<button data-demo="${d}" aria-pressed="${demo === d}">${d[0].toUpperCase() + d.slice(1)}</button>`).join('')}</div>` : '';
  return `<div class="panel opts" role="dialog" aria-label="Ajustes"><h2>Ajustes</h2><div class="seg" role="group" aria-label="Seções">${TABS.map(([k, l]) => `<button data-tab="${k}" aria-pressed="${tab === k}">${l}</button>`).join('')}</div>${pre}<div class="set">${BODY[tab]()}</div><button class="play" data-do="back">Pronto</button></div>`;
}
/** Redesenha a prévia da mira; chamado a cada quadro com o painel aberto. */
export function drawPreview(): void {
  const el = document.querySelector<HTMLElement>('#preview .cross'); if (!el) return;
  const w = WEAPONS.ak47, t = (performance.now() - since) / 1000, n = Math.min(10, (t % 1.6) / 0.1), fire = t % 1.6 < 1 ? n * 3.2 : 32 * Math.exp(-(t % 1.6 - 1) * 6.3), mr = demo === 'correndo' ? w.move : demo === 'atirando' ? fire : 0;
  drawCross(el, S, S.crossDyn ? crossOpen((w.stand + w.spread + mr) / 1000, 73.74, innerHeight) : 0);
}

/** Grava um controle mexido e devolve a chave alterada. */
export function readInput(t: HTMLInputElement | HTMLSelectElement): Key | null {
  const k = t.dataset.k as Key | undefined; if (!k || !(k in S)) return null;
  const cur = S[k], v = t instanceof HTMLInputElement && t.type === 'checkbox' ? t.checked : typeof cur === 'number' ? +t.value : typeof cur === 'boolean' ? t.value === 'true' : t.value;
  (S as unknown as Record<string, unknown>)[k] = v;
  if (k === 'preset' && v !== 'custom') Object.assign(S, PRESETS[v as keyof typeof PRESETS]); else if (k in PRESETS.alto) S.preset = (Object.keys(PRESETS) as (keyof typeof PRESETS)[]).find((p) => (Object.keys(PRESETS[p]) as (keyof Graphics)[]).every((q) => PRESETS[p][q] === S[q])) ?? 'custom';
  const o = t.nextElementSibling; if (o?.tagName === 'OUTPUT') o.textContent = t.value + (t.dataset.u ?? '');
  if (k === 'sens') document.querySelector('#val')!.textContent = valorant();
  save(); return k;
}
