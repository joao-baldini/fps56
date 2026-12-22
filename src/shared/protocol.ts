import type { Vec3 } from './math.ts';
import type { PlayerState, Gun } from './player.ts';
import type { ModeId } from './modes.ts';
import type { NadeId } from './weapons.ts';

export type Phase = 'wait' | 'freeze' | 'live' | 'post' | 'over';
export type EndReason = 'elim' | 'time' | 'boom' | 'defuse' | 'draw' | 'left' | 'target';

/** O que os outros jogadores podem saber sobre alguém. */
export interface PublicPlayer {
  id: number; name: string; team: number; bot: boolean; alive: boolean;
  pos: Vec3; vel: Vec3; yaw: number; pitch: number; crouch: number; ground: boolean;
  w: string; /** Aparência da faca. */ knife: string; /** Silenciador fora ou rajada ligada. */ alt: boolean; shots: number; reloading: boolean; zoom: number; pin: number; using: boolean; bomb: boolean; helmet: boolean; armor: boolean;
  kills: number; deaths: number; level: number; prot: boolean; ping: number;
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
}

export interface NadeInfo { id: number; kind: NadeId; pos: Vec3; vel: Vec3 }
export interface ZoneInfo { id: number; kind: 'smoke' | 'fire'; pos: Vec3; r: number; start: number; end: number }
export interface DropInfo { id: number; gun: Gun | null; pos: Vec3; yaw: number }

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
  | { k: 'flash'; hold: number; fade: number; pos: Vec3 }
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
  | { k: 'level'; p: number; level: number; up: boolean }
  | { k: 'chat'; p: number; text: string }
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
  /** Pode comprar agora, e o que pode devolver. */
  shop: { open: boolean; sell: string[] };
  ev: GameEvent[];
}

export type ClientAction =
  | { a: 'buy'; item: string }
  | { a: 'sell'; item: string }
  | { a: 'drop' }
  | { a: 'knife'; item: string }
  | { a: 'ready' }
  | { a: 'rematch' }
  | { a: 'chat'; text: string };
