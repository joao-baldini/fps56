import type { Game } from '../game.ts';
import { settings } from '../settings.ts';
import { drawPlan } from './radar.ts';
import { activeGun, activeId, activeWeapon, inaccuracy } from '../../shared/player.ts';
import { GUN_LADDER, NADES, WEAPONS } from '../../shared/weapons.ts';
import type { GameEvent, Report } from '../../shared/protocol.ts';
import { angDiff, anglesTo, type Vec3 } from '../../shared/math.ts';

export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const $ = (h: string): HTMLElement => { const d = document.createElement('div'); d.innerHTML = h; return d.firstElementChild as HTMLElement; };

export class Hud {
  private el: Record<string, HTMLElement> = {};
  private last = new Map<string, string>();
  private g: CanvasRenderingContext2D;
  private plan: ReturnType<typeof drawPlan>;
  private hit = 0; private hurt = 0; private white = 0; private whiteMax = 1; private msgT = 0; private from: Vec3 | null = null; private spotT = 0; private spot: Vec3 | null = null; private fpsN = 0; private fpsT = 0;
  private game: Game;
  constructor(game: Game, root: HTMLElement) {
    this.game = game; root.innerHTML = '';
    const add = (n: string, h: string) => { this.el[n] = $(h); root.append(this.el[n]); };
    add('scope', '<div class="scope" hidden></div>'); add('hurt', '<div class="hurt"></div>'); add('dir', '<div class="dir"></div>'); add('cross', `<div class="cross">${'<i></i>'.repeat(5)}</div>`); add('hitm', '<div class="hitm"></div>'); add('white', '<div class="white"></div>');
    add('score', '<div class="score plate"></div>'); add('radar', '<canvas class="radar" width="380" height="380"></canvas>'); add('money', '<div class="money plate"></div>'); add('vit', '<div class="vit plate"></div>'); add('ammo', '<div class="ammo plate"></div>'); add('inv', '<div class="inv"></div>'); add('feed', '<div class="feed"></div>'); add('msg', '<div class="msg" role="status"></div>'); add('hint', '<div class="hint plate" hidden></div>'); add('fps', '<div class="fps"></div>');
    this.g = (this.el.radar as HTMLCanvasElement).getContext('2d')!; this.plan = drawPlan(game.map, 380, 380);
  }
  private set(n: string, h: string): void { if (this.last.get(n) !== h) { this.last.set(n, h); this.el[n].innerHTML = h; } }
  say(t: string, sub = '', secs = 3): void { this.set('msg', `<div class="big">${esc(t)}</div><p>${esc(sub)}</p>`); this.msgT = secs; }

  event(e: GameEvent): void {
    const G = this.game, me = G.me.id, name = (id: number) => esc(G.snap.players.find((p) => p.id === id)?.name ?? '');
    if (e.k === 'hit') { if (e.a === me && e.v !== me) { this.hit = 0.22; this.el.hitm.style.color = e.hs ? '#ffd21f' : '#fff'; } if (e.v === me) { this.hurt = Math.min(1, 0.35 + e.dmg / 70); this.from = G.snap.players.find((p) => p.id === e.a)?.pos ?? e.pos; } }
    else if (e.k === 'kill') {
      const t = (id: number) => G.snap.players.find((p) => p.id === id)?.team ?? 0, tags = [e.hs && 'cabeça', e.wall && 'pela parede', e.smoke && 'na fumaça', e.blind && 'cego', e.noscope && 'sem luneta', e.air && 'no ar'].filter(Boolean).join(', ');
      const d = $(`<div class="plate">${e.a >= 0 && e.a !== e.v ? `<span class="c${t(e.a)}">${name(e.a)}</span>` : ''}${G.icons[e.w] ? `<img src="${G.icons[e.w]}" alt="${esc(WEAPONS[e.w].name)}">` : '<span>caiu</span>'}${tags ? `<small>${tags}</small>` : ''}<span class="c${t(e.v)}">${name(e.v)}</span></div>`); this.el.feed.prepend(d); setTimeout(() => d.remove(), 6000);
      if (e.a === me && e.v !== me) this.hit = 0.4;
    } else if (e.k === 'flash') { this.white = Math.max(this.white, e.amount); this.whiteMax = this.white; }
    else if (e.k === 'phase') { if (e.phase === 'live') this.say('Valendo!', '', 1.2); else if (e.phase === 'freeze') this.say(G.match.mode.rounds ? `Rodada ${e.round}` : 'Prepare-se', G.match.mode.economy ? 'B abre a loja. Enter começa logo.' : '', 4); }
    else if (e.k === 'half') this.say('Troca de lado', 'O dinheiro volta para $800', 4);
    else if (e.k === 'round') { const won = e.winner === G.me.team, why = { elim: 'Eliminação', time: 'Tempo esgotado', boom: 'A bomba explodiu', defuse: 'Bomba desarmada', draw: 'Empate em vida', left: '', target: '' }[e.reason]; this.say(e.winner < 0 ? 'Rodada empatada' : won ? 'Rodada vencida' : 'Rodada perdida', `${why}. ${this.report(e.report)} +$${e.money}`, 5); }
    else if (e.k === 'planted') this.say(`Bomba plantada no ${e.site}`, '', 3); else if (e.k === 'level' && e.p === me) this.say(WEAPONS[GUN_LADDER[Math.min(14, e.level)]].name, `Nível ${Math.min(15, e.level + 1)} de 15`, 1.6);
    else if (e.k === 'shot' && e.p !== me && !WEAPONS[e.w].silenced) { this.spot = e.o; this.spotT = 1.5; }
  }
  private report(r: Report[]): string { const me = this.game.me.id, a = r.find((x) => x.a === me), b = r.find((x) => x.v === me); return `Dano causado: ${a?.dmg ?? 0}. Dano sofrido: ${b?.dmg ?? 0}.`; }

  update(dt: number): void {
    const G = this.game, p = G.me, m = G.snap.m, w = activeWeapon(p), gun = activeGun(p), planted = m.bomb.state === 'planted', left = Math.max(0, (planted ? m.bomb.end : m.phaseEnd) - m.time), foe = 1 - p.team;
    const clock = m.phase === 'over' ? '' : `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
    this.set('score', `<div class="big t${p.team}">${m.score[p.team]}</div><div class="t ${left < 10 || planted ? 'low' : ''}">${clock}<small>${planted ? 'bomba' : m.phase === 'freeze' ? 'compra' : `até ${m.target}`}</small></div><div class="big t${foe}">${m.score[foe]}</div>`);
    this.el.money.hidden = !G.match.mode.economy; this.set('money', `$${p.money}`);
    this.set('vit', `<span><span class="big ${p.hp < 30 ? 'low' : ''}">${p.hp}</span> <small>vida</small></span><span><span class="big">${p.armor}</span> <small>colete${p.helmet ? ' + capacete' : ''}</small></span>`);
    this.set('ammo', `<small>${esc(w.name)}${p.reloadEnd ? ', recarregando' : ''}</small><br>${gun ? `<span class="big">${gun.mag}</span> <span class="res">/ ${G.match.mode.economy ? gun.res : '∞'}</span>` : w.cls === 'nade' && p.nade ? `<span class="big">${p.nades[p.nade]}</span>` : '<span class="big">–</span>'}`);
    const id = activeId(p), it = (k: string, i: string, on: boolean, n = 1) => `<div class="plate ${on ? 'on' : ''}">${n > 1 ? n + '×' : ''}<img src="${G.icons[i]}" alt="${esc(WEAPONS[i]?.name ?? 'Bomba')}"> ${k}</div>`;
    this.set('inv', (p.guns[0] ? it('1', p.guns[0].id, p.slot === 1) : '') + (p.guns[1] ? it('2', p.guns[1].id, p.slot === 2) : '') + it('3', 'knife', p.slot === 3) + NADES.filter((n) => p.nades[n]).map((n) => it('4', n, id === n, p.nades[n])).join('') + (p.bomb ? it('E', 'c4', false) : ''));
    let hint = ''; const act = m.act;
    if (act) hint = `${act.type === 'plant' ? 'Plantando' : 'Desarmando'}${act.pid === p.id ? '' : ': adversário'}<div class="bar"><i style="width:${Math.round(((m.time - act.start) / (act.end - act.start)) * 100)}%"></i></div>`;
    else if (p.alive && p.bomb && m.phase === 'live' && G.match.siteAt(p.pos)) hint = 'Segure E para plantar'; else if (p.alive && planted && m.sides[p.team] === 1 && Math.hypot(p.pos.x - m.bomb.pos.x, p.pos.z - m.bomb.pos.z) < 1.7) hint = 'Segure E para desarmar';
    else { const d = p.alive && G.match.mode.economy && G.snap.drops.find((q) => q.gun && Math.hypot(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < 1.5); if (d && d.gun) hint = `E pega ${esc(WEAPONS[d.gun.id].name)}`; }
    this.el.hint.hidden = !hint; if (hint) this.set('hint', hint);

    this.msgT -= dt; this.el.msg.hidden = this.msgT <= 0; this.hit -= dt; this.el.hitm.style.opacity = String(Math.max(0, Math.min(1, this.hit * 6))); this.hurt = Math.max(0, this.hurt - dt * 1.8); this.el.hurt.style.opacity = String(this.hurt * 0.8);
    this.white = Math.max(0, this.white - dt); this.el.white.style.opacity = String(Math.min(1, (this.white / Math.max(0.6, this.whiteMax * 0.55)) ** 1.5));
    if (this.from) { this.el.dir.style.opacity = String(Math.min(1, this.hurt * 2)); this.el.dir.style.transform = `rotate(${-angDiff(anglesTo(p.pos, this.from).yaw, G.yaw)}rad)`; }
    const full = p.alive && w.scope === 'full' && p.zoom > 0; this.el.scope.hidden = !full; this.el.cross.hidden = !p.alive || full || w.scope === 'full' || m.phase === 'over'; this.crosshair(p.alive ? inaccuracy(p) + w.spread / 1000 : 0);
    this.radar(dt); this.fpsN++; this.fpsT += dt; if (this.fpsT > 0.5) { this.set('fps', `${Math.round(this.fpsN / this.fpsT)} fps`); this.fpsN = this.fpsT = 0; }
  }
  private crosshair(inac: number): void {
    const s = settings, d = s.crossDyn ? Math.min(70, (Math.tan(inac) / Math.tan((this.game.cam.fov * Math.PI) / 360)) * innerHeight * 0.5) : 0, g = Math.round(s.crossGap + d), t = s.crossThick, L = s.crossSize, h = t / 2, i = this.el.cross.children;
    ([[-g - L, -h, L, t], [g, -h, L, t], [-h, -g - L, t, L], [-h, g, t, L], [-h, -h, s.crossDot ? t : 0, s.crossDot ? t : 0]]).forEach(([x, y, a, b], k) => { (i[k] as HTMLElement).style.cssText = `left:${x}px;top:${y}px;width:${a}px;height:${b}px;background:${s.crossColor}${a ? '' : ';display:none'}`; });
  }
  private radar(dt: number): void {
    const G = this.game, g = this.g, p = G.me, { canvas, to, k } = this.plan, [x, y] = to(p.pos.x, p.pos.z), z = 10.5 / k; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 380, 380); g.translate(190, 190); g.rotate(G.yaw); g.scale(z, z); g.translate(-x, -y); g.drawImage(canvas, 0, 0);
    const dot = (v: Vec3, c: string, r: number) => { const [a, b] = to(v.x, v.z); g.fillStyle = c; g.beginPath(); g.arc(a, b, r / z, 0, 7); g.fill(); };
    this.spotT -= dt; const foe = G.snap.players.find((q) => q.team !== p.team); if (foe?.alive && G.foeSeen) { this.spot = foe.pos; this.spotT = 0.6; } if (this.spot && this.spotT > 0) dot(this.spot, '#d5392a', 9); if (G.snap.m.bomb.state === 'planted' || (G.snap.m.bomb.state === 'dropped' && G.snap.m.sides[p.team] === 0)) dot(G.snap.m.bomb.pos, '#ffd21f', 8);
    g.setTransform(1, 0, 0, 1, 190, 190); g.fillStyle = '#fff'; g.strokeStyle = '#161a1d'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -14); g.lineTo(10, 11); g.lineTo(0, 5); g.lineTo(-10, 11); g.closePath(); g.stroke(); g.fill();
  }
}
