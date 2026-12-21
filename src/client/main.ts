import * as THREE from 'three';
import '@fontsource-variable/archivo/wdth.css';
import './ui/style.css';
import { Game } from './game.ts';
import { settings, save, type Settings } from './settings.ts';
import { sound } from './audio.ts';
import { getMap, MAP_IDS } from '../shared/maps/index.ts';
import { MODE_LIST, type ModeId } from '../shared/modes.ts';
import { SKILLS, type Difficulty } from '../shared/bot.ts';
import { World } from '../shared/world.ts';
import { GEAR, WEAPON_LIST } from '../shared/weapons.ts';
import { drawPlan } from './ui/radar.ts';
import { esc } from './ui/hud.ts';
import { makeIcons } from './render/icons.ts';
import { buildWorld, lights } from './render/world.ts';
import { Character, TEAM_NAME } from './render/character.ts';

const $ = <T extends HTMLElement>(s: string): T => document.querySelector<T>(s)!;
const canvas = $<HTMLCanvasElement>('#view'), menu = $('#menu'), hudEl = $('#hud'), overlay = $('#overlay');
if (!MAP_IDS.includes(settings.map as never)) settings.map = 'poeira';
if (!MODE_LIST.some((m) => m.id === settings.mode)) settings.mode = 'duelo';
if (!Object.hasOwn(SKILLS, settings.diff)) settings.diff = 'medio';

let rd: THREE.WebGLRenderer;
try { rd = new THREE.WebGLRenderer({ canvas, antialias: settings.quality !== 'baixa', powerPreference: 'high-performance' }); } catch (e) {
  menu.innerHTML = '<h1>RIXA</h1><p>Este navegador está sem WebGL, e o jogo precisa dele para desenhar. Ative a aceleração de hardware nas configurações do navegador e recarregue a página.</p>'; throw e;
}
rd.toneMapping = THREE.ACESFilmicToneMapping; rd.toneMappingExposure = 0.78; rd.shadowMap.type = THREE.PCFShadowMap;
function fit(): void { rd.shadowMap.enabled = settings.quality !== 'baixa'; rd.setPixelRatio(settings.quality === 'alta' ? Math.min(devicePixelRatio, 1.5) : settings.quality === 'media' ? 1 : 0.7); rd.setSize(innerWidth, innerHeight, false); }
addEventListener('resize', fit); fit();
const icons = makeIcons();

// ------------------------------------------------------------------ vitrine
let show: { scene: THREE.Scene; map: string } | null = null; const showCam = new THREE.PerspectiveCamera(36, 1, 0.1, 200), hero = new Character(0), rival = new Character(1);
function showcase(): void {
  if (show?.map === settings.map) return; const map = getMap(settings.map), scene = new THREE.Scene(), sun = lights(scene, map, settings.quality !== 'baixa'); scene.add(buildWorld(map, new World(map.solids)), hero.root, rival.root); sun.shadow.autoUpdate = settings.quality !== 'baixa'; show = { scene, map: settings.map };
}
function drawShow(t: number, dt: number): void {
  const s = getMap(settings.map).spawns[0][0], f = new THREE.Vector3(-Math.sin(s.yaw), 0, -Math.cos(s.yaw)), r = new THREE.Vector3(-f.z, 0, f.x), c = new THREE.Vector3(s.x, 0, s.z).addScaledVector(f, 2.2), wide = innerWidth > 900; hero.root.position.copy(c).addScaledVector(r, -0.42); rival.root.position.copy(c).addScaledVector(r, 0.55).addScaledVector(f, 0.5);
  const v = { pitch: -0.12 + Math.sin(t) * 0.01, crouch: 0, speed: 0, moveX: 0, moveZ: 0, ground: true, reloading: false, kick: 0, alive: true, deadT: 0, deadDir: 1 }; hero.update({ ...v, yaw: s.yaw + Math.PI - 0.5, weapon: 'ak47' }, dt); rival.update({ ...v, yaw: s.yaw + Math.PI + 0.45, weapon: 'm4' }, dt);
  showCam.aspect = innerWidth / innerHeight; showCam.position.copy(c).addScaledVector(f, -3.7).addScaledVector(r, Math.sin(t * 0.25) * 0.12); showCam.position.y = 1.45; showCam.lookAt(c.x, 1.02, c.z); if (wide) showCam.setViewOffset(innerWidth, innerHeight, -310, 0, innerWidth, innerHeight); else showCam.clearViewOffset(); showCam.updateProjectionMatrix(); rd.autoClear = true; rd.render(show!.scene, showCam);
}

// --------------------------------------------------------------------- menu
const thumbs: Record<string, string> = {}; for (const id of MAP_IDS) thumbs[id] = drawPlan(getMap(id), 240, 180).canvas.toDataURL();
function drawMenu(): void {
  const on = (b: boolean) => `aria-pressed="${b}"`;
  menu.innerHTML = `<header><h1>RIXA</h1><button class="ghost" data-do="settings">Ajustes</button></header>
  <section><h3>Modo</h3><div class="modes">${MODE_LIST.map((m) => `<button data-mode="${m.id}" ${on(settings.mode === m.id)}><b>${m.name}</b><span>${m.blurb}</span></button>`).join('')}</div></section>
  <section><h3>Mapa</h3><div class="maps">${MAP_IDS.map((i) => `<button data-map="${i}" ${on(settings.map === i)}><img src="${thumbs[i]}" alt=""><b>${getMap(i).name}</b></button>`).join('')}</div><p class="note" style="margin-top:8px">${getMap(settings.map).place}. ${getMap(settings.map).blurb}</p></section>
  <section><h3>Adversário</h3><div class="seg">${Object.entries(SKILLS).map(([k, s]) => `<button data-diff="${k}" ${on(settings.diff === k)}>${s.name}</button>`).join('')}</div></section>
  <button class="play" data-do="play">Jogar contra o bot</button><p class="note">Precisa de teclado e mouse. ${MODE_LIST.find((m) => m.id === settings.mode)!.rules.join('. ')}.</p>`;
}
menu.addEventListener('click', (ev) => {
  const b = (ev.target as HTMLElement).closest('button'); if (!b) return; sound.unlock(); sound.click('ui'); const d = b.dataset;
  if (d.do === 'play') { start(); return; } if (d.do === 'settings') { panel('settings'); return; }
  const sel = d.mode ? `[data-mode=${d.mode}]` : d.map ? `[data-map=${d.map}]` : `[data-diff=${d.diff}]`; if (d.mode) settings.mode = d.mode; if (d.map) settings.map = d.map; if (d.diff) settings.diff = d.diff; save(); drawMenu(); $(sel).focus(); showcase();
});

// ----------------------------------------------------------------- partida
let game: Game | null = null, open: '' | 'pause' | 'settings' | 'buy' | 'over' | 'tab' = '';
const locked = () => document.pointerLockElement === canvas;
async function lock(): Promise<void> {
  try { await (canvas.requestPointerLock({ unadjustedMovement: true }) as unknown as Promise<void>); } catch { try { await (canvas.requestPointerLock() as unknown as Promise<void>); } catch { if (game && !open) panel('pause'); } }
}
function start(): void {
  game?.dispose(); fit(); game = new Game(rd, getMap(settings.map), settings.mode as ModeId, settings.diff as Difficulty, icons, hudEl, (e) => { if (e.k === 'over') setTimeout(() => { if (game?.snap.m.phase === 'over') { document.exitPointerLock(); panel('over'); } }, 1600); if (e.k === 'phase' && e.phase === 'post' && open === 'buy') close(); });
  menu.hidden = true; hudEl.hidden = false; close(); void lock(); (window as unknown as { rixa: Game }).rixa = game;
}
function quit(): void { game?.dispose(); game = null; hudEl.hidden = true; menu.hidden = false; close(); drawMenu(); if (locked()) document.exitPointerLock(); }
function close(): void { open = ''; overlay.hidden = true; overlay.innerHTML = ''; if (game) game.paused = false; }

const CONTROLS = [['Mover', 'W A S D'], ['Andar sem barulho', 'Shift'], ['Agachar', 'Ctrl ou C'], ['Pular', 'Espaço'], ['Atirar', 'Botão esquerdo'], ['Luneta ou mira', 'Botão direito'], ['Recarregar', 'R'], ['Plantar, desarmar, pegar', 'E'], ['Trocar arma', '1 a 4, Q ou roda'], ['Loja', 'B'], ['Largar arma', 'G'], ['Placar', 'Tab']];
function board(): string {
  const g = game!; return `<table><thead><tr><th>Jogador</th><th>Elim.</th><th>Mortes</th></tr></thead><tbody>${g.snap.players.map((p) => `<tr><td>${esc(p.name)}${p.bot ? ' (bot)' : ''}, ${TEAM_NAME[p.team]}</td><td>${p.kills}</td><td>${p.deaths}</td></tr>`).join('')}</tbody></table>`;
}
function panel(k: typeof open): void {
  open = k; overlay.hidden = false; if (game) { game.releaseAll(); game.paused = k === 'pause' || k === 'settings'; } const s = settings;
  if (k === 'pause') overlay.innerHTML = `<div class="panel" role="dialog" aria-label="Pausa"><h2>Pausa</h2><button class="play" data-do="resume">Continuar</button><div class="row"><button class="ghost" data-do="settings">Ajustes</button><button class="ghost" data-do="quit">Sair da partida</button></div><div class="keys">${CONTROLS.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('')}</div></div>`;
  else if (k === 'over') { const m = game!.snap.m, t = game!.me.team, won = game!.match.winner === t, d = game!.match.winner < 0; overlay.innerHTML = `<div class="panel" role="dialog" aria-label="Fim de partida"><h2>${d ? 'Empate' : won ? 'Vitória' : 'Derrota'}, ${m.score[t]} a ${m.score[1 - t]}</h2>${board()}<p class="note">Dano causado: ${game!.me.damage}. Eliminações na cabeça: ${game!.me.hsKills}.</p><button class="play" data-do="again">Jogar de novo</button><button class="ghost" data-do="quit" style="text-align:center">Voltar ao menu</button></div>`; }
  else if (k === 'tab') overlay.innerHTML = `<div class="panel"><h2>${game!.match.mode.name} em ${game!.map.name}</h2>${board()}</div>`;
  else if (k === 'buy') shop();
  else if (k === 'settings') {
    const rng = (id: keyof Settings, l: string, a: number, b: number, st: number) => `<label for="s-${id}">${l}</label><input id="s-${id}" data-k="${id}" type="range" min="${a}" max="${b}" step="${st}" value="${s[id]}"><output>${s[id]}</output>`, chk = (id: keyof Settings, l: string) => `<label for="s-${id}">${l}</label><input id="s-${id}" data-k="${id}" type="checkbox" ${s[id] ? 'checked' : ''}><span></span>`;
    overlay.innerHTML = `<div class="panel" role="dialog" aria-label="Ajustes"><h2>Ajustes</h2><div class="set"><label for="s-name">Nome</label><input id="s-name" data-k="name" type="text" maxlength="16" value="${esc(s.name)}">${rng('sens', 'Sensibilidade (escala do CS)', 0.1, 6, 0.05)}<span></span><span class="note" id="val">No Valorant: ${(s.sens / 3.18).toFixed(3)}</span><span></span>${rng('volume', 'Volume', 0, 1, 0.05)}<label for="s-quality">Qualidade</label><select id="s-quality" data-k="quality">${[['baixa', 'Baixa, sem sombras'], ['media', 'Média'], ['alta', 'Alta']].map(([v, l]) => `<option value="${v}" ${s.quality === v ? 'selected' : ''}>${l}</option>`).join('')}</select>${chk('holdAds', 'Segurar para usar a mira leve')}<label for="s-crossColor">Cor da mira</label><input id="s-crossColor" data-k="crossColor" type="color" value="${s.crossColor}"><span></span>${rng('crossSize', 'Tamanho da mira', 0, 20, 1)}${rng('crossGap', 'Abertura', 0, 12, 1)}${rng('crossThick', 'Espessura', 1, 6, 1)}${chk('crossDot', 'Ponto central')}${chk('crossDyn', 'Mira abre com a imprecisão')}</div><button class="play" data-do="back">Pronto</button></div>`;
  }
}
function shop(): void {
  const g = game!, p = g.me, free = g.match.mode.freeBuy, own = (id: string) => p.guns.some((x) => x?.id === id) || (id in p.nades && p.nades[id as 'he'] > 0) || (id === 'vest' && p.armor >= 100) || (id === 'helmet' && p.helmet && p.armor >= 100) || (id === 'kit' && p.kit), sellable = (id: string) => g.match.clients.get(p.id)!.bought.includes(id);
  const item = (i: { id: string; name: string; price: number; blurb: string }) => `<button class="item ${own(i.id) ? 'own' : ''}" data-buy="${i.id}" title="${esc(i.blurb)}${sellable(i.id) ? ' Botão direito devolve.' : ''}" ${free || p.money >= i.price || own(i.id) ? '' : 'disabled'}>${icons[i.id] ? `<img src="${icons[i.id]}" alt="">` : ''}<span>${esc(i.name)}</span><span>${free ? '' : '$' + i.price}</span></button>`;
  const by = (...c: string[]) => WEAPON_LIST.filter((w) => c.includes(w.cls)).map(item).join(''), old = overlay.querySelector('.panel')?.scrollTop ?? 0;
  overlay.innerHTML = `<div class="panel buy" role="dialog" aria-label="Loja"><div class="top"><h2>Loja</h2><span class="big" style="font-size:28px">${free ? 'Tudo de graça' : '$' + p.money}</span></div><div class="cols"><section><h3>Pistolas</h3>${by('pistol')}</section><section><h3>SMG e escopeta</h3>${by('smg', 'shotgun')}</section><section><h3>Rifles</h3>${by('rifle')}</section><section><h3>Precisão</h3>${by('sniper')}${free ? '' : `<h3>Proteção</h3>${GEAR.filter((x) => x.id !== 'kit' || (g.match.mode.bomb && g.snap.m.sides[p.team] === 1)).map(item).join('')}`}</section><section><h3>Granadas</h3>${by('nade')}</section></div><p class="note">B fecha. Botão direito devolve o que você comprou nesta rodada.</p></div>`; overlay.querySelector('.panel')!.scrollTop = old;
}
overlay.addEventListener('click', (ev) => {
  const b = (ev.target as HTMLElement).closest('button'); if (!b) { if (open === 'buy' && ev.target === overlay) { close(); void lock(); } return; } sound.unlock();
  if (b.dataset.buy) { game!.act({ a: 'buy', item: b.dataset.buy }); sound.click('buy'); shop(); return; } sound.click('ui');
  const d = b.dataset.do; if (d === 'resume') { close(); void lock(); } else if (d === 'settings') panel('settings'); else if (d === 'quit') quit(); else if (d === 'again') { game!.act({ a: 'rematch' }); close(); void lock(); } else if (d === 'back') { save(); if (game) panel('pause'); else close(); }
});
overlay.addEventListener('contextmenu', (ev) => { ev.preventDefault(); const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-buy]'); if (b) { game!.act({ a: 'sell', item: b.dataset.buy! }); shop(); } });
overlay.addEventListener('input', (ev) => {
  const t = ev.target as HTMLInputElement, k = t.dataset.k; if (!k) return; (settings as unknown as Record<string, unknown>)[k] = t.type === 'checkbox' ? t.checked : t.type === 'range' ? +t.value : t.value; const o = t.nextElementSibling; if (o?.tagName === 'OUTPUT') o.textContent = t.value; if (k === 'sens') $('#val').textContent = `No Valorant: ${(settings.sens / 3.18).toFixed(3)}`; if (k === 'quality') fit(); sound.volume(); save();
});

addEventListener('keydown', (ev) => {
  if (!game) { if (ev.code === 'Escape' && open) close(); return; }
  if (open === 'settings') { if (ev.code === 'Escape') panel('pause'); return; } if (open === 'pause' || open === 'over') return;
  if (['Tab', 'Space', 'ControlLeft', 'Enter'].includes(ev.code) || ev.ctrlKey) ev.preventDefault();
  if (ev.code === 'Tab') { if (!open) panel('tab'); return; }
  if (ev.code === 'KeyB' || (ev.code === 'Escape' && open === 'buy')) { if (ev.repeat) return; if (open === 'buy') { close(); void lock(); } else if (game.match.canBuy(game.match.clients.get(game.me.id)!)) { panel('buy'); document.exitPointerLock(); } return; }
  if (!ev.repeat) game.key(ev.code, true);
});
addEventListener('keyup', (ev) => { if (ev.code === 'Tab' && open === 'tab') close(); game?.key(ev.code, false); });
document.addEventListener('mousemove', (ev) => { if (game && locked() && !game.paused) game.look(ev.movementX, ev.movementY); });
document.addEventListener('mousedown', (ev) => { if (game && locked()) { ev.preventDefault(); game.button(ev.button, true); } }); document.addEventListener('mouseup', (ev) => game?.button(ev.button, false));
canvas.addEventListener('contextmenu', (ev) => ev.preventDefault()); addEventListener('wheel', (ev) => { if (game && locked()) game.wheel(ev.deltaY); }, { passive: true });
document.addEventListener('pointerlockchange', () => { if (game && !locked() && (!open || open === 'tab')) panel('pause'); }); addEventListener('blur', () => { game?.releaseAll(); if (game && !open) panel('pause'); });
// sair da aba com Ctrl+W no meio de uma agachada pede confirmação
addEventListener('beforeunload', (ev) => { if (game && game.snap.m.phase !== 'over') ev.preventDefault(); });

drawMenu(); showcase(); void document.fonts.ready.then(() => { for (const id of MAP_IDS) thumbs[id] = drawPlan(getMap(id), 240, 180).canvas.toDataURL(); if (!game) drawMenu(); });
let last = performance.now(); rd.setAnimationLoop((t) => { const dt = Math.max(0, (t - last) / 1000); last = t; if (game) game.frame(dt); else drawShow(t / 1000, Math.min(dt, 0.1)); });
