import * as THREE from 'three';
import '@fontsource-variable/archivo/wdth.css';
import './ui/style.css';
import { Game } from './game.ts';
import { settings, save } from './settings.ts';
import { sound } from './audio.ts';
import { getMap, MAPS, MAP_IDS, type MapId } from '../shared/maps/index.ts';
import { MODES, MODE_LIST, type ModeId } from '../shared/modes.ts';
import { SKILLS, type Difficulty } from '../shared/bot.ts';
import { World } from '../shared/world.ts';
import { GEAR, WEAPON_LIST } from '../shared/weapons.ts';
import { NET_VERSION, cleanName, pack, readCode, unpack, CODE_LEN, type ToGuest, type ToHost } from '../shared/net.ts';
import { GuestSession, LocalSession, type Session } from './session.ts';
import { joinRoom, openRoom, type NetError, type Wire } from './net.ts';
import { drawPlan } from './ui/radar.ts';
import { esc } from './ui/hud.ts';
import { drawPreview, optionsHtml, readInput, setDemo, setPics, setTab } from './ui/options.ts';
import { knifeIcons, makeIcons } from './render/icons.ts';
import { knivesReady } from './render/knives.ts';
import { applyVideo, buildWorld, lights } from './render/world.ts';
import { refreshTextures } from './render/textures.ts';
import { Pipeline } from './render/pipeline.ts';
import { Character, TEAM_NAME } from './render/character.ts';

const $ = <T extends HTMLElement>(s: string): T => document.querySelector<T>(s)!;
const canvas = $<HTMLCanvasElement>('#view'), menu = $('#menu'), hudEl = $('#hud'), overlay = $('#overlay');
if (!MODE_LIST.some((m) => m.id === settings.mode)) settings.mode = 'duelo';
/** Cada modo tem os seus mapas; guarda o último usado de cada tipo. */
const lastMap: Partial<Record<string, string>> = {};
function fixMap(): void { const l = MAPS[MODES[settings.mode as ModeId].maps]; if (!l.includes(settings.map as MapId)) settings.map = lastMap[MODES[settings.mode as ModeId].maps] ?? l[0]; lastMap[MODES[settings.mode as ModeId].maps] = settings.map; }
fixMap();
if (!Object.hasOwn(SKILLS, settings.diff)) settings.diff = 'medio';

let pipe: Pipeline;
try { pipe = new Pipeline(new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })); } catch (e) {
  menu.innerHTML = '<h1>RIXA</h1><p>Este navegador está sem WebGL, e o jogo precisa dele para desenhar. Ative a aceleração de hardware nas configurações do navegador e recarregue a página.</p>'; throw e;
}
let fitT = 0;
addEventListener('resize', () => { clearTimeout(fitT); fitT = window.setTimeout(() => pipe.rebuild(), 80); });
const icons = makeIcons(); setPics(icons); void knivesReady.then(() => { Object.assign(icons, knifeIcons()); if (open === 'settings') panel('settings'); });

// ------------------------------------------------------------------ vitrine
let show: { scene: THREE.Scene; map: string; sun: THREE.DirectionalLight } | null = null;
const showCam = new THREE.PerspectiveCamera(36, 1, 0.1, 200), hero = new Character(0), rival = new Character(1);
function showcase(): void {
  if (show?.map === settings.map) return;
  const map = getMap(settings.map), scene = new THREE.Scene(), sun = lights(scene, map); scene.add(buildWorld(map, new World(map.solids)), hero.root, rival.root); show = { scene, map: settings.map, sun };
}
function drawShow(t: number, dt: number): void {
  const s = getMap(settings.map).spawns[0][0], f = new THREE.Vector3(-Math.sin(s.yaw), 0, -Math.cos(s.yaw)), r = new THREE.Vector3(-f.z, 0, f.x), c = new THREE.Vector3(s.x, 0, s.z).addScaledVector(f, 2.2), wide = innerWidth > 900;
  hero.root.position.copy(c).addScaledVector(r, -0.42); rival.root.position.copy(c).addScaledVector(r, 0.55).addScaledVector(f, 0.5);
  const v = { pitch: -0.12 + Math.sin(t) * 0.01, crouch: 0, speed: 0, moveX: 0, moveZ: 0, ground: true, reloading: false, kick: 0, alive: true, deadT: 0, deadDir: 1 };
  hero.update({ ...v, yaw: s.yaw + Math.PI - 0.5, weapon: 'ak47' }, dt); rival.update({ ...v, yaw: s.yaw + Math.PI + 0.45, weapon: 'm4a1s' }, dt);
  showCam.aspect = innerWidth / innerHeight; showCam.position.copy(c).addScaledVector(f, -3.7).addScaledVector(r, Math.sin(t * 0.25) * 0.12); showCam.position.y = 1.45; showCam.lookAt(c.x, 1.02, c.z);
  if (wide) showCam.setViewOffset(innerWidth, innerHeight, -310, 0, innerWidth, innerHeight); else showCam.clearViewOffset();
  showCam.updateProjectionMatrix(); pipe.render(show!.scene, showCam);
}

// --------------------------------------------------------------------- menu
const thumbs: Record<string, string> = {}; for (const id of MAP_IDS) thumbs[id] = drawPlan(getMap(id), 240, 180).canvas.toDataURL();
function drawMenu(): void {
  const on = (b: boolean) => `aria-pressed="${b}"`, mode = MODES[settings.mode as ModeId], big = mode.size > 2;
  menu.innerHTML = `<header><h1>RIXA</h1><button class="ghost" data-do="settings">Ajustes</button></header>
  <section><h3>Modo</h3><div class="modes">${MODE_LIST.map((m) => `<button data-mode="${m.id}" ${on(settings.mode === m.id)}><b>${m.name}</b><span>${m.blurb}</span></button>`).join('')}</div></section>
  ${mode.train ? '' : `<section><h3>Mapa</h3><div class="maps">${MAPS[mode.maps].map((i) => `<button data-map="${i}" ${on(settings.map === i)}><img src="${thumbs[i]}" alt=""><b>${getMap(i).name}</b></button>`).join('')}</div><p class="note" style="margin-top:8px">${getMap(settings.map).place}. ${getMap(settings.map).blurb}</p></section>`}
  ${mode.rounds ? `<section><h3>Compra</h3><div class="seg">${[['', 'Tudo grátis'], ['1', 'Com dinheiro']].map(([v, l]) => `<button data-eco="${v}" ${on(settings.economy === !!v)}>${l}</button>`).join('')}</div></section>` : ''}
  ${mode.train ? '' : `<section><h3>Bot</h3><div class="seg">${Object.entries(SKILLS).map(([k, s]) => `<button data-diff="${k}" ${on(settings.diff === k)}>${s.name}</button>`).join('')}</div></section>`}
  <div class="actions"><button class="play" data-do="play">${mode.train ? 'Treinar' : big ? 'Jogar com bots' : 'Jogar contra o bot'}</button><div class="online">${mode.train ? '' : `<button class="ghost" data-do="host">Criar sala ${big ? `para ${mode.size}` : '1v1'}</button>`}<button class="ghost" data-do="join">Entrar em uma sala</button></div></div>
  <p class="note">Precisa de teclado e mouse. ${mode.train ? 'Os painéis de ajuste ficam na parede atrás de você.' : big ? 'Na sala, seus amigos entram quando quiserem e bots completam as vagas.' : 'A sala usa o modo, o mapa e a compra escolhidos acima.'}</p>`;
}
menu.addEventListener('click', (ev) => {
  const b = (ev.target as HTMLElement).closest('button'); if (!b) return; sound.unlock(); sound.click('ui'); const d = b.dataset;
  if (d.do === 'play') { start(local()); return; }
  if (d.do === 'settings') { panel('settings'); return; } if (d.do === 'host') { void host(); return; } if (d.do === 'join') { panel('join'); return; }
  const sel = d.mode ? `[data-mode=${d.mode}]` : d.map ? `[data-map=${d.map}]` : d.eco !== undefined ? `[data-eco="${d.eco}"]` : `[data-diff=${d.diff}]`;
  if (d.mode) settings.mode = d.mode; if (d.map) settings.map = d.map; fixMap(); if (d.diff) settings.diff = d.diff; if (d.eco !== undefined) settings.economy = !!d.eco;
  save(); drawMenu(); $(sel).focus(); showcase();
});

/** Partida rodando neste navegador, com as escolhas do menu. */
const local = (o: { guest?: { name: string; wire: Wire }; room?: boolean } = {}): LocalSession => new LocalSession(getMap(settings.map), settings.mode as ModeId, { name: cleanName(settings.name), economy: settings.economy, diff: settings.diff as Difficulty, ...o });

// -------------------------------------------------------------------- salas
let room: { code: string; stop: () => void } | null = null, attempt = 0;
const NET_MSG: Record<NetError, string> = {
  'nao-existe': 'Não existe sala aberta com esse código. Confira as letras com quem criou.', cheia: 'Essa sala já está cheia.',
  rede: 'Não deu para conectar. Verifique a internet; redes com firewall podem bloquear a ligação direta.', versao: 'Vocês estão com versões diferentes do jogo. Os dois precisam recarregar a página.',
};
function endRoom(): void { attempt++; room?.stop(); room = null; }
async function host(): Promise<void> {
  endRoom(); const my = attempt; panel('host');
  // com a partida rodando, perder o servidor de códigos só impede gente nova de entrar
  const fail = (e: NetError) => { if (my !== attempt) return; if (game) { room = null; return; } endRoom(); panel('host', NET_MSG[e]); };
  try {
    const stop = await openRoom(MODES[settings.mode as ModeId].size - 1, (code) => { if (my === attempt && room && room.code !== code) { room.code = code; if (!game) panel('host'); } }, (w) => { if (my === attempt) welcome(w); else w.close(); }, fail);
    if (my !== attempt) stop(); else room = { code: room?.code ?? '', stop };
  } catch { fail('rede'); }
}
/** Anfitrião: confere a versão do convidado e o põe na partida, começando uma se ainda não houver. */
function welcome(w: Wire): void {
  const duel = MODES[settings.mode as ModeId].size === 2, back = () => { if (duel) void host(); }, t = setTimeout(() => { w.close(); back(); }, 10000);
  w.onclose = () => { clearTimeout(t); back(); };
  w.onmsg = (s) => {
    const m = unpack<ToHost>(s); if (m?.t !== 'hi') return; clearTimeout(t);
    if (m.v !== NET_VERSION) { w.rel(pack({ t: 'no', why: 'versao' })); w.onclose = () => {}; w.close(); if (!game) panel('host', NET_MSG.versao); return; }
    const guest = { name: cleanName(m.name), wire: w }; if (duel) { room = null; start(local({ guest })); return; }
    if (!game) start(local({ room: true }));
    const g = game!.s; if (!(g instanceof LocalSession) || g.full) { w.rel(pack({ t: 'no', why: 'cheia' })); w.onclose = () => {}; w.close(); return; }
    g.join(guest.name, w); game!.note(`${guest.name} entrou`);
  };
}
async function join(raw: string): Promise<void> {
  const code = readCode(raw); if (!code) { panel('join', `O código tem ${CODE_LEN} letras e números.`, raw); return; }
  endRoom(); const my = attempt; panel('join', '', code, true);
  try {
    const w = await joinRoom(code); if (my !== attempt) { w.close(); return; }
    const t = setTimeout(() => { w.close(); if (my === attempt) panel('join', NET_MSG.rede, code); }, 10000), stop = (e: NetError) => { clearTimeout(t); w.onclose = () => {}; w.close(); if (my === attempt) panel('join', NET_MSG[e], code); };
    w.onclose = () => stop('rede');
    w.onmsg = (s) => {
      const m = unpack<ToGuest>(s); if (!m) return; if (m.t === 'no') { stop(m.why === 'cheia' ? 'cheia' : 'versao'); return; } if (m.t !== 'go') return;
      clearTimeout(t); if (m.v !== NET_VERSION || !MAP_IDS.includes(m.map as never) || !Object.hasOwn(MODES, m.mode) || !m.snap?.you) { stop('versao'); return; }
      attempt++; start(new GuestSession(getMap(m.map), m.mode as ModeId, m.snap, w));
    };
    w.rel(pack({ t: 'hi', v: NET_VERSION, name: cleanName(settings.name) }));
  } catch (e) { if (my === attempt) panel('join', NET_MSG[(e as Error).message as NetError] ?? NET_MSG.rede, code); }
}

// ----------------------------------------------------------------- partida
type Panel = '' | 'pause' | 'settings' | 'buy' | 'over' | 'tab' | 'host' | 'join' | 'left';
let game: Game | null = null, open: Panel = '', asked = false, shopKey = '';
/** Com a aba escondida o navegador para de desenhar; em partidas online este relógio mantém a simulação andando. */
let clock: Worker | null = null;
const locked = () => document.pointerLockElement === canvas;
async function lock(): Promise<void> {
  try { await (canvas.requestPointerLock({ unadjustedMovement: true }) as unknown as Promise<void>); } catch { try { await (canvas.requestPointerLock() as unknown as Promise<void>); } catch { if (game && !open) panel('pause'); } }
}
function start(s: Session): void {
  game?.dispose(); asked = false;
  game = new Game(pipe, s, icons, hudEl, (e) => {
    if (e.k === 'over') setTimeout(() => { if (game?.s === s && s.snap.m.phase === 'over') { document.exitPointerLock(); panel('over'); } }, 1600);
    if (e.k === 'phase' && e.phase === 'post' && open === 'buy') close();
    if (e.k === 'phase' && e.phase === 'freeze' && open === 'over') { asked = false; close(); void lock(); }
  }, apply);
  menu.hidden = true; hudEl.hidden = false; close(); void lock(); (window as unknown as { rixa: Game }).rixa = game;
  if (s.online) { sound.tone('go'); if (!clock) { clock = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),16)'], { type: 'text/javascript' }))); clock.onmessage = () => { if (document.hidden && game?.s.online) { const t = performance.now(); game.pump((t - last) / 1000); last = t; } }; } }
}
function quit(): void { endRoom(); game?.dispose(); game = null; clock?.terminate(); clock = null; hudEl.hidden = true; menu.hidden = false; close(); drawMenu(); if (locked()) document.exitPointerLock(); }
function close(): void { open = ''; overlay.hidden = true; overlay.className = ''; overlay.innerHTML = ''; if (game) game.paused = false; }

const CONTROLS = [['Mover', 'W A S D'], ['Andar sem barulho', 'Shift'], ['Agachar', 'Ctrl ou C'], ['Pular', 'Espaço'], ['Atirar', 'Botão esquerdo'], ['Luneta, rajada, silenciador', 'Botão direito'], ['Recarregar', 'R'], ['Plantar, desarmar, pegar', 'E'], ['Trocar arma', '1 a 5, Q ou roda'], ['Arremesso fraco ou médio', 'Botão direito ou os dois'], ['Loja', 'B'], ['Largar arma', 'G'], ['Olhar a arma', 'F'], ['Placar', 'Tab'], ['Granadas', '6 explosiva, 7 luz, 8 fumaça, 9 chamariz, 0 fogo']];
function board(): string {
  const g = game!, net = !!g.s.online, big = g.s.mode.size > 2, row = (l: typeof g.snap.players) => l.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths).map((p) => `<tr class="${p.id === g.me.id ? 'me' : ''}"><td>${esc(p.name)}${p.bot ? ' (bot)' : ''}${big ? '' : `, ${TEAM_NAME[p.team]}`}</td><td>${p.kills}</td><td>${p.deaths}</td>${net ? `<td>${p.bot ? '' : p.ping ? `${p.ping} ms` : 'anfitrião'}</td>` : ''}</tr>`).join('');
  const code = room?.code && g.s.online === 'host' ? `<p>Código da sala: <b>${room.code}</b></p>` : '', head = `<thead><tr><th>Jogador</th><th>Elim.</th><th>Mortes</th>${net ? '<th>Ping</th>' : ''}</tr></thead>`;
  if (g.train) { const t = g.train; return `<p>${t.kills} eliminações, ${t.heads} na cabeça. ${t.hits} acertos em ${t.shots} tiros.</p>`; }
  if (!big) return `<table>${head}<tbody>${row([...g.snap.players])}</tbody></table>`;
  return `${code}<div class="teams">${[g.me.team, 1 - g.me.team].map((t) => `<section><h3 class="t${t}">${TEAM_NAME[t]}, ${g.snap.m.score[t]}</h3><table>${head}<tbody>${row(g.snap.players.filter((p) => p.team === t))}</tbody></table></section>`).join('')}</div>`;
}
const roomLink = (code: string): string => { const u = new URL(location.href); u.hash = ''; u.searchParams.set('sala', code); return u.href; };
/** Imagem do que está na tela agora, para o fundo da prévia da mira. */
function shot(): string {
  const c = document.createElement('canvas'); c.width = 600; c.height = 220; if (game) game.frame(0); else drawShow(performance.now() / 1000, 0);
  const w = canvas.width, k = w / innerWidth, x = game ? w / 2 - 300 * k : w * 0.55; c.getContext('2d')!.drawImage(canvas, x, canvas.height / 2 - 110 * k, 600 * k, 220 * k, 0, 0, 600, 220); return c.toDataURL('image/jpeg', 0.9);
}

function panel(k: Panel, err = '', value = '', busy = false): void {
  open = k; overlay.hidden = false; overlay.className = k === 'settings' ? 'side' : ''; if (game) { game.releaseAll(); game.paused = k === 'pause' || k === 'settings'; }
  if (k === 'pause') overlay.innerHTML = `<div class="panel" role="dialog" aria-label="Pausa"><h2>${game!.s.online ? 'A partida continua' : 'Pausa'}</h2><button class="play" data-do="resume">Voltar ao jogo</button><div class="row"><button class="ghost" data-do="settings">Ajustes</button><button class="ghost" data-do="quit">Sair da partida</button></div>${room?.code ? `<div class="row invite"><span>Sala <b id="code">${room.code}</b></span><button class="ghost" data-do="copy">Copiar código</button><button class="ghost" data-do="link">Copiar link</button></div>` : ''}<div class="keys">${CONTROLS.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('')}</div></div>`;
  else if (k === 'over') {
    const g = game!, m = g.snap.m, t = g.me.team, won = m.winner === t, d = m.winner < 0, gone = !!g.s.closed, foe = m.again.some((i) => i !== g.me.id), big = g.s.mode.size > 2;
    overlay.innerHTML = `<div class="panel ${big ? 'wide' : ''}" role="dialog" aria-label="Fim de partida"><h2>${d ? 'Empate' : won ? 'Vitória' : 'Derrota'}, ${m.score[t]} a ${m.score[1 - t]}</h2>${board()}<p class="note" role="status">${gone ? 'O adversário saiu da sala. ' : foe && !asked ? 'O adversário quer revanche. ' : ''}Dano causado: ${g.me.damage}. Eliminações na cabeça: ${g.me.hsKills}.</p>${gone ? '' : `<button class="play" data-do="again" ${asked ? 'disabled' : ''}>${asked ? 'Esperando o adversário' : g.s.online && !big ? 'Revanche' : 'Jogar de novo'}</button>`}<button class="ghost" data-do="quit" style="text-align:center">Voltar ao menu</button></div>`;
  } else if (k === 'left') overlay.innerHTML = '<div class="panel" role="alertdialog" aria-label="Conexão perdida"><h2>Conexão perdida</h2><p>O anfitrião saiu ou a internet de um dos dois caiu.</p><button class="play" data-do="quit">Voltar ao menu</button></div>';
  else if (k === 'tab') overlay.innerHTML = `<div class="panel ${game!.s.mode.size > 2 ? 'wide' : ''}"><h2>${game!.s.mode.name} em ${game!.s.map.name}</h2>${board()}</div>`;
  else if (k === 'buy') shop();
  else if (k === 'settings') overlay.innerHTML = optionsHtml(shot);
  else if (k === 'host') {
    const c = room?.code ?? '', big = MODES[settings.mode as ModeId].size > 2;
    overlay.innerHTML = `<div class="panel room" role="dialog" aria-label="Sala criada"><h2>Sua sala</h2>${err ? `<p class="err" role="alert">${err}</p><button class="play" data-do="host">Tentar de novo</button>` : c ? `<p>Passe este código. ${big ? 'Seus amigos digitam' : 'Seu adversário digita'} em “Entrar em uma sala”.</p><div class="code" id="code">${c}</div><div class="row"><button class="ghost" data-do="copy">Copiar código</button><button class="ghost" data-do="link">Copiar link</button></div><p role="status">${big ? 'Pode começar agora: quem chegar depois entra no lugar de um bot.' : 'Esperando o adversário.'} Modo ${MODES[settings.mode as ModeId].name}, mapa ${getMap(settings.map).name}.</p>${big ? '<button class="play" data-do="begin">Começar a partida</button>' : ''}` : '<p role="status">Criando a sala…</p>'}<button class="ghost" data-do="cancel" style="text-align:center">${err ? 'Voltar' : 'Cancelar'}</button></div>`;
  } else if (k === 'join') {
    overlay.innerHTML = `<form class="panel room" id="join" role="dialog" aria-label="Entrar em uma sala"><h2>Entrar em uma sala</h2><label for="codigo">Código da sala</label><input id="codigo" name="codigo" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABC23" value="${esc(value)}" ${busy ? 'disabled' : ''}><p class="err" role="alert">${err}</p><button class="play" type="submit" ${busy ? 'disabled' : ''}>${busy ? 'Conectando…' : 'Entrar'}</button><button class="ghost" type="button" data-do="cancel" style="text-align:center">Cancelar</button></form>`;
    if (!busy) { const i = $<HTMLInputElement>('#codigo'); i.focus(); i.select(); }
  }
}
const keyOf = (g: Game): string => JSON.stringify([g.me.guns.map((x) => x?.id), g.me.nades, g.me.zeus, g.me.kit, g.me.armor, g.me.helmet, g.me.money, g.snap.shop]);
function shop(): void {
  const g = game!, p = g.me, free = g.snap.m.free, sell = g.snap.shop.sell; shopKey = keyOf(g);
  const own = (id: string) => p.guns.some((x) => x?.id === id) || (id in p.nades && p.nades[id as 'he'] > 0) || (free && sell.includes(id)) || (id === 'zeus' && p.zeus) || (id === 'vest' && p.armor >= 100) || (id === 'helmet' && p.helmet && p.armor >= 100) || (id === 'kit' && p.kit);
  const item = (i: { id: string; name: string; price: number; blurb: string }) => `<button class="item ${own(i.id) ? 'own' : ''}" data-buy="${i.id}" title="${esc(i.blurb)}${sell.includes(i.id) ? ' Botão direito devolve.' : ''}" ${free || p.money >= i.price || own(i.id) ? '' : 'disabled'}>${icons[i.id] ? `<img src="${icons[i.id]}" alt="">` : ''}<span>${esc(i.name)}</span><span>${free ? '' : '$' + i.price}</span></button>`;
  const by = (...c: string[]) => WEAPON_LIST.filter((w) => c.includes(w.cls)).map(item).join(''), old = overlay.querySelector('.panel')?.scrollTop ?? 0;
  const gear = free ? '' : GEAR.filter((x) => x.id !== 'kit' || (g.s.mode.bomb && g.snap.m.sides[p.team] === 1)).map(item).join('');
  overlay.innerHTML = `<div class="panel buy" role="dialog" aria-label="Loja"><div class="top"><h2>Loja</h2><span class="big" style="font-size:28px">${free ? 'Tudo grátis' : '$' + p.money}</span></div><div class="cols"><section><h3>Pistolas</h3>${by('pistol')}</section><section><h3>Pesadas</h3>${by('heavy')}</section><section><h3>SMGs</h3>${by('smg')}</section><section><h3>Rifles</h3>${by('rifle', 'sniper')}</section><section><h3>Equipamento</h3>${gear}${by('taser')}</section><section><h3>Granadas</h3>${by('nade')}</section></div><p class="note">${free ? 'Você já entra com colete e capacete. O que escolher aqui volta sozinho nas próximas rodadas. ' : ''}B fecha. Botão direito devolve.</p></div>`;
  overlay.querySelector('.panel')!.scrollTop = old;
}

/** Aplica na hora o que mudou nos ajustes. */
function apply(k: string): void {
  const all = k === 'preset'; sound.volume();
  if (all || k === 'tex' || k === 'filter') refreshTextures();
  if (all || ['scale', 'aspect', 'aa', 'ao', 'bloom'].includes(k)) pipe.rebuild(); else pipe.grade();
  if (all || ['shadow', 'playerShadow', 'shader'].includes(k) || k.startsWith('vm') || k === 'leftHand') { game?.video(); if (show) applyVideo(show.scene, show.sun); }
}
async function copyText(b: HTMLElement, text: string): Promise<void> { const was = b.textContent; try { await navigator.clipboard.writeText(text); b.textContent = 'Copiado'; } catch { getSelection()?.selectAllChildren($('#code')); b.textContent = 'Selecionado: use Ctrl+C'; } setTimeout(() => { b.textContent = was; }, 1800); }

overlay.addEventListener('click', (ev) => {
  const b = (ev.target as HTMLElement).closest('button'); if (!b) { if (open === 'buy' && ev.target === overlay) { close(); void lock(); } return; } sound.unlock(); const d = b.dataset;
  if (d.buy) { game!.act({ a: 'buy', item: d.buy }); sound.click('buy'); shop(); return; }
  if (b.type === 'submit' && b.form) return; sound.click('ui');
  if (d.tab) { setTab(d.tab); panel('settings'); $(`[data-tab=${d.tab}]`).focus(); return; }
  if (d.knife) { settings.knife = d.knife; save(); game?.act({ a: 'knife', item: d.knife }); panel('settings'); $(`[data-knife=${d.knife}]`).focus(); return; }
  if (d.demo) { setDemo(d.demo); overlay.querySelectorAll('[data-demo]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); return; }
  switch (d.do) {
    case 'resume': close(); void lock(); break;
    case 'settings': panel('settings'); break;
    case 'quit': quit(); break;
    case 'again': if (game!.s.online) { asked = true; panel('over'); game!.act({ a: 'rematch' }); } else { game!.act({ a: 'rematch' }); close(); void lock(); } break;
    case 'back': save(); if (game) panel('pause'); else { close(); drawMenu(); } break;
    case 'host': void host(); break;
    case 'begin': start(local({ room: true })); break;
    case 'cancel': endRoom(); close(); break;
    case 'copy': void copyText(b, room?.code ?? ''); break;
    case 'link': void copyText(b, roomLink(room?.code ?? '')); break;
  }
});
overlay.addEventListener('submit', (ev) => { ev.preventDefault(); sound.unlock(); void join($<HTMLInputElement>('#codigo').value); });
overlay.addEventListener('contextmenu', (ev) => { ev.preventDefault(); const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-buy]'); if (b) { game!.act({ a: 'sell', item: b.dataset.buy! }); shop(); } });
// arrastar a escala de resolução recria os buffers: só aplica ao soltar
const HEAVY = ['scale'];
overlay.addEventListener('input', (ev) => {
  const t = ev.target as HTMLInputElement;
  if ('full' in t.dataset) { void (t.checked ? document.documentElement.requestFullscreen().then(() => (navigator as unknown as { keyboard?: { lock(k: string[]): Promise<void> } }).keyboard?.lock(['KeyW', 'ControlLeft', 'Tab'])) : document.exitFullscreen()).catch(() => { t.checked = !!document.fullscreenElement; }); return; }
  const k = readInput(t); if (!k) return; if (!HEAVY.includes(k)) apply(k); const p = overlay.querySelector<HTMLSelectElement>('#s-preset');
  if (k === 'preset' || (p && p.value !== settings.preset)) { const y = overlay.querySelector('.panel')!.scrollTop; panel('settings'); overlay.querySelector('.panel')!.scrollTop = y; document.getElementById('s-' + k)?.focus(); }
});
overlay.addEventListener('change', (ev) => { const k = (ev.target as HTMLElement).dataset.k; if (k && HEAVY.includes(k)) apply(k); });

addEventListener('keydown', (ev) => {
  if (!game) { if (ev.code === 'Escape' && open) { endRoom(); close(); drawMenu(); } return; }
  if (open === 'settings') { if (ev.code === 'Escape') panel('pause'); return; } if (open === 'pause' || open === 'over' || open === 'left') return;
  if (['Tab', 'Space', 'ControlLeft', 'Enter'].includes(ev.code) || ev.ctrlKey) ev.preventDefault();
  if (ev.code === 'Tab') { if (!open) panel('tab'); return; }
  if (ev.code === 'KeyB' || (ev.code === 'Escape' && open === 'buy')) { if (ev.repeat) return; if (open === 'buy') { close(); void lock(); } else if (game.snap.shop.open) { panel('buy'); document.exitPointerLock(); } return; }
  if (!ev.repeat) game.key(ev.code, true);
});
addEventListener('keyup', (ev) => { if (ev.code === 'Tab' && open === 'tab') close(); game?.key(ev.code, false); });
document.addEventListener('mousemove', (ev) => { if (game && locked()) game.look(ev.movementX, ev.movementY); });
document.addEventListener('mousedown', (ev) => { if (game && locked()) { ev.preventDefault(); game.button(ev.button, true); } }); document.addEventListener('mouseup', (ev) => game?.button(ev.button, false));
canvas.addEventListener('contextmenu', (ev) => ev.preventDefault()); addEventListener('wheel', (ev) => { if (game && locked()) game.wheel(ev.deltaY); }, { passive: true });
document.addEventListener('pointerlockchange', () => { if (!game) return; if (locked()) { if (open === 'pause') close(); } else if (!open || open === 'tab') panel('pause'); }); addEventListener('blur', () => { game?.releaseAll(); if (game && !open) panel('pause'); });
// sair da aba com Ctrl+W no meio de uma agachada pede confirmação
addEventListener('beforeunload', (ev) => { if (game && game.snap.m.phase !== 'over') ev.preventDefault(); });
addEventListener('pagehide', () => { game?.s.leave(); });

drawMenu(); showcase(); void document.fonts.ready.then(() => { for (const id of MAP_IDS) thumbs[id] = drawPlan(getMap(id), 240, 180).canvas.toDataURL(); if (!game) drawMenu(); });
const invite = readCode(location.search.includes('sala=') ? location.href : ''); if (invite) panel('join', '', invite);

let last = performance.now(), due = 0, seen = '';
pipe.renderer.setAnimationLoop((t) => {
  const gap = settings.fpsMax ? 1000 / settings.fpsMax : 0; if (gap && t < due - 1) return; due = Math.max(due + gap, t);
  const dt = Math.max(0, (t - last) / 1000); last = Math.max(last, t);
  if (open === 'settings') drawPreview();
  if (!game) { drawShow(t / 1000, Math.min(dt, 0.1)); return; }
  game.frame(dt);
  if (open === 'buy' && shopKey !== keyOf(game)) shop();
  const state = `${game.s.closed}${game.snap.m.again.length}`; if (state !== seen) { seen = state; if (open === 'over') panel('over'); }
  if (game.s.online === 'guest' && game.s.closed === 'caiu' && game.snap.m.phase !== 'over' && open !== 'left') { document.exitPointerLock(); panel('left'); }
});
