import { U } from './constants.ts';

export type WeaponClass = 'knife' | 'pistol' | 'smg' | 'shotgun' | 'rifle' | 'sniper' | 'nade';
export type Slot = 1 | 2 | 3 | 4;

export interface WeaponDef {
  id: string;
  name: string;
  cls: WeaponClass;
  slot: Slot;
  price: number;
  reward: number;
  blurb: string;
  /** Dano base no peito. */
  dmg: number;
  head: number;
  /** Fração do dano que atravessa o colete. */
  armorPen: number;
  /** Multiplicador de dano a cada 12,7 m (estilo CS). */
  rangeMod: number;
  /** Faixas [distância máx., multiplicador] (estilo Valorant); substitui rangeMod. */
  falloff?: [number, number][];
  cycle: number;
  auto: boolean;
  mag: number;
  reserve: number;
  reload: number;
  /** Recarrega um cartucho por vez. */
  shellReload?: boolean;
  draw: number;
  speed: number;
  zoomSpeed?: number;
  // Imprecisão em milésimos de radiano, como nos scripts de arma do CS.
  spread: number;
  crouch: number;
  stand: number;
  move: number;
  jump: number;
  fire: number;
  recover: number;
  recoverCrouch: number;
  /** Imprecisão adicional quando atira sem luneta. */
  noscope?: number;
  pen: number;
  pellets?: number;
  /** Fatores de zoom por nível. */
  zoom?: number[];
  /** Luneta com tela cheia (sniper) ou mira leve (ADS). */
  scope?: 'full' | 'ads';
  zoomCycleMul?: number;
  zoomRecoilMul?: number;
  silenced?: boolean;
  bolt?: boolean;
  /** Pontos acumulados do recuo, em graus [direita, cima]. */
  pattern: [number, number][];
}

type P = [number, number][];

/** Gera um padrão fixo: sobe `rise` graus em `up` tiros e depois serpenteia. */
function pat(n: number, rise: number, up: number, sway: number, period: number, drift = 0, phase = 0): P {
  const out: P = [];
  for (let i = 0; i < n; i++) {
    const t = Math.min(1, i / up);
    const y = rise * (1 - Math.pow(1 - t, 1.7)) + Math.max(0, i - up) * rise * 0.006;
    const k = Math.max(0, i - up * 0.55);
    const x = Math.sin((k / period) * Math.PI * 2 + phase) * sway * Math.min(1, k / 6) + drift * t * Math.sin(i * 0.9);
    out.push([+x.toFixed(3), +y.toFixed(3)]);
  }
  return out;
}

const AK: P = [
  [0, 0], [0.05, 0.55], [-0.1, 1.45], [-0.2, 2.65], [-0.1, 4.0], [0.2, 5.4], [0.55, 6.7], [0.9, 7.8], [0.9, 8.6], [0.2, 9.0],
  [-0.9, 9.1], [-1.9, 9.15], [-2.5, 9.4], [-2.8, 9.7], [-2.6, 9.9], [-1.6, 9.9], [-0.2, 10], [1.2, 10], [2.3, 9.9], [2.9, 10],
  [3.2, 10.2], [3.1, 10.4], [2.6, 10.5], [3, 10.5], [2.6, 10.6], [1.4, 10.7], [0, 10.8], [-1.2, 10.7], [-2, 10.6], [-2.4, 10.6],
];
const M4: P = [
  [0, 0], [0.02, 0.4], [-0.08, 1.0], [0.1, 1.85], [0.05, 2.8], [-0.2, 3.8], [-0.35, 4.7], [-0.1, 5.4], [0.5, 5.9], [1.1, 6.1],
  [1.5, 6.3], [1.7, 6.5], [1.2, 6.7], [0.4, 6.8], [-0.5, 6.8], [-1.3, 6.85], [-1.8, 6.9], [-2, 7], [-1.6, 7.1], [-0.9, 7.1],
];
const ALGOZ: P = [
  [0, 0], [0, 0.6], [0.05, 1.5], [-0.05, 2.7], [0, 4.0], [0.2, 5.2], [0.1, 6.2], [-0.4, 6.9], [-1.1, 7.3], [-1.7, 7.5],
  [-1.5, 7.7], [-0.7, 7.8], [0.4, 7.8], [1.5, 7.9], [2.2, 8.0], [2.4, 8.1], [1.8, 8.2], [0.7, 8.2], [-0.5, 8.3], [-1.6, 8.3],
  [-2.2, 8.4], [-2.3, 8.4], [-1.6, 8.5], [-0.5, 8.5], [0.6, 8.6],
];
const NEVOA: P = [
  [0, 0], [0, 0.35], [0.04, 0.95], [-0.05, 1.75], [0.05, 2.6], [0.15, 3.5], [0, 4.3], [-0.3, 4.9], [-0.8, 5.2], [-1.2, 5.4],
  [-1.3, 5.5], [-0.9, 5.6], [-0.1, 5.7], [0.7, 5.7], [1.3, 5.8], [1.6, 5.8], [1.5, 5.9], [0.9, 5.9], [0.1, 6.0], [-0.7, 6.0],
  [-1.3, 6.1], [-1.6, 6.1], [-1.4, 6.1], [-0.7, 6.2], [0.1, 6.2], [0.8, 6.2], [1.3, 6.3], [1.5, 6.3], [1.1, 6.3], [0.4, 6.4],
];

const list: WeaponDef[] = [
  {
    id: 'knife', name: 'Faca', cls: 'knife', slot: 3, price: 0, reward: 1500, blurb: 'Corre mais rápido. Pelas costas, um golpe basta.',
    dmg: 40, head: 1, armorPen: 0.85, rangeMod: 1, cycle: 0.5, auto: true, mag: 0, reserve: 0, reload: 0, draw: 0.5, speed: 250 * U,
    spread: 0, crouch: 0, stand: 0, move: 0, jump: 0, fire: 0, recover: 0.3, recoverCrouch: 0.3, pen: 0, pattern: [[0, 0]],
  },
  // ---------------------------------------------------------------- pistolas
  {
    id: 'glock', name: 'Glock-18', cls: 'pistol', slot: 2, price: 200, reward: 300, blurb: 'Pente grande e boa precisão em movimento.',
    dmg: 30, head: 4, armorPen: 0.47, rangeMod: 0.85, cycle: 0.15, auto: false, mag: 20, reserve: 120, reload: 2.2, draw: 0.8, speed: 240 * U,
    spread: 2, crouch: 4.2, stand: 5.6, move: 14, jump: 110, fire: 22, recover: 0.33, recoverCrouch: 0.28, pen: 1, pattern: pat(20, 4.5, 9, 0.8, 9, 0.2),
  },
  {
    id: 'usp', name: 'USP-S', cls: 'pistol', slot: 2, price: 200, reward: 300, blurb: 'Silenciada. O primeiro tiro vai onde você mira.',
    dmg: 35, head: 4, armorPen: 0.505, rangeMod: 0.91, cycle: 0.17, auto: false, mag: 12, reserve: 24, reload: 2.2, draw: 0.8, speed: 240 * U,
    spread: 1.4, crouch: 3.2, stand: 4.2, move: 16, jump: 120, fire: 26, recover: 0.35, recoverCrouch: 0.29, pen: 1, silenced: true, pattern: pat(12, 4.2, 8, 0.6, 9, 0.2),
  },
  {
    id: 'deagle', name: 'Desert Eagle', cls: 'pistol', slot: 2, price: 700, reward: 300, blurb: 'Calibre .50. Um tiro na cabeça resolve.',
    dmg: 53, head: 4, armorPen: 0.932, rangeMod: 0.85, cycle: 0.225, auto: false, mag: 7, reserve: 35, reload: 2.2, draw: 0.9, speed: 230 * U,
    spread: 2, crouch: 2.2, stand: 4.2, move: 48, jump: 230, fire: 55, recover: 0.55, recoverCrouch: 0.45, pen: 2, pattern: pat(7, 11, 5, 1.5, 5, 0.6),
  },
  {
    id: 'delegado', name: 'Delegado', cls: 'pistol', slot: 2, price: 800, reward: 300, blurb: 'Revólver pesado, seis tiros e alcance de rifle.',
    dmg: 55, head: 2.9, armorPen: 0.9, rangeMod: 1, falloff: [[30, 1], [100, 0.91]], cycle: 0.25, auto: false, mag: 6, reserve: 24, reload: 2.25, draw: 0.9,
    speed: 235 * U, spread: 1, crouch: 2.4, stand: 3.2, move: 40, jump: 170, fire: 48, recover: 0.5, recoverCrouch: 0.42, pen: 2, pattern: pat(6, 10, 4, 1.2, 5, 0.6),
  },
  // -------------------------------------------------------------------- SMGs
  {
    id: 'mp9', name: 'MP9', cls: 'smg', slot: 1, price: 1250, reward: 600, blurb: 'Cadência absurda. Boa para atirar andando.',
    dmg: 26, head: 4, armorPen: 0.6, rangeMod: 0.87, cycle: 0.07, auto: true, mag: 30, reserve: 120, reload: 2.1, draw: 0.8, speed: 240 * U,
    spread: 0.6, crouch: 8, stand: 10, move: 28, jump: 75, fire: 3.4, recover: 0.3, recoverCrouch: 0.25, pen: 1, pattern: pat(30, 6.4, 11, 1.9, 13, 0.1),
  },
  {
    id: 'espectro', name: 'Espectro', cls: 'smg', slot: 1, price: 1600, reward: 600, blurb: 'SMG silenciada com mira leve no botão direito.',
    dmg: 26, head: 3, armorPen: 0.7, rangeMod: 1, falloff: [[15, 1], [30, 0.85], [200, 0.76]], cycle: 0.075, auto: true, mag: 30, reserve: 90, reload: 2.25, draw: 0.75,
    speed: 235 * U, zoomSpeed: 190 * U, spread: 0.5, crouch: 5.5, stand: 7, move: 30, jump: 90, fire: 3, recover: 0.32, recoverCrouch: 0.27, pen: 1.4,
    zoom: [1.15], scope: 'ads', zoomCycleMul: 1.1, zoomRecoilMul: 0.85, silenced: true, pattern: pat(30, 5.4, 12, 1.5, 12, 0.08, 1),
  },
  // --------------------------------------------------------------- escopeta
  {
    id: 'pampa', name: 'Pampa 12', cls: 'shotgun', slot: 1, price: 1050, reward: 900, blurb: 'Escopeta de bomba. Encoste e aperte.',
    dmg: 26, head: 4, armorPen: 0.5, rangeMod: 0.7, cycle: 0.88, auto: false, mag: 8, reserve: 32, reload: 0.5, shellReload: true, draw: 0.9, speed: 220 * U,
    spread: 38, crouch: 5, stand: 7, move: 26, jump: 60, fire: 9, recover: 0.45, recoverCrouch: 0.4, pen: 0.8, pellets: 9, pattern: pat(8, 13, 5, 1.6, 4, 1),
  },
  // ------------------------------------------------------------------ rifles
  {
    id: 'sentinela', name: 'Sentinela', cls: 'rifle', slot: 1, price: 2250, reward: 300, blurb: 'Semiautomático de precisão. Recompensa mira limpa.',
    dmg: 65, head: 3, armorPen: 0.9, rangeMod: 1, cycle: 0.19, auto: false, mag: 12, reserve: 36, reload: 2.5, draw: 1, speed: 215 * U, zoomSpeed: 165 * U,
    spread: 0.4, crouch: 1.4, stand: 2, move: 110, jump: 200, fire: 17, recover: 0.38, recoverCrouch: 0.32, pen: 2.4,
    zoom: [1.5], scope: 'ads', zoomRecoilMul: 0.8, pattern: pat(12, 8, 6, 1, 6, 0.3),
  },
  {
    id: 'ak47', name: 'AK-47', cls: 'rifle', slot: 1, price: 2700, reward: 300, blurb: 'Um tiro na cabeça mata, com ou sem capacete.',
    dmg: 36, head: 4, armorPen: 0.775, rangeMod: 0.98, cycle: 0.1, auto: true, mag: 30, reserve: 90, reload: 2.4, draw: 0.95, speed: 215 * U,
    spread: 0.6, crouch: 3.4, stand: 4.6, move: 150, jump: 200, fire: 5.2, recover: 0.36, recoverCrouch: 0.3, pen: 2, pattern: AK,
  },
  {
    id: 'm4', name: 'M4A1-S', cls: 'rifle', slot: 1, price: 2900, reward: 300, blurb: 'Silenciada, recuo suave e muito precisa.',
    dmg: 38, head: 3.475, armorPen: 0.7, rangeMod: 0.94, cycle: 0.1, auto: true, mag: 20, reserve: 80, reload: 3, draw: 0.95, speed: 225 * U,
    spread: 0.45, crouch: 2.8, stand: 3.8, move: 105, jump: 180, fire: 4.4, recover: 0.33, recoverCrouch: 0.28, pen: 2, silenced: true, pattern: M4,
  },
  {
    id: 'algoz', name: 'Algoz', cls: 'rifle', slot: 1, price: 2900, reward: 300, blurb: 'Dano igual a qualquer distância. Mira leve no botão direito.',
    dmg: 40, head: 4, armorPen: 0.8, rangeMod: 1, cycle: 0.1026, auto: true, mag: 25, reserve: 50, reload: 2.5, draw: 1, speed: 215 * U, zoomSpeed: 165 * U,
    spread: 0.5, crouch: 3, stand: 4.2, move: 130, jump: 190, fire: 5.4, recover: 0.37, recoverCrouch: 0.31, pen: 2,
    zoom: [1.25], scope: 'ads', zoomCycleMul: 1.11, zoomRecoilMul: 0.85, pattern: ALGOZ,
  },
  {
    id: 'nevoa', name: 'Névoa', cls: 'rifle', slot: 1, price: 2900, reward: 300, blurb: 'Rápida e silenciada, mas perde força de longe.',
    dmg: 39, head: 4, armorPen: 0.8, rangeMod: 1, falloff: [[15, 1], [30, 0.9], [200, 0.8]], cycle: 0.0909, auto: true, mag: 30, reserve: 60, reload: 2.5, draw: 1,
    speed: 215 * U, zoomSpeed: 165 * U, spread: 0.4, crouch: 2.7, stand: 3.6, move: 125, jump: 190, fire: 4.3, recover: 0.34, recoverCrouch: 0.29, pen: 2,
    zoom: [1.25], scope: 'ads', zoomCycleMul: 1.11, zoomRecoilMul: 0.85, silenced: true, pattern: NEVOA,
  },
  // ----------------------------------------------------------------- snipers
  {
    id: 'ssg', name: 'SSG 08', cls: 'sniper', slot: 1, price: 1700, reward: 300, blurb: 'Leve e móvel. Mata na cabeça.',
    dmg: 88, head: 4, armorPen: 0.85, rangeMod: 0.98, cycle: 1.25, auto: false, mag: 10, reserve: 40, reload: 3, draw: 1.1, speed: 230 * U, zoomSpeed: 230 * U,
    spread: 0.3, crouch: 1.8, stand: 2.2, move: 110, jump: 24, fire: 22, recover: 0.4, recoverCrouch: 0.35, noscope: 26, pen: 2.5,
    zoom: [2.25, 6], scope: 'full', bolt: true, pattern: [[0, 0], [0.3, 3.5], [-0.2, 6.5], [0.2, 8.5]],
  },
  {
    id: 'awp', name: 'AWP', cls: 'sniper', slot: 1, price: 4750, reward: 100, blurb: 'Um tiro do peito para cima e acabou.',
    dmg: 115, head: 4, armorPen: 0.975, rangeMod: 0.99, cycle: 1.46, auto: false, mag: 5, reserve: 30, reload: 3.6, draw: 1.25, speed: 200 * U, zoomSpeed: 100 * U,
    spread: 0.2, crouch: 1.7, stand: 2.0, move: 176, jump: 250, fire: 50, recover: 0.35, recoverCrouch: 0.3, noscope: 60, pen: 2.8,
    zoom: [2.25, 9], scope: 'full', bolt: true, pattern: [[0, 0], [0.4, 5], [-0.3, 9], [0.3, 11]],
  },
];

const nade = (id: string, name: string, price: number, blurb: string): WeaponDef => ({
  id, name, cls: 'nade', slot: 4, price, reward: 300, blurb, dmg: 0, head: 1, armorPen: 0.5, rangeMod: 1, cycle: 0.6, auto: false, mag: 0, reserve: 0,
  reload: 0, draw: 0.55, speed: 245 * U, spread: 0, crouch: 0, stand: 0, move: 0, jump: 0, fire: 0, recover: 0.3, recoverCrouch: 0.3, pen: 0, pattern: [[0, 0]],
});
list.push(
  nade('he', 'Explosiva', 300, 'Até 98 de dano. Bom para tirar gente do canto.'),
  nade('flash', 'Clarão', 200, 'Cega quem estiver olhando. Leve até duas.'),
  nade('smoke', 'Fumaça', 300, 'Fecha uma linha de visão por 15 segundos.'),
  nade('fire', 'Incendiária', 500, 'Queima uma área por 7 segundos.'),
);

export const WEAPONS: Record<string, WeaponDef> = Object.fromEntries(list.map((w) => [w.id, w]));
export const WEAPON_LIST = list;
export const NADES = ['he', 'flash', 'smoke', 'fire'] as const;
export type NadeId = (typeof NADES)[number];
export const NADE_MAX: Record<NadeId, number> = { he: 1, flash: 2, smoke: 1, fire: 1 };

export interface GearDef { id: string; name: string; price: number; blurb: string }
export const GEAR: GearDef[] = [
  { id: 'vest', name: 'Colete', price: 650, blurb: 'Reduz o dano no corpo.' },
  { id: 'helmet', name: 'Colete e capacete', price: 1000, blurb: 'Também protege a cabeça.' },
  { id: 'kit', name: 'Kit de desarme', price: 400, blurb: 'Desarma em 5 s em vez de 10 s.' },
];

/** Ordem de armas da Corrida Armada. */
export const GUN_LADDER = ['mp9', 'espectro', 'pampa', 'nevoa', 'm4', 'ak47', 'algoz', 'sentinela', 'ssg', 'awp', 'deagle', 'delegado', 'usp', 'glock', 'knife'];

/** Dano após distância, antes de hitbox e colete. */
export function rangedDamage(w: WeaponDef, d: number): number {
  if (w.falloff) {
    for (const [max, mul] of w.falloff) if (d <= max) return w.dmg * mul;
    return w.dmg * w.falloff[w.falloff.length - 1][1];
  }
  return w.dmg * Math.pow(w.rangeMod, d / 12.7);
}
