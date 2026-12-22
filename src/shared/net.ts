import type { Cmd } from './player.ts';
import type { ClientAction, GameEvent, Snapshot } from './protocol.ts';
import { WEAPONS, GEAR } from './weapons.ts';
import { knifeId } from './knives.ts';

/** Muda quando a simulação ou o formato das mensagens mudam: versões diferentes não jogam juntas. */
export const NET_VERSION = 17;
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LEN = 5;

export const newCode = (rand: () => number = Math.random): string => Array.from({ length: CODE_LEN }, () => ABC[Math.floor(rand() * ABC.length)]).join('');
/** Aceita o código com espaços, traços, minúsculas ou o link inteiro. */
export function readCode(s: string): string {
  const m = /[?&]sala=([^&#]+)/i.exec(s), c = (m ? m[1] : s).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return c.length === CODE_LEN && [...c].every((x) => ABC.includes(x)) ? c : '';
}

export type ToHost = { t: 'hi'; v: number; name: string } | { t: 'c'; c: Cmd[] } | { t: 'a'; a: ClientAction } | { t: 'o'; s: number };
export type ToGuest =
  | { t: 'go'; v: number; map: string; mode: string; economy: boolean; snap: Snapshot }
  | { t: 'no'; why: 'versao' | 'cheia' } | { t: 's'; s: Omit<Snapshot, 'players'>; pl: unknown[][] } | { t: 'e'; n: number; ev: GameEvent[] } | { t: 'p'; s: number };

/** Números com 5 casas: metade do tamanho e erro abaixo de 0,01 mm. */
export const pack = (m: ToHost | ToGuest): string => JSON.stringify(m, (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 1e5) / 1e5 : v));

/**
 * O outro lado é um navegador qualquer: nenhum texto dele pode virar HTML nem chave especial.
 * Devolve null se não for uma mensagem.
 */
export function unpack<T extends ToHost | ToGuest>(s: unknown): T | null {
  if (typeof s !== 'string' || s.length > 200_000) return null;
  try {
    const m = JSON.parse(s, function (k: string, v: unknown) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') return undefined;
      return typeof v === 'string' ? v.replace(/[<>&"'`\\]/g, '').slice(0, 120) : v;
    }) as T;
    return m && typeof m === 'object' && typeof m.t === 'string' ? m : null;
  } catch { return null; }
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** Comandos recebidos do convidado, só com o que a simulação espera. */
export function cleanCmds(list: unknown): Cmd[] {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 32).flatMap((c: Partial<Cmd> | null) => (c && num(c.seq) && num(c.b) && num(c.yaw) && num(c.pitch) && num(c.rt)
    ? [{ seq: Math.floor(c.seq), b: c.b & 0xffff, yaw: c.yaw % (Math.PI * 200), pitch: c.pitch, rt: c.rt, sel: typeof c.sel === 'string' ? c.sel.slice(0, 10) : '' }] : []));
}
export function cleanAction(a: unknown): ClientAction | null {
  const v = a as { a?: string; item?: unknown; text?: unknown } | null;
  if (!v) return null;
  if (v.a === 'chat' && typeof v.text === 'string') return { a:'chat', text:v.text.slice(0,120) };
  if (v.a === 'dropC4' || v.a === 'drop' || v.a === 'ready' || v.a === 'rematch' || v.a === 'team' || v.a === 'restart') return { a: v.a };
  if (v.a === 'bot') { const { team, n } = v as { team?: unknown; n?: unknown }; return (team === 0 || team === 1) && (n === 1 || n === -1) ? { a: 'bot', team, n } : null; }
  if (v.a === 'knife') return { a: 'knife', item: knifeId(v.item) };
  if ((v.a === 'buy' || v.a === 'sell') && typeof v.item === 'string' && (Object.hasOwn(WEAPONS, v.item) || GEAR.some((g) => g.id === v.item))) return { a: v.a, item: v.item };
  return null;
}
export const cleanName = (s: unknown): string => (typeof s === 'string' ? s.replace(/[<>&"'`\\\p{C}]/gu, '').trim().slice(0, 16) : '') || 'Jogador';
