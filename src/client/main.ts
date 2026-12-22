import { warmGloves } from './render/glove.ts';
import * as THREE from 'three';
import '@fontsource-variable/archivo/wdth.css';
import './ui/style.css';
import { Game } from './game.ts';
import { settings, save } from './settings.ts';
import { sound } from './audio.ts';
import { getMap, MAPS, MAP_IDS, type MapId } from '../shared/maps/index.ts';
import { MODES, MODE_LIST, type ModeId } from '../shared/modes.ts';
import { SKILLS, type Difficulty } from '../shared/skills.ts';
import { World } from '../shared/world.ts';
import { GEAR, SIDE_NAME, WEAPON_LIST, gearPrice, sells } from '../shared/weapons.ts';
import { NET_VERSION, cleanName, pack, readCode, unpack, CODE_LEN, type ToGuest, type ToHost } from '../shared/net.ts';
import type { GameMap } from '../shared/maps/builder.ts';
import { loadMap } from './shell.ts';
import { mirageMesh } from './render/mirageMesh.ts';
import { packMesh } from './render/packMesh.ts';
import { GuestSession, LocalSession, loadBots, type MatchSetup, type Session } from './session.ts';
import { MAX_TEAM, lossPay } from '../shared/match.ts';
import { joinRoom, openRoom, type NetError, type Wire } from './net.ts';
import { drawPlan } from './ui/radar.ts';
import { esc } from './ui/hud.ts';
import { GEAR_ICON } from './ui/gearicons.ts';
import { catchKey, catching, drawPreview, optionsHtml, readInput, setDemo, setPics, setTab, stopCatch, takeKey } from './ui/options.ts';
import { actionOf, hot, hot1, keysOf, resetBinds, typed } from './binds.ts';
import { knifeIcons, makeIcons } from './render/icons.ts';
import { knivesReady } from './render/knives.ts';
import { applyVideo, buildWorld, lights } from './render/world.ts';
import { refreshTextures } from './render/textures.ts';
import { Pipeline } from './render/pipeline.ts';
import { PRO_TEAMS } from '../shared/skills.ts';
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
/** Física e desenho do mapa prontos: os importados baixam a malha antes. */
const prepare = async (map: GameMap): Promise<void> => { if (map.shell) { await loadMap(map); await (map.id === 'mirage' ? mirageMesh() : packMesh(map.id)); } };
async function showcase(): Promise<void> {
  if (show?.map === settings.map) return;
  const map = getMap(settings.map); try { await prepare(map); } catch (e) { console.warn('Mirage', e); return; } if (settings.map !== map.id || show?.map === map.id) return;
  const scene = new THREE.Scene(), sun = lights(scene, map); scene.add(buildWorld(map, new World(map.solids)), hero.root, rival.root); show = { scene, map: settings.map, sun };
}
function drawShow(t: number, dt: number): void {
  if (!show) return;
  const m = getMap(show.map), s = m.stage ?? m.spawns[0][0], f = new THREE.Vector3(-Math.sin(s.yaw), 0, -Math.cos(s.yaw)), r = new THREE.Vector3(-f.z, 0, f.x), c = new THREE.Vector3(s.x, s.y, s.z).addScaledVector(f, 2.2), wide = innerWidth > 900;
  hero.root.position.copy(c).addScaledVector(r, -0.42); rival.root.position.copy(c).addScaledVector(r, 0.55).addScaledVector(f, 0.5);
  const v = { pitch: -0.12 + Math.sin(t) * 0.01, crouch: 0, speed: 0, moveX: 0, moveZ: 0, ground: true, reloading: false, kick: 0, alive: true, deadT: 0, deadDir: 1 };
  hero.update({ ...v, yaw: s.yaw + Math.PI - 0.5, weapon: 'ak47' }, dt); rival.update({ ...v, yaw: s.yaw + Math.PI + 0.45, weapon: 'm4a1s' }, dt);
  showCam.aspect = innerWidth / innerHeight; showCam.position.copy(c).addScaledVector(f, -3.7).addScaledVector(r, Math.sin(t * 0.25) * 0.12); showCam.position.y = s.y+1.45; showCam.lookAt(c.x, s.y+1.02, c.z);
  if (wide) showCam.setViewOffset(innerWidth, innerHeight, -310, 0, innerWidth, innerHeight); else showCam.clearViewOffset();
  showCam.updateProjectionMatrix(); pipe.render(show.scene, showCam);
}

// --------------------------------------------------------------------- menu
const thumbs: Record<string, string> = {}; for (const id of MAP_IDS) thumbs[id] = drawPlan(getMap(id), 240, 180).canvas.toDataURL();
/** Tamanho das equipes, rodadas e economia escolhidos para o modo atual. */
const ROUNDS = [3, 5, 7, 10, 13, 16], pre = (): 'du' | 'bo' => (settings.mode === 'bomba' ? 'bo' : 'du'), int = (n: number, a: number, z: number) => Math.min(z, Math.max(a, Math.round(n)));
const economy = (): boolean => (settings.mode === 'bomba' ? settings.boEco : settings.economy);
function setup(): MatchSetup { const k = pre(); return MODES[settings.mode as ModeId].custom ? { slots: [int(settings[`${k}A`], 1, MAX_TEAM), int(settings[`${k}B`], 1, MAX_TEAM)], target: int(settings[`${k}R`], 2, 30) } : {}; }
/** Jogadores no total: com dois, a sala é um 1v1 sem bots. */
const total = (): number => { const s = setup().slots; return s ? s[0] + s[1] : MODES[settings.mode as ModeId].practice ? MAX_TEAM * 2 : MODES[settings.mode as ModeId].size; };
const wasd = (): string => ['fwd', 'left', 'back', 'right'].map(hot1).join(' ');
let loading = false, trouble = '';
function drawMenu(): void {
  const on = (b: boolean) => `aria-pressed="${b}"`, mode = MODES[settings.mode as ModeId], big = total() > 2, st = setup(), vs = st.slots ? `${st.slots[0]}v${st.slots[1]}` : mode.practice ? '' : `para ${mode.size}`;
  const step = (k: 'A' | 'B', l: string, n: number) => `<div class="step"><span>${l}</span><button data-n="${k}-" aria-label="${l}: menos um" ${n <= 1 ? 'disabled' : ''}>−</button><b>${n}</b><button data-n="${k}+" aria-label="${l}: mais um" ${n >= MAX_TEAM ? 'disabled' : ''}>+</button></div>`;
  menu.innerHTML = `<header><h1>RIXA</h1>
    <div class="major"><img src="${new URL('./render/furia.png', import.meta.url).href}" alt=""><span>FURIA CAMPEÃ<small>PGL Major Singapura 2026</small></span></div>
    <button class="ghost" data-do="settings">Ajustes</button></header>
  <section><h3>Modo</h3><div class="modes">${MODE_LIST.map((m) => `<button data-mode="${m.id}" ${on(settings.mode === m.id)}><b>${m.name}</b><span>${m.blurb}</span></button>`).join('')}</div></section>
  ${mode.train ? '' : `<section><h3>Mapa</h3><div class="maps">${MAPS[mode.maps].map((i) => `<button data-map="${i}" ${on(settings.map === i)}><img src="${thumbs[i]}" alt=""><b>${getMap(i).name}</b></button>`).join('')}</div><p class="note" style="margin-top:8px">${getMap(settings.map).place}. ${getMap(settings.map).blurb}</p></section>`}
  ${st.slots ? `<section><h3>Jogadores por equipe</h3><div class="sides">${step('A', 'Sua equipe', st.slots[0])}${step('B', 'Adversários', st.slots[1])}</div></section><section><h3>Rodadas para vencer</h3><div class="seg">${ROUNDS.map((n) => `<button data-r="${n}" ${on(st.target === n)}>${n}</button>`).join('')}</div></section>` : ''}
  ${mode.rounds ? `<section><h3>Compra</h3><div class="seg">${[['', 'Tudo grátis'], ['1', 'Com dinheiro']].map(([v, l]) => `<button data-eco="${v}" ${on(economy() === !!v)}>${l}</button>`).join('')}</div></section>` : ''}
  ${mode.train || mode.practice ? '' : `<section><h3>Dificuldade dos bots</h3><div class="seg">${Object.entries(SKILLS).map(([k, s]) => `<button data-diff="${k}" ${on(settings.diff === k)}>${s.name}</button>`).join('')}</div></section>`}
  <div class="actions"><button class="play" data-do="play" ${loading ? 'disabled' : ''}>${loading ? 'Carregando…' : mode.train ? 'Treinar' : mode.practice ? 'Entrar no mapa' : big ? 'Jogar com bots' : 'Jogar contra o bot'}</button><div class="online">${mode.train ? '' : `<button class="ghost" data-do="host">Criar sala ${vs}</button>`}<button class="ghost" data-do="join">Entrar em uma sala</button></div></div>
  ${trouble ? `<p class="err" role="alert">${trouble}</p>` : ''}<p class="note">Precisa de teclado e mouse. ${mode.train ? 'Os painéis de ajuste ficam na parede atrás de você.' : mode.practice ? `${hot1('noclip')} liga o noclip: ${wasd()} seguem a mira, ${hot1('jump')} sobe, ${hot1('crouch')} desce e ${hot1('walk')} vai devagar. O placar (${hot1('score')}) adiciona bots.` : big ? `Na sala, seus amigos entram quando quiserem e bots completam as vagas. Durante a partida, o placar (${hot1('score')}) adiciona bots, troca de equipe e reinicia.` : 'A sala usa o modo, o mapa e a compra escolhidos acima.'}</p>`;
}
menu.addEventListener('click', (ev) => {
  const b = (ev.target as HTMLElement).closest('button'); if (!b) return; sound.unlock(); sound.click('ui'); const d = b.dataset;
  if (d.do === 'play') { void play(); return; }
  if (d.do === 'settings') { panel('settings'); return; } if (d.do === 'host') { void host(); return; } if (d.do === 'join') { panel('join'); return; }
  if (d.n || d.r) { const k = pre(); if (d.r) settings[`${k}R`] = +d.r; else { const q = `${k}${d.n![0] as 'A' | 'B'}` as const; settings[q] = int(settings[q] + (d.n![1] === '+' ? 1 : -1), 1, MAX_TEAM); } save(); drawMenu(); const f = document.querySelector<HTMLButtonElement>(d.r ? `[data-r="${d.r}"]` : `[data-n="${d.n}"]`); (f?.disabled ? f.parentElement!.querySelector<HTMLButtonElement>('button:not(:disabled)') : f)?.focus(); return; }
  const sel = d.mode ? `[data-mode=${d.mode}]` : d.map ? `[data-map=${d.map}]` : d.eco !== undefined ? `[data-eco="${d.eco}"]` : `[data-diff=${d.diff}]`;
  if (d.mode) settings.mode = d.mode; if (d.map) settings.map = d.map; fixMap(); if (d.diff) settings.diff = d.diff; if (d.eco !== undefined) { if (settings.mode === 'bomba') settings.boEco = !!d.eco; else settings.economy = !!d.eco; }
  save(); drawMenu(); $(sel).focus(); void showcase();
});

/** Partida rodando neste navegador, com as escolhas do menu. */
const local = (o: { guest?: { name: string; wire: Wire }; room?: boolean } = {}): LocalSession => new LocalSession(getMap(settings.map), settings.mode as ModeId, { name: cleanName(settings.name), economy: economy(), diff: settings.diff as Difficulty, ...setup(), ...o });
/** Os bots vêm num pacote separado; na primeira vez ele pode ainda estar baixando. */
async function play(): Promise<void> {
  if (loading) return; trouble = '';
  const map = getMap(settings.map), bots = !MODES[settings.mode as ModeId].train && !MODES[settings.mode as ModeId].practice;
  if (bots || map.shell) { loading = true; drawMenu(); try { await prepare(map); if (bots) await loadBots(); await new Promise((r) => setTimeout(r, 30)); } catch { trouble = 'Não deu para baixar o mapa ou os bots. Verifique a internet e tente de novo.'; } loading = false; if (trouble) { drawMenu(); return; } if (game || open) { drawMenu(); return; } }
  start(local());
}

// -------------------------------------------------------------------- salas
let room: { code: string; stop: () => void } | null = null, attempt = 0;
const NET_MSG: Record<NetError, string> = {
  'nao-existe': 'Não existe sala aberta com esse código. Confira as letras com quem criou.', cheia: 'Essa sala já está cheia.',
  rede: 'Não deu para conectar. Verifique a internet; redes com firewall podem bloquear a ligação direta.', versao: 'Vocês estão com versões diferentes do jogo. Os dois precisam recarregar a página.',
};
function endRoom(): void { attempt++; room?.stop(); room = null; }
async function host(): Promise<void> {
  endRoom(); const my = attempt; panel('host'); if (total() > 2) loadBots().catch(() => {});
  try { await prepare(getMap(settings.map)); } catch { if (my === attempt) panel('host', NET_MSG.rede); return; } if (my !== attempt) return;
  // com a partida rodando, perder o servidor de códigos só impede gente nova de entrar
  const fail = (e: NetError) => { if (my !== attempt) return; if (game) { room = null; return; } endRoom(); panel('host', NET_MSG[e]); };
  try {
    const stop = await openRoom(total() === 2 ? 1 : MODES[settings.mode as ModeId].custom ? MAX_TEAM * 2 - 1 : total() - 1, (code) => { if (my === attempt && room && room.code !== code) { room.code = code; if (!game) panel('host'); } }, (w) => { if (my === attempt) welcome(w); else w.close(); }, fail);
    if (my !== attempt) stop(); else room = { code: room?.code ?? '', stop };
  } catch { fail('rede'); }
}
/** Anfitrião: confere a versão do convidado e o põe na partida, começando uma se ainda não houver. */
function welcome(w: Wire): void {
  const duel = total() === 2, back = () => { if (duel) void host(); }, t = setTimeout(() => { w.close(); back(); }, 10000);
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
    let closed = false; const t = setTimeout(() => { w.close(); if (my === attempt) panel('join', NET_MSG.rede, code); }, 10000), stop = (e: NetError) => { closed = true; clearTimeout(t); w.onclose = () => {}; w.close(); if (my === attempt) panel('join', NET_MSG[e], code); };
    w.onclose = () => stop('rede');
    w.onmsg = (s) => {
      const m = unpack<ToGuest>(s); if (!m) return; if (m.t === 'no') { stop(m.why === 'cheia' ? 'cheia' : 'versao'); return; } if (m.t !== 'go') return;
      clearTimeout(t); if (m.v !== NET_VERSION || !MAP_IDS.includes(m.map as never) || !Object.hasOwn(MODES, m.mode) || !m.snap?.you) { stop('versao'); return; }
      const map = getMap(m.map), mode = m.mode as ModeId; let snap = m.snap;
      // enquanto o mapa baixa, responde aos sinais do anfitrião para não ser dado como caído
      w.onmsg = (r) => { const k = unpack<ToGuest>(r); if (k?.t === 'p') w.fast(pack({ t: 'o', s: k.s })); else if (k?.t === 'go' && k.snap?.you) snap = k.snap; };
      prepare(map).then(() => { if (my !== attempt || closed) return; attempt++; start(new GuestSession(map, mode, snap, w)); }, () => stop('rede'));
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
  game?.dispose(); asked = false; stall = -1;
  game = new Game(pipe, s, icons, hudEl, (e) => {
    if (e.k === 'over') setTimeout(() => { if (game?.s === s && s.snap.m.phase === 'over') { document.exitPointerLock(); panel('over'); } }, 1600);
    if (e.k === 'phase' && e.phase === 'post' && open === 'buy') close();
    if (e.k === 'phase' && e.phase === 'freeze' && open === 'over') { asked = false; close(); void lock(); }
  }, apply);
  menu.hidden = true; hudEl.hidden = false; close(); void lock(); (window as unknown as { rixa: Game }).rixa = game;
  if (s.online) { sound.tone('go'); if (!clock) { clock = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),16)'], { type: 'text/javascript' }))); clock.onmessage = () => { if (document.hidden && game?.s.online) { const t = performance.now(); game.pump((t - last) / 1000); last = t; } }; } }
}
function quit(): void { endRoom(); game?.dispose(); game = null; clock?.terminate(); clock = null; hudEl.hidden = true; menu.hidden = false; close(); drawMenu(); if (locked()) document.exitPointerLock(); }
function close(): void { open = ''; pinned = false; overlay.hidden = true; overlay.className = ''; overlay.innerHTML = ''; stopCatch(); if (game) game.paused = game.board = false; }

/** Resumo das teclas para a pausa, com as que a pessoa escolheu. */
const controls = (): [string, string][] => [['Mover', wasd()], ['Andar sem barulho', hot('walk')], ['Agachar', hot('crouch')], ['Pular', hot('jump')], ['Atirar', hot('fire')], ['Luneta, rajada, silenciador', hot('alt')], ['Recarregar', hot('reload')], ['Plantar, desarmar, pegar', hot('use')], ['Trocar arma', [...['slot1', 'slot2', 'slot3', 'slot4', 'last'].filter((k) => keysOf(k).some(Boolean)).map(hot1), ...(keysOf('next').some((k) => /^Wheel/.test(k)) ? ['roda'] : [])].join(' ')], ['Arremesso fraco ou médio', `${hot1('alt')} ou os dois`], ['Loja', hot('buy')], ['Largar arma ou C4', hot('drop')], ['Equipar C4', hot('slot5')], ['Chat da partida', hot('chat')], ['Olhar a arma', hot('inspect')], ['Placar e mapa completo', hot('score')], ['Noclip (Practice)', hot('noclip')], ['Granadas', `${hot1('slot4')} passa por todas; ${hot1('he')} explosiva, ${hot1('flash')} luz, ${hot1('smoke')} fumaça, ${hot1('decoy')} chamariz, ${hot1('burn')} fogo`]];
/** O placar com o mouse livre: é aí que os botões de equipe funcionam. */
let pinned = false, boardHtml = '';
const crowd = (g: Game): boolean => g.snap.m.slots[0] + g.snap.m.slots[1] > 2 || g.snap.players.length > 2;
function board(tools = false): string {
  const g = game!, m = g.snap.m, net = !!g.s.online, boss = g.s.online !== 'guest', teams = g.s.mode.custom || g.s.mode.dm, head = `<thead><tr><th>Jogador</th><th>Elim.</th><th>Mortes</th>${net ? '<th>Ping</th>' : ''}</tr></thead>`;
  if (g.train) { const t = g.train; return `<p>${t.kills} eliminações, ${t.heads} na cabeça. ${t.hits} acertos em ${t.shots} tiros.</p>`; }
  const row = (l: typeof g.snap.players) => l.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths).map((p) => `<tr class="${p.id === g.me.id ? 'me' : ''} ${p.alive || !g.s.mode.rounds ? '' : 'out'}"><td>${esc(p.name)}${p.bot ? ' (bot)' : ''}</td><td>${p.kills}</td><td>${p.deaths}</td>${net ? `<td>${p.bot ? '' : p.ping ? `${p.ping} ms` : 'anfitrião'}</td>` : ''}</tr>`).join('');
  const act = (t: number, l: typeof g.snap.players) => (tools && teams && boss ? `<div class="row small"><button class="ghost" data-bot="${t}+" ${l.length >= MAX_TEAM ? 'disabled' : ''}>Adicionar bot</button><button class="ghost" data-bot="${t}-" ${(l.length < 2 && !g.s.mode.practice) || !l.some((p) => p.bot) ? 'disabled' : ''}>Remover bot</button></div>` : '');
  const all = tools ? `<div class="row">${teams ? '<button class="ghost" data-do="team">Trocar de equipe</button>' : ''}${boss ? '<button class="ghost" data-do="restart">Reiniciar partida</button>' : ''}</div>` : '';
  const code = room?.code && g.s.online === 'host' ? `<p>Código da sala: <b>${room.code}</b></p>` : '';
  if (g.s.mode.ffa) {
    // cada um por si: uma lista só; o bot novo ocupa o lado com menos gente
    const n = [0, 1].map((t) => g.snap.players.filter((p) => p.team === t)), few = n[0].length <= n[1].length ? 0 : 1, full = n[1 - few].some((p) => p.bot) && n[1 - few].length > 1 ? 1 - few : few;
    return `${code}<section><table>${head}<tbody>${row([...g.snap.players])}</tbody></table></section>${tools ? `<div class="row small">${boss ? `<button class="ghost" data-bot="${few}+" ${n[few].length >= MAX_TEAM ? 'disabled' : ''}>Adicionar bot</button><button class="ghost" data-bot="${full}-" ${n[full].length < 2 || !n[full].some((p) => p.bot) ? 'disabled' : ''}>Remover bot</button><button class="ghost" data-do="restart">Reiniciar partida</button>` : ''}</div>` : ''}`;
  }
  return `${code}<div class="teams">${[g.me.team, 1 - g.me.team].map((t) => { const l = g.snap.players.filter((p) => p.team === t);
    const club = g.s.mode.bomb && l.length && l.every(p=>p.bot)
      ? Object.keys(PRO_TEAMS).find(name=>l.every(p=>PRO_TEAMS[name].includes(p.name))) : undefined;
    return `<section><h3 class="t${t}"><span>${club ?? TEAM_NAME[t]}${g.s.mode.bomb ? `, ${m.sides[t] ? 'defesa' : 'ataque'}` : ''}</span><span>${m.score[t]}</span></h3><table>${head}<tbody>${row(l)}</tbody></table>${act(t, l)}</section>`; }).join('')}</div>${all}`;
}
const tabHtml = (): string => { const g = game!; return `<div class="panel ${g.train ? '' : 'wide'}" role="dialog" aria-label="Placar"><h2>${g.s.mode.name} em ${g.s.map.name}</h2>${board(pinned)}${g.train ? '' : pinned ? '<button class="play" data-do="resume">Voltar ao jogo</button>' : `<p class="note">O botão direito do mouse libera o cursor para adicionar bots${g.s.mode.ffa ? '' : ', trocar de equipe'} ou reiniciar.</p>`}</div>`; };
/** Solta o mouse sobre o placar. */
function pin(): void { pinned = true; panel('tab'); if (locked()) document.exitPointerLock(); }
const roomLink = (code: string): string => { const u = new URL(location.href); u.hash = ''; u.searchParams.set('sala', code); return u.href; };
/** Imagem do que está na tela agora, para o fundo da prévia da mira. */
function shot(): string {
  const c = document.createElement('canvas'); c.width = 600; c.height = 220; if (game) game.frame(0); else drawShow(performance.now() / 1000, 0);
  const w = canvas.width, k = w / innerWidth, x = game ? w / 2 - 300 * k : w * 0.55; c.getContext('2d')!.drawImage(canvas, x, canvas.height / 2 - 110 * k, 600 * k, 220 * k, 0, 0, 600, 220); return c.toDataURL('image/jpeg', 0.9);
}

function panel(k: Panel, err = '', value = '', busy = false): void {
  if (k !== 'tab') pinned = false; open = k; overlay.hidden = false; overlay.className = k === 'settings' ? 'side' : k === 'tab' ? (settings.mmFull ? 'tab map' : 'tab') : ''; if (game) { game.board = k === 'tab'; if (k !== 'tab' || pinned) game.releaseAll(); game.paused = k === 'pause' || k === 'settings' || pinned; }
  if (k === 'pause') overlay.innerHTML = `<div class="panel" role="dialog" aria-label="Pausa"><h2>${game!.s.online ? 'A partida continua' : 'Pausa'}</h2><button class="play" data-do="resume">Voltar ao jogo</button><div class="row">${game!.train ? '' : '<button class="ghost" data-do="teams">Equipes e bots</button>'}<button class="ghost" data-do="settings">Ajustes</button><button class="ghost" data-do="quit">Sair da partida</button></div>${room?.code ? `<div class="row invite"><span>Sala <b id="code">${room.code}</b></span><button class="ghost" data-do="copy">Copiar código</button><button class="ghost" data-do="link">Copiar link</button></div>` : ''}<div class="keys">${controls().filter(([name]) => game!.s.mode.bomb || !['Equipar C4', 'Chat da partida'].includes(name)).map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('')}</div></div>`;
  else if (k === 'over') {
    const g = game!, m = g.snap.m, t = g.me.team, won = m.winner === t, d = m.winner < 0, gone = !!g.s.closed, foe = m.again.some((i) => i !== g.me.id), big = crowd(g);
    overlay.innerHTML = `<div class="panel wide" role="dialog" aria-label="Fim de partida"><h2>${g.s.mode.ffa ? (d ? 'Empate no primeiro lugar' : m.winner === g.me.id ? `Você venceu com ${g.me.kills} eliminações` : `${esc(g.snap.players.find((p) => p.id === m.winner)?.name ?? '')} venceu. Você ficou em ${[...g.snap.players].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths).findIndex((p) => p.id === g.me.id) + 1}º`) : `${d ? 'Empate' : won ? 'Vitória' : 'Derrota'}, ${m.score[t]} a ${m.score[1 - t]}`}</h2>${board()}<p class="note" role="status">${gone ? 'O adversário saiu da sala. ' : foe && !asked ? 'O adversário quer revanche. ' : ''}Dano causado: ${g.me.damage}. Eliminações na cabeça: ${g.me.hsKills}.</p>${gone ? '' : `<button class="play" data-do="again" ${asked ? 'disabled' : ''}>${asked ? 'Esperando o adversário' : g.s.online && !big ? 'Revanche' : 'Jogar de novo'}</button>`}<button class="ghost" data-do="quit" style="text-align:center">Voltar ao menu</button></div>`;
  } else if (k === 'left') overlay.innerHTML = '<div class="panel" role="alertdialog" aria-label="Conexão perdida"><h2>Conexão perdida</h2><p>O anfitrião saiu ou a internet de um dos dois caiu.</p><button class="play" data-do="quit">Voltar ao menu</button></div>';
  else if (k === 'tab') overlay.innerHTML = boardHtml = tabHtml();
  else if (k === 'buy') shop();
  else if (k === 'settings') overlay.innerHTML = optionsHtml(shot);
  else if (k === 'host') {
    const c = room?.code ?? '', big = total() > 2, sl = setup().slots;
    overlay.innerHTML = `<div class="panel room" role="dialog" aria-label="Sala criada"><h2>Sua sala</h2>${err ? `<p class="err" role="alert">${err}</p><button class="play" data-do="host">Tentar de novo</button>` : c ? `<p>Passe este código. ${big ? 'Seus amigos digitam' : 'Seu adversário digita'} em “Entrar em uma sala”.</p><div class="code" id="code">${c}</div><div class="row"><button class="ghost" data-do="copy">Copiar código</button><button class="ghost" data-do="link">Copiar link</button></div><p role="status">${big ? 'Pode começar agora: quem chegar depois entra no lugar de um bot.' : 'Esperando o adversário.'} Modo ${MODES[settings.mode as ModeId].name}, mapa ${getMap(settings.map).name}${sl && big ? `, ${sl[0]} contra ${sl[1]}` : ''}.</p>${big ? '<button class="play" data-do="begin">Começar a partida</button>' : ''}` : '<p role="status">Criando a sala…</p>'}<button class="ghost" data-do="cancel" style="text-align:center">${err ? 'Voltar' : 'Cancelar'}</button></div>`;
  } else if (k === 'join') {
    overlay.innerHTML = `<form class="panel room" id="join" role="dialog" aria-label="Entrar em uma sala"><h2>Entrar em uma sala</h2><label for="codigo">Código da sala</label><input id="codigo" name="codigo" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABC23" value="${esc(value)}" ${busy ? 'disabled' : ''}><p class="err" role="alert">${err}</p><button class="play" type="submit" ${busy ? 'disabled' : ''}>${busy ? 'Conectando…' : 'Entrar'}</button><button class="ghost" type="button" data-do="cancel" style="text-align:center">Cancelar</button></form>`;
    if (!busy) { const i = $<HTMLInputElement>('#codigo'); i.focus(); i.select(); }
  }
}
const keyOf = (g: Game): string => JSON.stringify([g.me.guns.map((x) => x?.id), g.me.nades, g.me.zeus, g.me.kit, g.me.armor, g.me.helmet, g.me.money, g.snap.shop]);
/** Lado mostrado quando a loja vende as armas dos dois. */
let stall = -1;
function shop(): void {
  const g = game!, p = g.me, free = g.snap.m.free, { sell, side: only } = g.snap.shop, practice = !!g.s.mode.practice; shopKey = keyOf(g); if (stall < 0) stall = g.snap.m.sides[p.team];
  const side = only < 0 ? stall : only;
  const own = (id: string) => p.guns.some((x) => x?.id === id) || (id in p.nades && p.nades[id as 'he'] > 0) || (free && sell.includes(id)) || (id === 'zeus' && p.zeus);
  const item = (i: { id: string; name: string; price: number; blurb: string }, art: string, price = i.price, has = own(i.id)) => `<button class="item ${has ? 'own' : ''}" data-buy="${i.id}" title="${esc(i.name)}. ${esc(i.blurb)}${sell.includes(i.id) ? ' Botão direito devolve.' : ''}" ${free || p.money >= price || has ? '' : 'disabled'}>${art}<span>${esc(i.name)}</span><span>${free && !practice ? '' : '$' + price}</span></button>`;
  const by = (...c: string[]) => WEAPON_LIST.filter((w) => c.includes(w.cls) && sells(side, w.id)).map((w) => item(w, icons[w.id] ? `<img src="${icons[w.id]}" alt="">` : '')).join(''), old = overlay.querySelector('.panel')?.scrollTop ?? 0;
  const gear = GEAR.filter((x) => x.id !== 'kit' || (g.s.mode.bomb && side === 1)).map((x) => { const c = gearPrice(p, x.id); return item(x, GEAR_ICON[x.id], c || x.price, !c); }).join('');
  const tab = (n: number) => `<button data-stall="${n}" class="s${n}" aria-pressed="${side === n}">${SIDE_NAME[n]}</button>`;
  overlay.innerHTML = `<div class="panel buy s${side}" role="dialog" aria-label="Loja ${SIDE_NAME[side]}"><div class="top"><h2>Loja</h2>${only < 0 ? `<div class="stall" role="group" aria-label="Lado">${tab(0)}${tab(1)}</div>` : `<div class="stall"><b class="s${side}">${SIDE_NAME[side]}</b></div>`}<span class="big">${practice ? '$ ∞' : free ? 'Tudo grátis' : '$' + p.money}</span></div><div class="cols"><section><h3>Pistolas</h3>${by('pistol')}</section><section><h3>Pesadas</h3>${by('heavy')}</section><section><h3>SMGs</h3>${by('smg')}</section><section><h3>Rifles</h3>${by('rifle', 'sniper')}</section><section class="tiles"><h3>Equipamento</h3>${gear}${by('taser')}<h3>Granadas</h3>${by('nade')}</section></div><p class="note">${practice ? 'Compre em qualquer lugar, quantas vezes quiser. ' : free ? 'Você já entra com colete e capacete. O que escolher aqui volta sozinho nas próximas rodadas. ' : `Se perder esta rodada, você recebe $${lossPay(g.snap.m.lossStreak[p.team])}. `}B fecha. Botão direito devolve.</p></div>`;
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
  if (d.stall) { stall = +d.stall; shop(); $(`[data-stall="${d.stall}"]`).focus(); return; }
  if (d.buy) { game!.act({ a: 'buy', item: d.buy }); sound.click('buy'); shop(); return; }
  if (b.type === 'submit' && b.form) return; sound.click('ui');
  if (d.tab) { setTab(d.tab); panel('settings'); $(`[data-tab=${d.tab}]`).focus(); return; }
  if (d.knife) { settings.knife = d.knife; save(); game?.act({ a: 'knife', item: d.knife }); panel('settings'); $(`[data-knife=${d.knife}]`).focus(); return; }
  if (d.bind) { catchKey(d.bind); redraw(d.bind); return; }
  if (d.demo) { setDemo(d.demo); overlay.querySelectorAll('[data-demo]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); return; }
  if (d.bot) { game!.act({ a: 'bot', team: +d.bot[0], n: d.bot[1] === '+' ? 1 : -1 }); panel('tab'); const f = $<HTMLButtonElement>(`[data-bot="${d.bot}"]`); (f.disabled ? f.parentElement!.querySelector<HTMLButtonElement>('button:not(:disabled)') : f)?.focus(); return; }
  switch (d.do) {
    case 'teams': pin(); break;
    case 'team': game!.act({ a: 'team' }); panel('tab'); $('[data-do=team]').focus(); break;
    case 'restart': game!.act({ a: 'restart' }); close(); void lock(); break;
    case 'resume': close(); void lock(); break;
    case 'settings': panel('settings'); break;
    case 'rebind': resetBinds(); stopCatch('Teclas padrão de volta.'); lockKeys(); redraw(); break;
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
/** Em tela cheia o navegador entrega ao jogo até atalhos como Ctrl+W. */
function lockKeys(): void { if (document.fullscreenElement) void (navigator as unknown as { keyboard?: { lock(k: string[]): Promise<void> } }).keyboard?.lock(typed()).catch(() => {}); }
/** Refaz a aba Teclas sem perder a rolagem nem o foco. */
function redraw(at = ''): void { const y = overlay.querySelector('.panel')!.scrollTop; panel('settings'); overlay.querySelector('.panel')!.scrollTop = y; if (at) overlay.querySelector<HTMLElement>(`[data-bind="${at}"]`)?.focus({ preventScroll: true }); }
/** Com um campo da aba Teclas esperando, o próximo aperto é dele e de mais ninguém. */
let eat = false;
function grab(code: string, ev: Event): void { ev.preventDefault(); ev.stopImmediatePropagation(); const at = takeKey(code); lockKeys(); redraw(at); }
addEventListener('keydown', (ev) => { if (open === 'settings' && catching()) { if (ev.repeat) { ev.preventDefault(); ev.stopImmediatePropagation(); } else grab(ev.code || 'Escape', ev); } }, true);
addEventListener('mousedown', (ev) => {
  eat = false; if (open !== 'settings' || !catching()) return;
  // o esquerdo só vale em cima do próprio campo; fora dele, desiste e deixa o clique seguir
  if (ev.button === 0 && (ev.target as HTMLElement).closest('[data-bind]')?.getAttribute('aria-pressed') !== 'true') { stopCatch(); return; }
  eat = true; grab('Mouse' + ev.button, ev);
}, true);
for (const k of ['mouseup', 'click', 'auxclick', 'contextmenu']) addEventListener(k, (ev) => { if (eat) { ev.preventDefault(); ev.stopImmediatePropagation(); if (k === 'click') eat = false; } }, true);
addEventListener('wheel', (ev) => { if (open === 'settings' && catching() && ev.deltaY) grab(ev.deltaY > 0 ? 'WheelDown' : 'WheelUp', ev); }, { capture: true, passive: false });
// arrastar a escala de resolução recria os buffers: só aplica ao soltar
const HEAVY = ['scale'];
overlay.addEventListener('input', (ev) => {
  const t = ev.target as HTMLInputElement;
  if ('full' in t.dataset) { void (t.checked ? document.documentElement.requestFullscreen().then(lockKeys) : document.exitFullscreen()).catch(() => { t.checked = !!document.fullscreenElement; }); return; }
  const k = readInput(t); if (!k) return; if (!HEAVY.includes(k)) apply(k); const p = overlay.querySelector<HTMLSelectElement>('#s-preset');
  if (k === 'preset' || (p && p.value !== settings.preset)) { const y = overlay.querySelector('.panel')!.scrollTop; panel('settings'); overlay.querySelector('.panel')!.scrollTop = y; document.getElementById('s-' + k)?.focus(); }
});
overlay.addEventListener('change', (ev) => { const k = (ev.target as HTMLElement).dataset.k; if (k && HEAVY.includes(k)) apply(k); });

const chat = document.createElement('input');
chat.id='matchChat'; chat.hidden=true; chat.maxLength=120;
chat.placeholder='Todos  ·  Enter envia  /  Esc cancela';
document.body.append(chat);
chat.onblur=()=>{ chat.hidden=true; chat.value=''; };
addEventListener('keydown', (ev) => {
  if (!chat.hidden) {
    if (ev.code==='Enter' || ev.code==='Escape') {
      ev.preventDefault();
      if (ev.code==='Enter' && chat.value.trim()) game?.act({a:'chat',text:chat.value});
      chat.blur();
    }
    return;
  }
  const a = actionOf(ev.code);
  if (game?.s.mode.bomb && !open && a === 'chat' && !ev.repeat) { ev.preventDefault(); talk(); return; }
  if (!game) { if (ev.code === 'Escape' && open) { endRoom(); close(); drawMenu(); } return; }
  if (open === 'settings') { if (ev.code === 'Escape') panel('pause'); return; } if (open === 'pause' || open === 'over' || open === 'left') return;
  if (((a || ['Tab', 'Space', 'ControlLeft', 'Enter'].includes(ev.code)) && !(pinned && a !== 'score')) || ev.ctrlKey) ev.preventDefault();
  if (open === 'tab' && pinned) { if (ev.repeat) return; if (ev.code === 'Escape') panel('pause'); else if (a === 'score') { close(); void lock(); } return; }
  if (ev.code === 'Escape' && open === 'buy') { close(); void lock(); return; }
  if (!ev.repeat) press(ev.code);
});
function talk(): void { game!.releaseAll(); chat.hidden = false; chat.focus(); }
/** Aperto de tecla, botão ou roda durante a partida. */
function press(code: string, once = false): void {
  const g = game!, a = actionOf(code);
  if (a === 'score') { if (!open && !once) panel('tab'); }
  else if (a === 'buy') { if (open === 'buy') { close(); void lock(); } else if (g.snap.shop.open) { panel('buy'); document.exitPointerLock(); } }
  else if (a === 'chat') { if (g.s.mode.bomb && !open) talk(); }
  else g.input(code, true, once);
}
function release(code: string): void { if (actionOf(code) === 'score' && open === 'tab' && !pinned) close(); game?.input(code, false); }
addEventListener('keyup', (ev) => release(ev.code));
document.addEventListener('mousemove', (ev) => { if (game && locked()) game.look(ev.movementX, ev.movementY); });
document.addEventListener('mousedown', (ev) => { if (game && locked()) { ev.preventDefault(); if (!chat.hidden) return; if (open === 'tab' && ev.button === 2 && !game.train) pin(); else press('Mouse' + ev.button); } });
document.addEventListener('mouseup', (ev) => { if (game && locked()) ev.preventDefault(); release('Mouse' + ev.button); });
canvas.addEventListener('contextmenu', (ev) => ev.preventDefault()); addEventListener('wheel', (ev) => { if (game && locked() && chat.hidden && ev.deltaY) press(ev.deltaY > 0 ? 'WheelDown' : 'WheelUp', true); }, { passive: true });
document.addEventListener('pointerlockchange', () => { if (!game) return; if (locked()) { if (open === 'pause' || pinned) close(); } else if (!open || (open === 'tab' && !pinned)) panel('pause'); }); addEventListener('blur', () => { game?.releaseAll(); if (game && !open) panel('pause'); });
// sair da aba com Ctrl+W no meio de uma agachada pede confirmação
addEventListener('beforeunload', (ev) => { if (game && game.snap.m.phase !== 'over') ev.preventDefault(); });
addEventListener('pagehide', () => { game?.s.leave(); });

drawMenu(); void showcase(); setTimeout(warmGloves, 500); setTimeout(() => { loadBots().catch(() => {}); }, 1500); void document.fonts.ready.then(() => { for (const id of MAP_IDS) thumbs[id] = drawPlan(getMap(id), 240, 180).canvas.toDataURL(); if (!game) drawMenu(); });
const invite = readCode(location.search.includes('sala=') ? location.href : ''); if (invite) panel('join', '', invite);

let last = performance.now(), due = 0, seen = '', boardAt = 0;
pipe.renderer.setAnimationLoop((t) => {
  if ((!game || open) && !chat.hidden) chat.blur();
  const gap = settings.fpsMax ? 1000 / settings.fpsMax : 0; if (gap && t < due - 1) return; due = Math.max(due + gap, t);
  const dt = Math.max(0, (t - last) / 1000); last = Math.max(last, t);
  if (open === 'settings') drawPreview();
  if (!game) { drawShow(t / 1000, Math.min(dt, 0.1)); return; }
  game.frame(dt);
  if (open === 'buy' && shopKey !== keyOf(game)) shop();
  if (open === 'tab' && t > boardAt) { boardAt = t + 250; const h = tabHtml(); if (h !== boardHtml && !overlay.querySelector('button:active')) { const f = (document.activeElement as HTMLElement | null)?.dataset, y = overlay.querySelector('.panel')!.scrollTop; overlay.innerHTML = boardHtml = h; overlay.querySelector('.panel')!.scrollTop = y; if (pinned && f) overlay.querySelector<HTMLElement>(f.bot ? `[data-bot="${f.bot}"]` : `[data-do="${f.do}"]`)?.focus(); } }
  const state = `${game.s.closed}${game.snap.m.again.length}`; if (state !== seen) { seen = state; if (open === 'over') panel('over'); }
  if (game.s.online === 'guest' && game.s.closed === 'caiu' && game.snap.m.phase !== 'over' && open !== 'left') { document.exitPointerLock(); panel('left'); }
});
