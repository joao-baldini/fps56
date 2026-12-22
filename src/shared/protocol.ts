import type { Vec3 } from './math.ts';
import type { PlayerState, Gun } from './player.ts';
import type { ModeId } from './modes.ts';
import type { NadeId } from './weapons.ts';

export type Phase = 'wait' | 'freeze' | 'live' | 'post' | 'over';
export type EndReason = 'elim' | 'time' | 'boom' | 'defuse' | 'draw' | 'left' | 'target';

/** O que os outros jogadores podem saber sobre alguém. */
export interface PublicPlayer {
  id: number; name: string; team: number; bot: boolean; alive: boolean;
  pos: Vec3; vel: Vec3; yaw: number; pitch: number; crouch: number; ground: boolean; blinded: boolean;
  w: string; /** Aparência da faca. */ knife: string; /** Silenciador fora ou rajada ligada. */ alt: boolean; shots: number; reloading: boolean; zoom: number; pin: number; using: boolean; bomb: boolean; helmet: boolean; armor: boolean;
  /** Vida, colete, munição e coice da mira, para quem assiste; zerados nos adversários. */ hp: number; ap: number; mag: number; res: number; px: number; py: number;
  kills: number; deaths: number; level: number; prot: boolean; ping: number;
}

const PUBLIC = ['id', 'name', 'team', 'bot', 'alive', 'yaw', 'pitch', 'crouch', 'ground', 'blinded', 'w', 'knife', 'alt', 'shots', 'reloading', 'zoom', 'pin', 'using', 'bomb', 'helmet', 'armor', 'hp', 'ap', 'mag', 'res', 'px', 'py', 'kills', 'deaths', 'level', 'prot', 'ping'] as const;
/** Jogadores sem os nomes dos campos: com 12 na sala, um terço do tamanho. */
export const slim = (l: PublicPlayer[]): unknown[][] => l.map((p) => [p.pos.x, p.pos.y, p.pos.z, p.vel.x, p.vel.y, p.vel.z, ...PUBLIC.map((k) => (typeof p[k] === 'boolean' ? +p[k] : p[k]))]);
const FLAG = new Set<string>(['bot', 'alive', 'ground', 'blinded', 'alt', 'reloading', 'using', 'bomb', 'helmet', 'armor', 'prot']);
/** Desfaz `slim`; devolve null se algo não estiver no formato. */
export function unslim(l: unknown): PublicPlayer[] | null {
  if (!Array.isArray(l) || l.length > 16) return null; const out: PublicPlayer[] = [];
  for (const a of l as unknown[][]) {
    if (!Array.isArray(a) || a.length !== PUBLIC.length + 6 || a.slice(0, 6).some((v) => !Number.isFinite(v))) return null; const n = a as number[], o: Record<string, unknown> = { pos: { x: n[0], y: n[1], z: n[2] }, vel: { x: n[3], y: n[4], z: n[5] } };
    PUBLIC.forEach((k, i) => { const v = a[i + 6]; o[k] = FLAG.has(k) ? !!v : k === 'name' || k === 'w' || k === 'knife' ? String(v) : Number(v) || 0; }); out.push(o as unknown as PublicPlayer);
  }
  return out;
}

export interface BombInfo { state: 'none' | 'carried' | 'dropped' | 'planted' | 'defused' | 'boom'; pos: Vec3; site: string; at: number; end: number }
export interface Action { type: 'plant' | 'defuse'; pid: number; start: number; end: number }

export interface MatchInfo {
  phase: Phase; mode: ModeId; round: number; score: [number, number]; target: number;
  /** Tempo de jogo atual e fim da fase, em segundos. */
  time: number; phaseEnd: number;
  /** Lado de cada equipe: 0 ataque, 1 defesa. */
  sides: [number, number];
  bomb: BombInfo; act: Action | null; ready: number[]; /** Equipe vencedora (-1 sem vencedor) e quem já pediu revanche. */ winner: number; again: number[];
  lossStreak: [number, number];
  /** Compra grátis. */
  free: boolean;
  /** Vagas de cada equipe. */
  slots: [number, number];
  /** Um bit por porta aberta. */
  doors: number;
}

export interface NadeInfo { id: number; kind: NadeId; pos: Vec3; vel: Vec3 }
export interface ZoneInfo { id: number; kind: 'smoke' | 'fire'; pos: Vec3; r: number; start: number; end: number }
export interface DropInfo { kit?: boolean; id: number; gun: Gun | null; pos: Vec3; yaw: number }

export type GameEvent =
  | { k: 'shot'; p: number; w: string; o: Vec3; d: Vec3[]; hit: boolean; quiet: boolean; /** Contador de tiros do atirador, para o convidado não repetir o que já previu. */ n: number }
  | { k: 'alt'; p: number }
  | { k: 'decoy'; pos: Vec3; w: string }
  | { k: 'knife'; p: number; heavy: boolean; hit: 0 | 1 | 2; pos: Vec3 }
  | { k: 'hit'; a: number; v: number; dmg: number; hs: boolean; armor: boolean; pos: Vec3; dir: Vec3 }
  | { k: 'kill'; a: number; v: number; w: string; hs: boolean; wall: boolean; smoke: boolean; blind: boolean; noscope: boolean; air: boolean; dir: Vec3; pos: Vec3 }
  | { k: 'throw'; p: number; kind: NadeId }
  | { k: 'bounce'; pos: Vec3 }
  | { k: 'boom'; kind: NadeId | 'bomb'; pos: Vec3 }
  | { k: 'flash'; hold: number; fade: number; /** Quanto a tela clareia no pico, de 0 a 1. */ power: number; pos: Vec3 }
  | { k: 'reload'; p: number }
  | { k: 'dry'; p: number }
  | { k: 'spawn'; p: number; yaw: number }
  | { k: 'phase'; phase: Phase; round: number }
  | { k: 'round'; winner: number; reason: EndReason; report: Report[]; money: number }
  | { k: 'half' }
  | { k: 'over'; winner: number; reason: EndReason }
  | { k: 'planting' | 'defusing'; p: number }
  | { k: 'planted'; site: string; pos: Vec3 }
  | { k: 'defused' }
  | { k: 'pickup'; p: number }
  | { k: 'door'; i: number; open: boolean; pos: Vec3 }
  | { k: 'level'; p: number; level: number; up: boolean }
  | { k: 'chat'; p: number; text: string }
  /** Aviso de rádio de um bot, só para a própria equipe. */
  | { k: 'radio'; p: number; text: string }
  | { k: 'team'; p: number; team: number }
  | { k: 'restart' }
  | { k: 'left'; name: string };

/** Resumo de troca de dano da rodada. */
export interface Report { a: number; v: number; dmg: number; hits: number; hs: number }

export interface Snapshot {
  tick: number;
  ack: number;
  you: PlayerState | null;
  players: PublicPlayer[];
  m: MatchInfo;
  nades: NadeInfo[];
  zones: ZoneInfo[];
  decoys: Vec3[];
  drops: DropInfo[];
  /** Pode comprar agora, o que pode devolver e de que lado é a loja (0 TR, 1 CT, -1 os dois). */
  shop: { open: boolean; sell: string[]; side: number };
  ev: GameEvent[];
}

export type ClientAction =
  | { a: 'buy'; item: string }
  | { a: 'sell'; item: string }
  | { a: 'drop' | 'dropC4' }
  | { a: 'knife'; item: string }
  | { a: 'ready' }
  | { a: 'rematch' }
  | { a: 'team' }
  /** Só o anfitrião. */
  | { a: 'restart' }
  | { a: 'bot'; team: number; n: 1 | -1 }
  | { a: 'chat'; text: string };
