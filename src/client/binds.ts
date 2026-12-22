import { Btn } from '../shared/constants.ts';
import { save, settings } from './settings.ts';

/** Uma ação do jogo. `btn`: vale enquanto a tecla fica apertada. As teclas são `KeyboardEvent.code`, `Mouse0` a `Mouse4`, `WheelUp` e `WheelDown`. */
interface Action { id: string; name: string; group: string; keys: [string, string]; btn?: number }
const act = (group: string, id: string, name: string, a: string, b = '', btn?: number): Action => ({ id, name, group, keys: [a, b], btn });
export const ACTIONS: Action[] = [
  act('Movimento', 'fwd', 'Para a frente', 'KeyW', '', Btn.FWD), act('Movimento', 'back', 'Para trás', 'KeyS', '', Btn.BACK), act('Movimento', 'left', 'Para a esquerda', 'KeyA', '', Btn.LEFT), act('Movimento', 'right', 'Para a direita', 'KeyD', '', Btn.RIGHT),
  act('Movimento', 'jump', 'Pular', 'Space', '', Btn.JUMP), act('Movimento', 'crouch', 'Agachar', 'ControlLeft', 'KeyC', Btn.CROUCH), act('Movimento', 'walk', 'Andar sem barulho', 'ShiftLeft', '', Btn.WALK),
  act('Combate', 'fire', 'Atirar', 'Mouse0', '', Btn.FIRE), act('Combate', 'alt', 'Luneta, rajada, silenciador', 'Mouse2', '', Btn.ALT), act('Combate', 'reload', 'Recarregar', 'KeyR', '', Btn.RELOAD), act('Combate', 'use', 'Plantar, desarmar, pegar', 'KeyE', '', Btn.USE), act('Combate', 'inspect', 'Olhar a arma', 'KeyF'), act('Combate', 'drop', 'Largar arma ou C4', 'KeyG'),
  act('Armas', 'slot1', 'Arma principal', 'Digit1'), act('Armas', 'slot2', 'Pistola', 'Digit2'), act('Armas', 'slot3', 'Faca e Zeus', 'Digit3'), act('Armas', 'slot4', 'Granadas, uma por vez', 'Digit4'), act('Armas', 'slot5', 'C4', 'Digit5'),
  act('Armas', 'last', 'Última arma usada', 'KeyQ'), act('Armas', 'next', 'Próxima arma', 'WheelDown'), act('Armas', 'prev', 'Arma anterior', 'WheelUp'),
  act('Armas', 'he', 'Explosiva', 'Digit6'), act('Armas', 'flash', 'Luz', 'Digit7'), act('Armas', 'smoke', 'Fumaça', 'Digit8'), act('Armas', 'decoy', 'Chamariz', 'Digit9'), act('Armas', 'burn', 'Molotov ou incendiária', 'Digit0'),
  act('Partida', 'score', 'Placar e mapa completo', 'Tab'), act('Partida', 'buy', 'Loja', 'KeyB'), act('Partida', 'chat', 'Chat (modo Bomba)', 'KeyY'), act('Partida', 'noclip', 'Noclip (Practice)', 'KeyN'), act('Partida', 'ready', 'Pronto', 'Enter'),
];
const byId = new Map(ACTIONS.map((a) => [a.id, a]));
/** As duas teclas de uma ação; vazio = sem tecla. */
export const keysOf = (id: string): [string, string] => settings.binds[id] ?? byId.get(id)!.keys;
let table: Map<string, string> | null = null, from: unknown = null;
/** Ação ligada a uma tecla. */
export function actionOf(code: string): string | undefined {
  if (!table || from !== settings.binds) { from = settings.binds; table = new Map(); for (const a of ACTIONS) for (const k of keysOf(a.id)) if (k && !table.has(k)) table.set(k, a.id); }
  return table.get(code);
}
export const btnOf = (id: string | undefined): number => (id && byId.get(id)?.btn) || 0;
/** Liga `code` à ação; vazio limpa. Uma tecla serve a uma ação só: devolve o nome de quem a perdeu. */
export function setBind(id: string, slot: number, code: string): string {
  const all = { ...settings.binds }; let lost = '';
  if (code) for (const a of ACTIONS) { const k = keysOf(a.id); if (!k.includes(code)) continue; if (a.id !== id) lost = a.name; all[a.id] = [k[0] === code ? '' : k[0], k[1] === code ? '' : k[1]]; }
  const own: [string, string] = [...(all[id] ?? keysOf(id))]; own[slot] = code; all[id] = own; settings.binds = all; save(); return lost;
}
export function resetBinds(): void { settings.binds = {}; save(); }

const NAME: Record<string, string> = {
  Mouse0: 'Botão esquerdo', Mouse1: 'Botão do meio', Mouse2: 'Botão direito', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5', WheelUp: 'Roda para cima', WheelDown: 'Roda para baixo',
  Space: 'Espaço', ControlLeft: 'Ctrl', ControlRight: 'Ctrl direito', ShiftLeft: 'Shift', ShiftRight: 'Shift direito', AltLeft: 'Alt', AltRight: 'AltGr', CapsLock: 'Caps Lock', Backspace: 'Backspace', Backquote: "'", Minus: '-', Equal: '=', BracketLeft: '´', BracketRight: '[', Backslash: ']', Semicolon: 'Ç', Quote: '~', Comma: ',', Period: '.', Slash: ';', IntlRo: '/', IntlBackslash: '\\',
  ArrowUp: 'Seta para cima', ArrowDown: 'Seta para baixo', ArrowLeft: 'Seta para a esquerda', ArrowRight: 'Seta para a direita', NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /', NumpadDecimal: 'Num ,', NumpadEnter: 'Num Enter', PageUp: 'Page Up', PageDown: 'Page Down',
};
/** Letras que o teclado da pessoa mostra de verdade, quando o navegador conta. */
let layout: { get(c: string): string | undefined } | null = null;
if (typeof navigator !== 'undefined') void (navigator as unknown as { keyboard?: { getLayoutMap?(): Promise<Map<string, string>> } }).keyboard?.getLayoutMap?.().then((m) => { layout = m; }).catch(() => {});
export const keyName = (code: string): string => (code ? (/^(Key|Digit|Back|Min|Eq|Brac|Semi|Quote|Comma|Period|Slash|Intl)/.test(code) && code !== 'Backspace' && layout?.get(code)?.toUpperCase()) || NAME[code] || code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ') : '');
/** Teclas de uma ação por extenso, para as dicas da tela. */
export const hot = (id: string): string => keysOf(id).filter(Boolean).map(keyName).join(' ou ') || 'sem tecla';
/** Só a primeira, para frases curtas. */
export const hot1 = (id: string): string => keyName(keysOf(id).find(Boolean) ?? '') || 'sem tecla';
/** Teclas do teclado em uso, para o navegador não roubá-las em tela cheia. */
export const typed = (): string[] => ACTIONS.flatMap((a) => keysOf(a.id)).filter((k) => k && !/^(Mouse|Wheel)/.test(k));
