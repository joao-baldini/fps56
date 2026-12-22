import type { Game } from '../game.ts';
import { settings, type Settings } from '../settings.ts';
import { drawPlan } from './radar.ts';
import { C4_SLOT, activeGun, activeId, activeWeapon, inaccuracy } from '../../shared/player.ts';
import { GUN_LADDER, NADES, WEAPONS } from '../../shared/weapons.ts';
import type { GameEvent, Report } from '../../shared/protocol.ts';
import { TEAM_NAME } from '../render/character.ts';
import { killIcon } from './killicons.ts';
import { angDiff, anglesTo, type Vec3 } from '../../shared/math.ts';

export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const $ = (h: string): HTMLElement => { const d = document.createElement('div'); d.innerHTML = h; return d.firstElementChild as HTMLElement; };

const CROSS = '<i></i>'.repeat(5);
/** Desenha a mira dentro de `el`; o jogo e a prévia dos ajustes usam esta mesma função. `open` é a abertura extra em pixels. */
export function drawCross(el: HTMLElement, s: Settings, open = 0): void {
  if (el.children.length !== 5) el.innerHTML = CROSS;
  const g = Math.round(s.crossGap + open), t = s.crossThick, L = s.crossSize, h = t / 2, o = s.crossOutline, dot = s.crossDot ? t : 0;
  [[-g - L, -h, L, t], [g, -h, L, t], [-h, -g - L, s.crossT ? 0 : t, L], [-h, g, t, L], [-h, -h, dot, dot]].forEach(([x, y, a, b], k) => {
    (el.children[k] as HTMLElement).style.cssText = `left:${x}px;top:${y}px;width:${a}px;height:${b}px;background:${s.crossColor};opacity:${s.crossAlpha / 100};box-shadow:${o ? `0 0 0 ${o}px rgba(0,0,0,.75)` : 'none'}${a && b ? '' : ';display:none'}`;
  });
}
/** Abertura em pixels para uma imprecisão (rad) num campo de visão vertical (graus). */
export const crossOpen = (inac: number, fov: number, height: number): number => Math.min(70, (Math.tan(inac) / Math.tan((fov * Math.PI) / 360)) * height * 0.5);

export class Hud {
  private el: Record<string, HTMLElement> = {};
  private last = new Map<string, string>();
  private g: CanvasRenderingContext2D;
  private plan: ReturnType<typeof drawPlan>;
  private hit = 0; private hurt = 0; private white = 0; private hold = 0; private fade = 0.2; private msgT = 0; private from: Vec3 | null = null; private spots = new Map<number, { pos: Vec3; t: number }>(); private fpsN = 0; private fpsT = 0;
  private game: Game;
  constructor(game: Game, root: HTMLElement) {
    this.game = game; root.innerHTML = '';
    const add = (n: string, h: string) => { this.el[n] = $(h); root.append(this.el[n]); };
    add('scope', '<div class="scope" hidden></div>'); add('optic', '<div class="optic" hidden><i></i></div>'); add('hurt', '<div class="hurt"></div>'); add('dir', '<div class="dir"></div>'); add('cross', `<div class="cross">${CROSS}</div>`); add('hitm', '<div class="hitm"></div>'); add('white', '<div class="white"></div>');
    add('score', '<div class="score plate"></div>'); add('radar', '<canvas class="radar" width="380" height="380"></canvas>'); add('money', '<div class="money plate"></div>'); add('vit', '<div class="vit plate"></div>'); add('ammo', '<div class="ammo plate"></div>'); add('inv', '<div class="inv"></div>'); add('feed', '<div class="feed"></div>'); add('place', '<div class="place"></div>'); add('log', '<div class="log" role="log"></div>'); add('msg', '<div class="msg" role="status"></div>'); add('hint', '<div class="hint plate" hidden></div>'); add('who', '<div class="who"></div>'); add('fps', '<div class="fps"></div>');
    if (game.s.mode.bomb) {
      this.el.score.className='score matchScore';
      this.el.feed.classList.add('matchFeed');
    }
    this.g = (this.el.radar as HTMLCanvasElement).getContext('2d')!; this.plan = drawPlan(game.s.map, 380, 380);
  }
  private set(n: string, h: string): void { if (this.last.get(n) !== h) { this.last.set(n, h); this.el[n].innerHTML = h; } }
  say(t: string, sub = '', secs = 3): void { this.set('msg', `<div class="big">${esc(t)}</div><p>${esc(sub)}</p>`); this.msgT = secs; }

  event(e: GameEvent): void {
    const G = this.game, me = G.me.id, name = (id: number) => esc(G.snap.players.find((p) => p.id === id)?.name ?? '');
    if (e.k === 'hit') { if (e.a === me && e.v !== me) { this.hit = 0.22; this.el.hitm.style.color = e.hs ? '#ffd21f' : '#fff'; } if (e.v === me) { this.hurt = Math.min(1, 0.35 + e.dmg / 70); this.from = G.snap.players.find((p) => p.id === e.a)?.pos ?? e.pos; } }
    else if (e.k === 'kill') {
      const t = (id:number) => {
        const team=G.snap.players.find(q=>q.id===id)?.team ?? 0;
        return G.s.mode.bomb ? G.snap.m.sides[team] : team;
      }, by = G.snap.players.find((p) => p.id === e.a), on = (k: 'blind' | 'air' | 'noscope' | 'smoke' | 'wall' | 'hs') => (e[k] ? killIcon(k) : ''), pic = e.w === 'knife' ? this.pic(by?.knife ?? '') : G.icons[e.w];
      const d = $(`<div class="plate ${e.a === me && e.v !== me ? 'mine' : e.v===me ? 'fallen' : ''}">${on('blind')}${e.a >= 0 && e.a !== e.v ? `<span class="c${t(e.a)}">${name(e.a)}</span>` : ''}${on('air')}${pic ? `<img src="${pic}" alt="${esc(WEAPONS[e.w].name)}">` : killIcon('fall')}${on('noscope')}${on('smoke')}${on('wall')}${on('hs')}<span class="c${t(e.v)}">${name(e.v)}</span></div>`); this.el.feed.append(d); while (this.el.feed.children.length > 6) this.el.feed.firstElementChild!.remove(); setTimeout(() => d.remove(), 6000);
      if (e.a === me && e.v !== me) this.hit = 0.4;
    } else if (e.k === 'flash') { this.hold = Math.max(this.hold, e.hold); this.fade = Math.max(this.fade, e.fade); this.white = Math.max(this.white, e.power); }
    else if (e.k === 'phase') { if (e.phase === 'live') this.say('Valendo!', '', 1.2); else if (e.phase === 'freeze') this.say(G.s.mode.rounds ? `Rodada ${e.round}` : 'Prepare-se', G.s.mode.ladder ? '' : 'B abre a loja.', 3); }
    else if (e.k === 'chat') this.line('<b>[Todos] ' + name(e.p) + '</b> ' + esc(e.text));
    else if (e.k === 'radio') this.line(`<b class="c${G.me.team}">${name(e.p)}</b> ${esc(e.text)}`);
    else if (e.k === 'left') this.line(`${esc(e.name)} saiu da partida`); else if (e.k === 'team') this.line(`${name(e.p)} passou para a equipe <b class="c${e.team}">${TEAM_NAME[e.team]}</b>`); else if (e.k === 'restart') this.line('Partida reiniciada');
    else if (e.k === 'half') this.say('Troca de lado', G.snap.m.free ? '' : 'O dinheiro volta para $800', 4);
    else if (e.k === 'round') { const won = e.winner === G.me.team, why = { elim: 'Eliminação', time: 'Tempo esgotado', boom: 'A bomba explodiu', defuse: 'Bomba desarmada', draw: 'Empate em vida', left: '', target: '' }[e.reason]; this.say(e.winner < 0 ? 'Rodada empatada' : won ? 'Rodada vencida' : 'Rodada perdida', `${why}. ${this.report(e.report)}${G.snap.m.free ? '' : ` +$${e.money}`}`, 5); }
    else if (e.k === 'planted') this.say(`Bomba plantada no ${e.site}`, '', 3); else if (e.k === 'level' && e.p === me) this.say(WEAPONS[GUN_LADDER[Math.min(GUN_LADDER.length - 1, e.level)]].name, `Nível ${Math.min(GUN_LADDER.length, e.level + 1)} de ${GUN_LADDER.length}`, 1.6);
    else if (e.k === 'shot' && e.p !== me && !e.quiet && G.snap.players.some((q) => q.id === e.p && q.team !== G.me.team)) this.spots.set(e.p, { pos: e.o, t: 1.5 });
  }
  private line(h: string): void { const d = $(`<div class="plate">${h}</div>`); this.el.log.append(d); while (this.el.log.children.length > 5) this.el.log.firstElementChild!.remove(); setTimeout(() => d.remove(), 7000); }
  /** Foto da faca escolhida, ou da padrão enquanto as outras não carregam. */
  private pic(knife: string): string { return this.game.icons[`knife:${knife}`] ?? this.game.icons.knife; }
  private report(r: Report[]): string { const me = this.game.me.id, a = r.find((x) => x.a === me), b = r.find((x) => x.v === me); return `Dano causado: ${a?.dmg ?? 0}. Dano sofrido: ${b?.dmg ?? 0}.`; }

  update(dt: number): void {
    const G = this.game, p = G.me, m = G.snap.m, w = activeWeapon(p), gun = activeGun(p), planted = m.bomb.state === 'planted', left = Math.max(0, (planted ? m.bomb.end : m.phaseEnd) - m.time), foe = 1 - p.team;
    const clock = m.phase === 'over' || m.phase === 'wait' ? '–' : `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
    const up = (t: number) => { const l = G.snap.players.filter((q) => q.team === t); return G.s.mode.rounds && G.snap.players.length > 2 ? `<small>${l.filter((q) => q.alive).length} de ${l.length}</small>` : ''; }, wait = m.phase === 'wait';
    const tr = G.train, pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–');
    if (tr) this.set('score', `<div class="big t0">${tr.kills}</div><div class="t ${tr.until && tr.until - m.time < 10 ? 'low' : ''}">${tr.until ? Math.ceil(tr.until - m.time) : 'Treino'}<small>${tr.until ? 'segundos' : settings.trBest ? `recorde ${settings.trBest}` : 'eliminações'}</small></div><div class="stat"><b>${pct(tr.hits, tr.shots)}</b> acerto<br><b>${pct(tr.heads, tr.kills)}</b> cabeça</div>`);
    else if (G.s.mode.practice) this.set('score', `<div></div><div class="t">Practice<small>N: noclip ${p.noclip ? 'ligado' : 'desligado'}</small></div><div></div>`);
    else if (G.s.mode.bomb) {
      const wing = (side:number) => {
        const team = m.sides.indexOf(side), roster = G.snap.players.filter(q=>q.team===team);
        const cards = roster.map(q=>{
          const initials=esc(Array.from(q.name.trim()).slice(0,2).join('').toUpperCase());
          return '<span class="portrait'+(q.alive?'':' dead')+(q.id===p.id?' self':'')+'">'+
            (q.alive?initials:'†')+(q.bomb && q.team===p.team?'<em>C4</em>':'')+'</span>';
        }).join('');
        return '<div class="wing '+(side?'defenders':'attackers')+'"><b>'+m.score[team]+'</b>'+
          '<div class="roster">'+cards+'</div><small>'+(side?'CT':'TR')+' · '+roster.filter(q=>q.alive).length+' vivos</small></div>';
      };
      const label=planted?'C4 · '+esc(m.bomb.site):wait?'Aguardando':m.phase==='freeze'?'Compra':'R '+m.round;
      this.set('score',wing(1)+'<div class="clock'+(planted || left<=10?' urgent':'')+'">'+clock+
        '<small>'+label+'</small></div>'+wing(0));
    }
    else this.set('score', `<div class="big t${p.team}">${m.score[p.team]}${up(p.team)}</div><div class="t ${!wait && (left < 10 || planted) ? 'low' : ''}">${clock}<small>${planted ? 'bomba' : wait ? 'esperando' : m.phase === 'freeze' ? 'compra' : `até ${m.target}`}</small></div><div class="big t${foe}">${m.score[foe]}${up(foe)}</div>`);
    this.el.money.hidden = !G.s.mode.practice && (m.free || !G.s.mode.rounds); this.set('money', G.s.mode.practice ? '$ ∞' : `$${p.money}`);
    this.set('vit', `<span><span class="big ${p.hp < 30 ? 'low' : ''}">${p.hp}</span> <small>vida</small></span><span><span class="big">${p.armor}</span> <small>colete${p.helmet ? ' + capacete' : ''}</small></span>`);
    this.set('ammo', `<small>${esc(w.name)}${p.reloadEnd ? ', recarregando' : gun?.alt ? (w.alt === 'burst' ? ', rajada' : ', sem silenciador') : ''}</small><br>${gun ? `<span class="big">${G.s.mode.practice ? '∞' : gun.mag}</span>${G.s.mode.practice ? '' : ` <span class="res">/ ${G.s.mode.rounds ? gun.res : '∞'}</span>`}` : w.cls === 'nade' && p.nade ? `<span class="big">${G.s.mode.practice ? '∞' : p.nades[p.nade]}</span>` : p.slot === 5 ? '<span class="big">1</span>' : '<span class="big">–</span>'}`);
    const id = activeId(p), it = (k: string, i: string, on: boolean, n = 1) => `<div class="plate ${on ? 'on' : ''}">${n > 1 ? n + '×' : ''}<img src="${i === 'knife' ? this.pic(p.knife) : G.icons[i]}" alt="${esc(WEAPONS[i]?.name ?? 'Bomba')}"> ${k}</div>`;
    this.set('inv', (p.guns[0] ? it('1', p.guns[0].id, p.slot === 1) : '') + (p.guns[1] ? it('2', p.guns[1].id, p.slot === 2) : '') + it('3', 'knife', p.slot === 3) + (p.zeus ? it('3', 'zeus', p.slot === 5) : '') + NADES.filter((n) => p.nades[n]).map((n) => it('4', n, id === n, p.nades[n])).join('') + (p.bomb ? it('5', 'c4', p.slot === C4_SLOT) : ''));
    let hint = ''; const act = m.act;
    const by = act && G.snap.players.find((q) => q.id === act.pid);
    if (act && by?.team === p.team) hint = `${act.type === 'plant' ? 'Plantando' : 'Desarmando'}${act.pid === p.id ? '' : `: ${esc(by.name)}`}<div class="bar"><i style="width:${Math.round(((m.time - act.start) / (act.end - act.start)) * 100)}%"></i></div>`;
    else if (p.alive && p.bomb && m.phase === 'live' && G.s.siteAt(p.pos)) hint = p.slot === C4_SLOT ? 'Segure o botão esquerdo ou E para plantar' : 'Segure E para plantar'; else if (p.alive && planted && m.sides[p.team] === 1 && Math.hypot(p.pos.x - m.bomb.pos.x, p.pos.z - m.bomb.pos.z) < 1.7) hint = 'Segure E para desarmar';
    else { const d = p.alive && G.s.mode.rounds && G.snap.drops.find((q) => q.gun && Math.hypot(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < 1.5); if (d && d.gun) hint = `E pega ${esc(WEAPONS[d.gun.id].name)}`; }
    if (!hint && wait) hint = 'Esperando jogadores. Abra o placar com Tab para adicionar bots.'; const seen = !p.alive && G.snap.players.find((q) => q.id === G.watch); if (!hint && seen) hint = `Assistindo ${esc(seen.name)}. Clique para trocar.`;
    this.el.hint.hidden = !hint; if (hint) this.set('hint', hint);

    let zone = '', area = Infinity; for (const z of G.s.map.places ?? []) { const a = (z.x1 - z.x0) * (z.z1 - z.z0), q = G.focus; if (a < area && q.x > z.x0 && q.x < z.x1 && q.z > z.z0 && q.z < z.z1) { area = a; zone = z.name; } } this.set('place', zone);
    this.set('who', G.aim ? `<span class="c${G.aim.team}">${esc(G.aim.name)}</span>` : '');
    this.msgT -= dt; this.el.msg.hidden = this.msgT <= 0; this.hit -= dt; this.el.hitm.style.opacity = String(Math.max(0, Math.min(1, this.hit * 6))); this.hurt = Math.max(0, this.hurt - dt * 1.8); this.el.hurt.style.opacity = String(this.hurt * 0.8);
    if (this.hold > 0) this.hold -= dt; else { this.white = Math.max(0, this.white - dt / this.fade); if (!this.white) this.fade = 0.2; } this.el.white.style.opacity = String(this.white ** 1.3);
    if (this.from) { this.el.dir.style.opacity = String(Math.min(1, this.hurt * 2)); this.el.dir.style.transform = `rotate(${-angDiff(anglesTo(p.pos, this.from).yaw, G.yaw)}rad)`; }
    const full = p.alive && w.scope === 'full' && p.zoom > 0; this.el.scope.hidden = !full; const optic = p.alive && w.scope === 'optic' && p.zoom > 0; this.el.optic.hidden = !optic; this.el.cross.hidden = !p.alive || full || optic || w.scope === 'full' || m.phase === 'over'; this.crosshair(p.alive ? inaccuracy(p) + w.spread / 1000 : 0);
    this.radar(dt); this.fpsN++; this.fpsT += dt; if (this.fpsT > 0.5) { this.set('fps', `${settings.showFps ? `${Math.round(this.fpsN / this.fpsT)} fps` : ''}${G.s.online ? ` ${G.snap.players.find((q) => q.ping)?.ping ?? 0} ms` : ''}`); this.fpsN = this.fpsT = 0; }
  }
  private crosshair(inac: number): void {
    drawCross(this.el.cross, settings, settings.crossDyn ? crossOpen(inac, this.game.cam.fov, innerHeight) : 0);
  }
  private radar(dt: number): void {
    const G = this.game, g = this.g, p = G.me, { canvas, to, k } = this.plan, [x, y] = to(G.focus.x, G.focus.z), z = 10.5 / k; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 380, 380); g.translate(190, 190); g.rotate(G.yaw); g.scale(z, z); g.translate(-x, -y); g.drawImage(canvas, 0, 0);
    const dot = (v: Vec3, c: string, r: number) => { const [a, b] = to(v.x, v.z); g.fillStyle = c; g.beginPath(); g.arc(a, b, r / z, 0, 7); g.fill(); };
    for (const q of G.snap.players) { if (!q.alive) this.spots.delete(q.id); else if (q.id !== p.id && q.team === p.team) dot(q.pos, '#3f8fd0', 8); else if (G.seen.has(q.id)) this.spots.set(q.id, { pos: q.pos, t: 0.6 }); }
    for (const [i, s] of this.spots) { s.t -= dt; if (s.t > 0) dot(s.pos, '#d5392a', 9); else this.spots.delete(i); }
    if (G.snap.m.bomb.state === 'planted' || (G.snap.m.bomb.state === 'dropped' && G.snap.m.sides[p.team] === 0)) dot(G.snap.m.bomb.pos, '#ffd21f', 8);
    g.setTransform(1, 0, 0, 1, 190, 190); g.fillStyle = '#fff'; g.strokeStyle = '#161a1d'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -14); g.lineTo(10, 11); g.lineTo(0, 5); g.lineTo(-10, 11); g.closePath(); g.stroke(); g.fill();
  }
}
