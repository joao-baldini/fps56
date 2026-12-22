import { PRESETS, settings as S, save, type Graphics, type Settings } from '../settings.ts';
import { crossOpen, drawCross, esc } from './hud.ts';
import { KNIVES } from '../../shared/knives.ts';
import { WEAPONS } from '../../shared/weapons.ts';
import { getMap } from '../../shared/maps/index.ts';
import { ACTIONS, hot, keyName, keysOf, setBind } from '../binds.ts';
import { paintRadar, radarPlan, type Plan } from './radar.ts';

export type Tab = 'teclas' | 'minimapa' | 'mira' | 'video' | 'arma' | 'faca' | 'geral';
type Key = keyof Settings;
type Opt = [string | number, string];
const TABS: [Tab, string][] = [['geral', 'Geral'], ['teclas', 'Teclas'], ['mira', 'Mira'], ['minimapa', 'Minimapa'], ['video', 'Vídeo'], ['arma', 'Arma'], ['faca', 'Faca']];

const sel = (k: Key, l: string, o: Opt[], tip = ''): string => `<label for="s-${k}">${l}${tip ? `<small>${tip}</small>` : ''}</label><select id="s-${k}" data-k="${k}">${o.map(([v, t]) => `<option value="${v}" ${String(S[k]) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
const rng = (k: Key, l: string, a: number, b: number, st: number, u = '', tip = ''): string => `<label for="s-${k}">${l}${tip ? `<small>${tip}</small>` : ''}</label><input id="s-${k}" data-k="${k}" data-u="${u}" type="range" min="${a}" max="${b}" step="${st}" value="${S[k]}"><output for="s-${k}">${S[k]}${u}</output>`;
const chk = (k: Key, l: string, tip = ''): string => `<label for="s-${k}">${l}${tip ? `<small>${tip}</small>` : ''}</label><input id="s-${k}" data-k="${k}" type="checkbox" ${S[k] ? 'checked' : ''}><span></span>`;
const head = (t: string): string => `<h3>${t}</h3>`;
const valorant = (): string => `No Valorant: ${(S.sens / 3.18).toFixed(3)}`;

const BODY: Record<Tab, () => string> = {
  geral: () => `<label for="s-name">Nome</label><input id="s-name" data-k="name" type="text" maxlength="16" value="${esc(S.name)}">${rng('sens', 'Sensibilidade', 0.1, 6, 0.01, '', 'Mesma escala do CS:GO')}<span></span><span class="note" id="val">${valorant()}</span><span></span>${rng('zoomSens', 'Sensibilidade com luneta', 0.2, 2, 0.01)}${rng('volume', 'Volume', 0, 1, 0.05)}`,
  teclas: () => `</div><p class="note" role="status">${waiting ? `Aperte a tecla, o botão do mouse ou gire a roda para “${ACTIONS.find((a) => a.id === waiting!.id)!.name}”. Delete deixa sem tecla, Esc cancela.` : note || 'Clique em um campo e aperte a tecla nova. Cada ação aceita duas.'}</p><div class="binds"><span></span><span class="th">Tecla</span><span class="th">Segunda tecla</span>${[...new Set(ACTIONS.map((a) => a.group))].map((q) => `${head(q)}${ACTIONS.filter((a) => a.group === q).map((a) => `<span>${a.name}</span>${[0, 1].map((i) => { const on = waiting?.id === a.id && waiting.slot === i, k = keyName(keysOf(a.id)[i]); return `<button data-bind="${a.id}:${i}" aria-pressed="${on}" aria-label="${a.name}, ${i ? 'segunda tecla' : 'tecla'}: ${k || 'vazia'}" class="${k || on ? '' : 'empty'}">${on ? 'Aperte…' : k || 'Vazia'}</button>`; }).join('')}`).join('')}`).join('')}</div><button class="ghost" data-do="rebind" style="text-align:center">Voltar às teclas padrão</button><div>`,
  minimapa: () => `${chk('mmOn', 'Mostrar o minimapa')}${chk('mmRotate', 'Girar com a mira', 'cl_radar_rotate')}${chk('mmCenter', 'Boneco sempre no centro', 'cl_radar_always_centered')}${rng('mmZoom', 'Zoom', 40, 250, 5, '%', 'cl_radar_scale')}${rng('mmSize', 'Tamanho na tela', 70, 180, 5, '%', 'cl_hud_radar_scale')}${rng('mmIcon', 'Tamanho dos ícones', 60, 200, 5, '%', 'cl_radar_icon_scale_min')}${rng('mmAlpha', 'Opacidade do mapa', 20, 100, 5, '%')}${sel('mmRound', 'Formato', [['false', 'Quadrado'], ['true', 'Redondo']])}${chk('mmFull', `Mapa completo ao segurar ${hot('score')}`)}`,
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
export function setTab(t: string): void { stopCatch(); if (TABS.some(([k]) => k === t)) tab = t as Tab; }
export function setDemo(d: string): void { demo = d as typeof demo; since = performance.now(); }

/** Campo de tecla esperando o próximo aperto. */
let waiting: { id: string; slot: number } | null = null, note = '';
export const catching = (): boolean => tab === 'teclas' && !!waiting;
export function catchKey(at: string): void { const [id, s] = at.split(':'); waiting = { id, slot: +s }; note = ''; }
export function stopCatch(msg = ''): void { waiting = null; note = msg; }
/** Recebe a tecla apertada e devolve o campo que mudou, para o foco voltar a ele. */
export function takeKey(code: string): string {
  const w = waiting!, name = ACTIONS.find((a) => a.id === w.id)!.name; waiting = null; note = '';
  if (code === 'Escape') { /* cancelou */ } else if (code === 'Delete') { setBind(w.id, w.slot, ''); note = `“${name}” ficou sem essa tecla.`; }
  else if (w.id === 'score' && code.startsWith('Wheel')) note = 'O placar fica aberto enquanto a tecla está apertada; a roda não serve.';
  else { const lost = setBind(w.id, w.slot, code); note = `${keyName(code)} agora é “${name}”.${lost ? ` Saiu de “${lost}”.` : ''}`; }
  return `${w.id}:${w.slot}`;
}
let plan: { id: string; p: Plan } | null = null;
/** Minimapa de exemplo: o boneco dá uma volta pelo mapa escolhido no menu. */
function drawRadarDemo(el: HTMLCanvasElement): void {
  const m = getMap(S.map), [x0, z0, x1, z1] = m.bounds, t = performance.now() / 2600; if (plan?.id !== S.map) plan = { id: S.map, p: radarPlan(m) }; el.classList.toggle('round', S.mmRound); el.style.opacity = S.mmOn ? '1' : '.3';
  const at = (a: number, k: number) => ({ x: (x0 + x1) / 2 + Math.cos(a) * (x1 - x0) * k, z: (z0 + z1) / 2 + Math.sin(a) * (z1 - z0) * k }), me = at(t * 0.5, 0.36), a = at(t * 0.5 - 0.35, 0.3), b = at(t * 0.5 + 0.4, 0.34);
  paintRadar(el, 240, m, plan.p, { ...me, yaw: -t * 0.5 + Math.PI }, [{ ...a, color: '#3f8fd0', r: 4.2, yaw: -t * 0.5 }, { ...b, color: '#d5392a', r: 4.5 }], S);
}

/** Conteúdo do painel. `shot` é uma imagem do mapa para o fundo da prévia da mira. */
export function optionsHtml(shot: () => string): string {
  const pre = tab === 'mira' ? `<div class="preview" id="preview" role="img" aria-label="Prévia da mira" style="background-image:url(${shot()})"><div class="cross"></div></div><div class="seg small" role="group" aria-label="Situação da prévia">${(['parado', 'correndo', 'atirando'] as const).map((d) => `<button data-demo="${d}" aria-pressed="${demo === d}">${d[0].toUpperCase() + d.slice(1)}</button>`).join('')}</div>` : tab === 'minimapa' ? '<canvas class="mmprev" id="mmprev" role="img" aria-label="Prévia do minimapa"></canvas>' : '';
  return `<div class="panel opts" role="dialog" aria-label="Ajustes"><h2>Ajustes</h2><div class="seg" role="group" aria-label="Seções">${TABS.map(([k, l]) => `<button data-tab="${k}" aria-pressed="${tab === k}">${l}</button>`).join('')}</div>${pre}<div class="set">${BODY[tab]()}</div><button class="play" data-do="back">Pronto</button></div>`;
}
/** Redesenha a prévia da mira; chamado a cada quadro com o painel aberto. */
export function drawPreview(): void {
  const mm = document.querySelector<HTMLCanvasElement>('#mmprev'); if (mm) drawRadarDemo(mm);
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
