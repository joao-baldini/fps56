import * as THREE from 'three';
import { settings as S, DEFAULTS, save, type Settings } from './settings.ts';
import { TRAIN, type TrainOpts } from '../shared/train.ts';
import { KNIVES } from '../shared/knives.ts';
import { WEAPONS } from '../shared/weapons.ts';
import type { GameEvent } from '../shared/protocol.ts';
import type { LocalSession } from './session.ts';
import { sound } from './audio.ts';

type Pick = [string | number | boolean, string];
/** `set` recebe -1 ou 1; linhas sem `value` são botões inteiros. */
interface Row { label: string; value?: () => string; swatch?: () => string; set: (d: number) => void }
interface Panel { title: string; rows: Row[]; cv: HTMLCanvasElement; tex: THREE.CanvasTexture; x: number; key: string }

const W = 3.45, H = 3.1, Y = 1.95, Z = 3.97, PX = 1024, PY = Math.round((PX * H) / W), TOP = 112, ROW = (PY - TOP - 14) / 10;
const COLORS: Pick[] = [['#5dff7f', 'Verde'], ['#ffee33', 'Amarelo'], ['#33e6ff', 'Ciano'], ['#ff4fd8', 'Rosa'], ['#ff3b30', 'Vermelho'], ['#ffffff', 'Branco']];
const GUNS = ['ak47', 'm4a4', 'm4a1s', 'awp', 'ssg08', 'deagle', 'usp', 'glock', 'mp9', 'p90'].filter((g) => WEAPONS[g]);
const YES: Pick[] = [[false, 'Não'], [true, 'Sim']];
const OPT: { [K in keyof TrainOpts]: Pick[] } = {
  count: [4, 6, 8, 10, 12, 16, 20].map((n) => [n, String(n)]), arc: [[90, '90 graus'], [180, '180 graus'], [240, '240 graus']],
  dist: [['perto', 'Perto'], ['medio', 'Média'], ['longe', 'Longe'], ['misto', 'Mista']], move: [['parado', 'Parados'], ['lados', 'De um lado ao outro'], ['tudo', 'Com pulo e agachar']],
  armor: YES, head: YES, ammo: YES,
};
/** O salvo pode ser de outra versão: só vale o que está na lista. */
const saved = (): TrainOpts => Object.fromEntries((Object.keys(TRAIN) as (keyof TrainOpts)[]).map((k) => { const v = S[`tr_${k}`]; return [k, OPT[k].some(([o]) => o === v) ? v : TRAIN[k]]; })) as unknown as TrainOpts;
const next = (l: Pick[], cur: unknown, d: number): Pick => l[(Math.max(0, l.findIndex(([v]) => v === cur)) + d + l.length) % l.length];

/** Sala de treino do lado da tela: painéis na parede, contagem e desafio de um minuto. */
export class Trainer {
  root = new THREE.Group(); shots = 0; hits = 0; heads = 0; kills = 0;
  /** Fim do desafio no relógio da partida; 0 = sem desafio. */
  until = 0;
  private s: LocalSession; private panels: Panel[]; private hot = ''; private changed: (k: string) => void; private last = -1;

  constructor(s: LocalSession, changed: (k: string) => void) {
    this.s = s; this.changed = changed;
    const put = (k: keyof Settings, v: unknown) => { (S as unknown as Record<string, unknown>)[k] = v; save(); changed(k); };
    const num = (k: keyof Settings, label: string, a: number, b: number, st: number, u = ''): Row => ({ label, value: () => `${S[k]}${u}`, set: (d) => put(k, Math.min(b, Math.max(a, Math.round(((S[k] as number) + d * st) * 100) / 100))) });
    const pick = (k: keyof Settings, label: string, l: Pick[] = YES): Row => ({ label, value: () => l.find(([v]) => v === S[k])?.[1] ?? String(S[k]), set: (d) => put(k, next(l, S[k], d)[0]) });
    const opt = (k: keyof TrainOpts, label: string): Row => ({ label, value: () => OPT[k].find(([v]) => v === saved()[k])![1], set: (d) => { put(`tr_${k}`, next(OPT[k], saved()[k], d)[0]); this.apply(k !== 'ammo' && k !== 'head'); } });
    const gun = () => s.me.guns[0]?.id && GUNS.includes(s.me.guns[0].id) && s.me.slot !== 2 ? s.me.guns[0].id : s.me.guns[1]?.id ?? '';
    const defs: [string, number, Row[]][] = [
      ['Mira', 3.7, [{ ...pick('crossColor', 'Cor', COLORS), swatch: () => S.crossColor }, pick('crossDyn', 'Estilo', [[false, 'Estática'], [true, 'Dinâmica']]), num('crossSize', 'Tamanho', 0, 30, 1), num('crossGap', 'Abertura', -5, 15, 1), num('crossThick', 'Espessura', 1, 8, 1), num('crossOutline', 'Contorno', 0, 3, 1), num('crossAlpha', 'Opacidade', 10, 100, 10, '%'), pick('crossDot', 'Ponto central'), pick('crossT', 'Sem a linha de cima'),
        { label: 'Voltar a mira ao padrão', set: () => { for (const k of Object.keys(DEFAULTS) as (keyof Settings)[]) if (k.startsWith('cross')) put(k, DEFAULTS[k]); } }]],
      ['Treino', 0, [opt('count', 'Alvos'), opt('arc', 'Área'), opt('dist', 'Distância'), opt('move', 'Movimento'), opt('armor', 'Com colete'), opt('head', 'Só vale na cabeça'), opt('ammo', 'Sem recarregar'),
        { label: 'Arma', value: () => WEAPONS[gun()]?.name ?? 'Faca', set: (d) => { const i = GUNS.indexOf(gun()); s.act({ a: 'buy', item: GUNS[(i + d + GUNS.length) % GUNS.length] }); } },
        { label: 'Desafio de 60 segundos', set: () => { this.reset(); this.until = s.snap.m.time + 60; } }, { label: 'Zerar contagem', set: () => this.reset() }]],
      ['Arma na tela', -3.7, [num('vmFov', 'Campo de visão', 54, 68, 1, '°'), num('vmX', 'Para o lado', -2.5, 2.5, 0.5), num('vmY', 'Para a frente', -2, 2, 0.5), num('vmZ', 'Altura', -2, 2, 0.5), num('vmBob', 'Balanço ao correr', 0, 100, 10, '%'), pick('leftHand', 'Mão esquerda'), num('sens', 'Sensibilidade', 0.1, 6, 0.05), num('zoomSens', 'Com luneta', 0.2, 2, 0.05),
        pick('knife', 'Faca', Object.entries(KNIVES)), { label: 'Voltar a arma ao padrão', set: () => { for (const k of ['vmFov', 'vmX', 'vmY', 'vmZ', 'vmBob', 'leftHand'] as const) put(k, DEFAULTS[k]); } }]],
    ];
    this.panels = defs.map(([title, x, rows]) => {
      const cv = document.createElement('canvas'); cv.width = PX; cv.height = PY; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false })); m.position.set(x, Y, Z); m.rotation.y = Math.PI; this.root.add(m); return { title, rows, cv, tex, x, key: '' };
    });
    this.apply(true);
  }
  private apply(move: boolean): void { Object.assign(this.s.match.train, saved()); this.s.fill(); if (move) this.s.match.retarget(); }
  reset(): void { this.shots = this.hits = this.heads = this.kills = 0; this.until = 0; }

  /** Botão sob a mira: painel, linha e lado. */
  private at(o: THREE.Vector3, d: THREE.Vector3): { p: number; r: number; dir: number } | null {
    if (d.z < 0.05) return null; const t = (Z - o.z) / d.z, x = o.x + d.x * t, y = o.y + d.y * t;
    for (const [i, p] of this.panels.entries()) { const u = 0.5 - (x - p.x) / W, r = Math.floor((((Y + H / 2 - y) / H) * PY - TOP) / ROW); if (u > 0 && u < 1 && p.rows[r]) return { p: i, r, dir: u < 0.72 ? -1 : 1 }; }
    return null;
  }
  /** Clique ou E: devolve true se havia um botão, e aí a arma não atira. */
  press(o: THREE.Vector3, d: THREE.Vector3): boolean { const h = this.at(o, d); if (!h) return false; const row = this.panels[h.p].rows[h.r]; row.set(row.value ? h.dir : 1); sound.click('ui'); return true; }

  event(e: GameEvent): void {
    const me = this.s.me.id; if (e.k === 'shot' && e.p === me) { this.shots++; this.last = -1; }
    else if (e.k === 'hit' && e.a === me && this.last !== this.shots) { this.last = this.shots; this.hits++; } else if (e.k === 'kill' && e.a === me) { this.kills++; if (e.hs) this.heads++; }
  }
  /** Devolve o resultado quando o desafio termina. */
  update(o: THREE.Vector3, d: THREE.Vector3): { kills: number; best: number; record: boolean } | null {
    const h = this.at(o, d); this.hot = h ? `${h.p}:${h.r}:${h.dir}` : '';
    this.panels.forEach((p, i) => { const hot = this.hot.startsWith(`${i}:`) ? this.hot : '', key = hot + p.rows.map((r) => r.value?.() ?? '').join('|'); if (key !== p.key) { p.key = key; this.draw(p, h?.p === i ? h : null); } });
    if (!this.until || this.s.snap.m.time < this.until) return null;
    const kills = this.kills, record = kills > S.trBest; if (record) { S.trBest = kills; save(); this.changed('trBest'); } this.reset(); return { kills, best: S.trBest, record };
  }
  private draw(p: Panel, h: { r: number; dir: number } | null): void {
    const g = p.cv.getContext('2d')!, F = '"Archivo Variable",system-ui,sans-serif', btn = ROW - 14; g.fillStyle = '#fff'; g.fillRect(0, 0, PX, PY); g.textBaseline = 'middle';
    g.fillStyle = '#161a1d'; g.textAlign = 'left'; g.font = `800 60px ${F}`; g.fillText(p.title, 36, 62);
    p.rows.forEach((r, i) => {
      const y = TOP + i * ROW, mid = y + ROW / 2, on = h?.r === i;
      if (!r.value) { g.fillStyle = on ? '#ffd21f' : '#e3e7e6'; g.beginPath(); g.roundRect(28, y + 6, PX - 56, ROW - 12, 10); g.fill(); g.fillStyle = '#161a1d'; g.textAlign = 'center'; g.font = `700 38px ${F}`; g.fillText(r.label, PX / 2, mid + 2); return; }
      if (on) { g.fillStyle = '#f1f3f2'; g.fillRect(0, y, PX, ROW); }
      g.fillStyle = '#3c4549'; g.textAlign = 'left'; g.font = `560 37px ${F}`; g.fillText(r.label, 36, mid + 2);
      // menos e mais nas pontas da caixa de valor
      for (const [x, t, dir] of [[448, '−', -1], [PX - 28 - btn, '+', 1]] as const) { g.fillStyle = on && h!.dir === dir ? '#ffd21f' : '#e3e7e6'; g.beginPath(); g.roundRect(x, y + 7, btn, btn, 10); g.fill(); g.fillStyle = '#161a1d'; g.textAlign = 'center'; g.font = `800 46px ${F}`; g.fillText(t, x + btn / 2, mid + 2); }
      const c = (448 + PX - 28) / 2, v = r.value(); g.fillStyle = '#161a1d'; g.font = `750 ${v.length > 16 ? 31 : 38}px ${F}`; g.textAlign = 'center'; g.fillText(v, c + (r.swatch ? 24 : 0), mid + 2, PX - 28 - 448 - btn * 2 - 16);
      if (r.swatch) { const w = g.measureText(v).width; g.fillStyle = r.swatch(); g.strokeStyle = '#161a1d'; g.lineWidth = 3; g.beginPath(); g.arc(c - w / 2 - 14, mid, 16, 0, 7); g.fill(); g.stroke(); }
    });
    p.tex.needsUpdate = true;
  }
  dispose(): void { for (const p of this.panels) p.tex.dispose(); }
}
