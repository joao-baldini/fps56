import { U } from './constants.ts';
import { SPRAY, SPRAY_DEG } from './spray/data.ts';

export type WeaponClass = 'knife' | 'pistol' | 'smg' | 'heavy' | 'rifle' | 'sniper' | 'taser' | 'nade';
/** 1 principal, 2 pistola, 3 faca, 4 granadas, 5 Zeus. */
export type Slot = 1 | 2 | 3 | 4 | 5;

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
  /** Multiplicador de dano a cada 500 unidades (12,7 m). */
  rangeMod: number;
  /** Alcance máximo em metros. */
  range: number;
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
  // Imprecisão em milésimos de radiano, como nos scripts de arma do CS:GO.
  spread: number;
  crouch: number;
  stand: number;
  move: number;
  /** No ar: `jump` na velocidade máxima do pulo, `apex` sempre. */
  jump: number;
  apex: number;
  fire: number;
  /** Segundos para a imprecisão cair a 10%. */
  recover: number;
  recoverCrouch: number;
  /** Imprecisão adicional quando atira sem luneta. */
  noscope?: number;
  /** Poder de penetração. */
  pen: number;
  pellets?: number;
  /** Fatores de zoom por nível. */
  zoom?: number[];
  /** Luneta de tela cheia (sniper) ou a mira ótica da AUG e da SG 553. */
  scope?: 'full' | 'optic';
  silenced?: boolean;
  bolt?: boolean;
  /** O que o botão direito faz quando não é zoom. */
  alt?: 'burst' | 'silencer' | 'fan';
  /** Velocidade que sobra em quem é atingido (1 = não freia). */
  tag: number;
  /** Pontos acumulados do recuo, em graus [direita, cima]. As de ferrolho não têm: a mira fica onde estava. */
  pattern: [number, number][];
}

/** Além do ajuste geral, os fuzis de assalto puxam 15% menos para os lados. */
export const RIFLE_X = 0.85;
/** Ajuste geral sobre os padrões do CS:GO (1 = igual ao jogo): 20% a menos para os lados e 15% a menos para cima. */
export const RECOIL_X = 0.8;
export const RECOIL_Y = 0.85;

type P = [number, number][];

/** Armas sem tabela no spray.training: sobe `rise` graus em `up` tiros e depois serpenteia. */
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

type Need = Pick<WeaponDef, 'id' | 'name' | 'cls' | 'price' | 'blurb' | 'dmg' | 'armorPen' | 'rangeMod' | 'cycle' | 'mag' | 'reserve' | 'reload' | 'speed' | 'spread' | 'fire'>;
const SLOT: Record<WeaponClass, Slot> = { knife: 3, pistol: 2, smg: 1, heavy: 1, rifle: 1, sniper: 1, taser: 5, nade: 4 };
const CLS: Record<WeaponClass, Partial<WeaponDef>> = {
  knife: { reward: 1500 }, nade: { reward: 300 }, taser: { reward: 100 },
  pistol: { draw: 0.9, jump: 110, apex: 45, recover: 0.35, recoverCrouch: 0.29, pen: 1, tag: 0.65 },
  smg: { auto: true, reward: 600, draw: 0.9, jump: 75, apex: 30, recover: 0.36, recoverCrouch: 0.27, pen: 1, tag: 0.6 },
  heavy: { reward: 900, draw: 1, jump: 70, apex: 30, recover: 0.46, recoverCrouch: 0.4, pen: 1, tag: 0.45 },
  rifle: { auto: true, draw: 1.05, jump: 220, apex: 110, recover: 0.4, recoverCrouch: 0.32, pen: 2, tag: 0.42 },
  sniper: { draw: 1.2, jump: 250, apex: 160, recover: 0.35, recoverCrouch: 0.25, pen: 2.5, tag: 0.35 },
};

/** `speed` e `range` em unidades Source, como nos scripts do jogo. */
function gun(o: Need & Partial<WeaponDef>): WeaponDef {
  const s = SPRAY[o.id];
  const w: WeaponDef = {
    slot: SLOT[o.cls], reward: 300, head: 4, range: 8192, auto: false, draw: 1, crouch: 0, stand: 0, move: 0, jump: 0, apex: 0,
    recover: 0.35, recoverCrouch: 0.3, pen: 0, tag: 0.5, pattern: [[0, 0]], ...CLS[o.cls],
    ...(s && { stand: s.stand - o.spread, crouch: s.crouch - o.spread, move: s.run - s.stand, pattern: s.spray.map(([x, y]): [number, number] => [x * SPRAY_DEG, y * SPRAY_DEG]) }),
    ...o,
  };
  w.pattern = w.pattern.map(([x, y]) => [x * RECOIL_X, y * RECOIL_Y]);
  w.speed *= U; w.range *= U; if (w.zoomSpeed) w.zoomSpeed *= U;
  return w;
}

const list: WeaponDef[] = [
  gun({ id: 'knife', name: 'Faca', cls: 'knife', price: 0, blurb: 'Pelas costas, o golpe forte mata.', dmg: 40, armorPen: 0.85, rangeMod: 1, cycle: 0.5, mag: 0, reserve: 0, reload: 0, speed: 250, spread: 0, fire: 0, auto: true, draw: 0.6 }),
  gun({ id: 'zeus', name: 'Zeus x27', cls: 'taser', price: 200, blurb: 'Uma carga. Mata encostado.', dmg: 500, armorPen: 1, rangeMod: 0.0049, range: 230, cycle: 0.15, mag: 1, reserve: 0, reload: 0, speed: 220, spread: 2, fire: 0, draw: 0.8 }),

  // -------------------------------------------------------------- pistolas
  gun({ id: 'glock', name: 'Glock-18', cls: 'pistol', price: 200, blurb: 'Pente de 20 e rajada no botão direito.', dmg: 30, armorPen: 0.47, rangeMod: 0.85, cycle: 0.15, mag: 20, reserve: 120, reload: 2.27, speed: 240,
    spread: 2, crouch: 4.2, stand: 5.6, move: 12, fire: 26, alt: 'burst', pattern: pat(20, 5, 9, 0.8, 9, 0.2) }),
  gun({ id: 'usp', name: 'USP-S', cls: 'pistol', price: 200, blurb: 'Silenciada e precisa no primeiro tiro.', dmg: 35, armorPen: 0.505, rangeMod: 0.91, cycle: 0.17, mag: 12, reserve: 24, reload: 2.17, speed: 240,
    spread: 1.5, crouch: 3.68, stand: 4.9, move: 13.87, fire: 29, silenced: true, alt: 'silencer', pattern: pat(12, 5, 8, 0.6, 9, 0.2) }),
  gun({ id: 'p2000', name: 'P2000', cls: 'pistol', price: 200, blurb: 'Pistola inicial CT com mais munição.', dmg: 35, armorPen: 0.505, rangeMod: 0.91, cycle: 0.17, mag: 13, reserve: 52, reload: 2.2, speed: 240,
    spread: 2, crouch: 3.68, stand: 4.9, move: 13.87, fire: 30, pattern: pat(13, 5.4, 8, 0.6, 9, 0.2) }),
  gun({ id: 'dualies', name: 'Dual Berettas', cls: 'pistol', price: 300, blurb: 'Duas pistolas, 30 tiros.', dmg: 38, armorPen: 0.575, rangeMod: 0.79, cycle: 0.12, mag: 30, reserve: 120, reload: 3.77, speed: 240,
    spread: 2, crouch: 9, stand: 12, move: 14, fire: 20, pattern: pat(30, 6, 10, 0.9, 10, 0.3) }),
  gun({ id: 'p250', name: 'P250', cls: 'pistol', price: 300, blurb: 'Barata e fura colete.', dmg: 38, armorPen: 0.64, rangeMod: 0.9, cycle: 0.15, mag: 13, reserve: 26, reload: 2.2, speed: 240,
    spread: 2, crouch: 6.83, stand: 9.1, move: 13.41, fire: 30, pattern: pat(13, 6, 8, 0.8, 9, 0.3) }),
  gun({ id: 'fiveseven', name: 'Five-SeveN', cls: 'pistol', price: 500, blurb: 'Muita munição e alta penetração.', dmg: 32, armorPen: 0.9115, rangeMod: 0.81, cycle: 0.15, mag: 20, reserve: 100, reload: 2.27, speed: 240,
    spread: 2, crouch: 6.83, stand: 9.1, move: 13.41, fire: 25, pattern: pat(20, 5.6, 9, 0.7, 9, 0.2) }),
  gun({ id: 'tec9', name: 'Tec-9', cls: 'pistol', price: 500, blurb: 'Cadência alta para entrar atirando.', dmg: 33, armorPen: 0.906, rangeMod: 0.79, cycle: 0.12, mag: 18, reserve: 90, reload: 2.57, speed: 240,
    spread: 2, crouch: 7.4, stand: 9.9, move: 13.81, fire: 27, pattern: pat(18, 7, 9, 1, 8, 0.3) }),
  gun({ id: 'cz75', name: 'CZ75-Auto', cls: 'pistol', price: 500, blurb: 'Pistola automática, 12 tiros.', dmg: 31, armorPen: 0.7765, rangeMod: 0.85, cycle: 0.1, mag: 12, reserve: 12, reload: 2.83, speed: 240,
    spread: 3, fire: 12, auto: true, draw: 1.3 }),
  gun({ id: 'deagle', name: 'Desert Eagle', cls: 'pistol', price: 700, blurb: 'Um tiro na cabeça resolve.', dmg: 53, armorPen: 0.932, rangeMod: 0.85, cycle: 0.225, mag: 7, reserve: 35, reload: 2.2, speed: 230,
    spread: 2, crouch: 2.18, stand: 4.2, move: 48.1, fire: 72, jump: 280, apex: 130, recover: 0.6, recoverCrouch: 0.45, pen: 2, tag: 0.45, draw: 1.1, pattern: pat(7, 13, 5, 1.5, 5, 0.7) }),
  gun({ id: 'r8', name: 'Revólver R8', cls: 'pistol', price: 600, blurb: 'Segure para armar o cão. O botão direito atira na hora.', dmg: 86, armorPen: 0.932, rangeMod: 0.94, cycle: 0.5, mag: 8, reserve: 8, reload: 2.27, speed: 220,
    spread: 0.5, crouch: 1.8, stand: 2.4, move: 55, fire: 40, jump: 280, apex: 130, recover: 0.7, recoverCrouch: 0.55, pen: 2, tag: 0.45, draw: 1.1, alt: 'fan', auto: true, pattern: pat(8, 12, 5, 1.2, 5, 0.6) }),

  // ------------------------------------------------------------------ SMGs
  gun({ id: 'mac10', name: 'MAC-10', cls: 'smg', price: 1050, blurb: 'Barata, rápida, feita para correr.', dmg: 29, armorPen: 0.575, rangeMod: 0.8, cycle: 0.075, mag: 30, reserve: 100, reload: 2.57, speed: 240, spread: 0.6, fire: 3.2 }),
  gun({ id: 'mp9', name: 'MP9', cls: 'smg', price: 1250, blurb: 'Cadência altíssima e leve.', dmg: 26, armorPen: 0.6, rangeMod: 0.87, cycle: 0.07, mag: 30, reserve: 120, reload: 2.13, speed: 240, spread: 0.6, fire: 3.6 }),
  gun({ id: 'mp7', name: 'MP7', cls: 'smg', price: 1400, blurb: 'Recuo previsível.', dmg: 29, armorPen: 0.625, rangeMod: 0.85, cycle: 0.08, mag: 30, reserve: 120, reload: 3.13, speed: 220, spread: 0.6, fire: 3 }),
  gun({ id: 'mp5', name: 'MP5-SD', cls: 'smg', price: 1400, blurb: 'Silenciada de fábrica.', dmg: 27, armorPen: 0.625, rangeMod: 0.85, cycle: 0.08, mag: 30, reserve: 120, reload: 2.97, speed: 235,
    spread: 0.6, crouch: 6.2, stand: 9.2, move: 22, fire: 2.8, silenced: true, pattern: pat(30, 3.6, 11, 1.4, 13, 0.1) }),
  gun({ id: 'ump45', name: 'UMP-45', cls: 'smg', price: 1200, blurb: 'Lenta, mas machuca quem tem colete.', dmg: 35, armorPen: 0.65, rangeMod: 0.75, cycle: 0.09, mag: 25, reserve: 100, reload: 3.43, speed: 230, spread: 1, fire: 3.4 }),
  gun({ id: 'p90', name: 'P90', cls: 'smg', price: 2350, reward: 300, blurb: '50 tiros sem recarregar.', dmg: 26, armorPen: 0.69, rangeMod: 0.86, cycle: 0.07, mag: 50, reserve: 100, reload: 3.37, speed: 230, spread: 1, fire: 2.9 }),
  gun({ id: 'bizon', name: 'PP-Bizon', cls: 'smg', price: 1300, blurb: 'Pente cilíndrico de 64 tiros.', dmg: 27, armorPen: 0.575, rangeMod: 0.8, cycle: 0.08, mag: 64, reserve: 120, reload: 2.43, speed: 240, spread: 1, fire: 2.9 }),

  // --------------------------------------------------------------- pesadas
  gun({ id: 'nova', name: 'Nova', cls: 'heavy', price: 1050, blurb: 'Escopeta de bomba, chumbo concentrado.', dmg: 26, armorPen: 0.5, rangeMod: 0.7, range: 3000, cycle: 0.88, mag: 8, reserve: 32, reload: 0.5, shellReload: true, speed: 220,
    spread: 40, crouch: 5.3, stand: 7.05, move: 36.75, fire: 9.7, pellets: 9, pattern: pat(8, 11, 5, 1.6, 4, 0.8) }),
  gun({ id: 'xm1014', name: 'XM1014', cls: 'heavy', price: 2000, reward: 600, blurb: 'Escopeta semiautomática.', dmg: 20, armorPen: 0.8, rangeMod: 0.7, range: 3000, cycle: 0.35, mag: 7, reserve: 32, reload: 0.45, shellReload: true, speed: 215,
    spread: 38, crouch: 6.6, stand: 8.8, move: 40, fire: 8.8, pellets: 6, auto: true, pattern: pat(7, 8, 5, 1.2, 4, 0.8) }),
  gun({ id: 'mag7', name: 'MAG-7', cls: 'heavy', price: 1300, blurb: 'Destrói de perto, some de longe.', dmg: 30, armorPen: 0.75, rangeMod: 0.45, range: 1400, cycle: 0.85, mag: 5, reserve: 32, reload: 2.47, speed: 225,
    spread: 40, crouch: 5.3, stand: 7.05, move: 36.75, fire: 10, pellets: 8, pattern: pat(5, 12, 4, 1.4, 4, 0.8) }),
  gun({ id: 'sawedoff', name: 'Cano Curto', cls: 'heavy', price: 1100, blurb: 'Espalha muito. Só encostado.', dmg: 32, armorPen: 0.75, rangeMod: 0.45, range: 1400, cycle: 0.85, mag: 7, reserve: 32, reload: 0.5, shellReload: true, speed: 210,
    spread: 62, crouch: 5.3, stand: 7.05, move: 36.75, fire: 9.7, pellets: 8, pattern: pat(7, 12, 5, 1.6, 4, 0.8) }),
  gun({ id: 'm249', name: 'M249', cls: 'heavy', price: 5200, reward: 300, blurb: '100 tiros de fogo contínuo.', dmg: 32, armorPen: 0.8, rangeMod: 0.97, cycle: 0.08, mag: 100, reserve: 200, reload: 5.7, speed: 195, spread: 2, fire: 3, auto: true, jump: 220, apex: 110, pen: 2, draw: 1.2 }),
  gun({ id: 'negev', name: 'Negev', cls: 'heavy', price: 1700, reward: 300, blurb: 'Começa solta e vira um laser.', dmg: 35, armorPen: 0.75, rangeMod: 0.97, cycle: 0.075, mag: 150, reserve: 300, reload: 5.7, speed: 150,
    spread: 2, crouch: 7, stand: 10, move: 160, fire: 7, auto: true, jump: 220, apex: 110, pen: 2, draw: 1.2, recover: 0.7, recoverCrouch: 0.6,
    pattern: Array.from({ length: 150 }, (_, i): [number, number] => [Math.sin(i * 0.7) * 0.8 * Math.exp(-i / 9), 6.4 * (1 - Math.exp(-i / 7))]) }),

  // ---------------------------------------------------------------- rifles
  gun({ id: 'galil', name: 'Galil AR', cls: 'rifle', price: 1800, blurb: 'Rifle barato com pente de 35.', dmg: 30, armorPen: 0.775, rangeMod: 0.98, cycle: 0.09, mag: 35, reserve: 90, reload: 3.03, speed: 215, spread: 0.6, fire: 5.8 }),
  gun({ id: 'famas', name: 'FAMAS', cls: 'rifle', price: 1950, blurb: 'Rajada de três no botão direito.', dmg: 30, armorPen: 0.7, rangeMod: 0.96, cycle: 0.09, mag: 25, reserve: 90, reload: 3.3, speed: 220, spread: 0.6, fire: 6.4, alt: 'burst' }),
  gun({ id: 'ak47', name: 'AK-47', cls: 'rifle', price: 2700, blurb: 'Um tiro na cabeça mata, com ou sem capacete.', dmg: 36, armorPen: 0.775, rangeMod: 0.98, cycle: 0.1, mag: 30, reserve: 90, reload: 2.43, speed: 215, spread: 0.6, fire: 7.8, recover: 0.368, recoverCrouch: 0.305 }),
  gun({ id: 'm4a4', name: 'M4A4', cls: 'rifle', price: 2900, blurb: 'Pente de 30 e cadência alta.', dmg: 33, armorPen: 0.7, rangeMod: 0.97, cycle: 0.09, mag: 30, reserve: 90, reload: 3.07, speed: 225, spread: 0.6, fire: 7, recover: 0.35, recoverCrouch: 0.25 }),
  gun({ id: 'm4a1s', name: 'M4A1-S', cls: 'rifle', price: 2900, blurb: 'Silenciada, recuo suave.', dmg: 38, head: 3.475, armorPen: 0.7, rangeMod: 0.94, cycle: 0.1, mag: 20, reserve: 80, reload: 3.07, speed: 225, spread: 0.5, fire: 7, recover: 0.35, recoverCrouch: 0.25, silenced: true, alt: 'silencer' }),
  gun({ id: 'sg553', name: 'SG 553', cls: 'rifle', price: 3000, blurb: 'Luneta e a maior penetração entre os rifles.', dmg: 30, armorPen: 1, rangeMod: 0.98, cycle: 0.09, mag: 30, reserve: 90, reload: 2.77, speed: 210, zoomSpeed: 150, spread: 0.6, fire: 8, zoom: [2.41], scope: 'optic' }),
  gun({ id: 'aug', name: 'AUG', cls: 'rifle', price: 3300, blurb: 'Bullpup com luneta.', dmg: 28, armorPen: 0.9, rangeMod: 0.98, cycle: 0.09, mag: 30, reserve: 90, reload: 3.77, speed: 220, zoomSpeed: 150, spread: 0.5, fire: 7.2, zoom: [2.41], scope: 'optic' }),

  // --------------------------------------------------------------- snipers
  gun({ id: 'ssg08', name: 'SSG 08', cls: 'sniper', price: 1700, blurb: 'Leve. Acerta no alto do pulo.', dmg: 88, armorPen: 0.85, rangeMod: 0.98, cycle: 1.25, mag: 10, reserve: 90, reload: 3.7, speed: 230, zoomSpeed: 230,
    spread: 0.28, crouch: 1.7, stand: 2.3, move: 113, fire: 22, jump: 90, apex: 1, noscope: 26, zoom: [2.75, 7.6], scope: 'full', bolt: true, tag: 0.5 }),
  gun({ id: 'awp', name: 'AWP', cls: 'sniper', price: 4750, reward: 100, blurb: 'Do quadril para cima, acabou.', dmg: 115, armorPen: 0.975, rangeMod: 0.99, cycle: 1.455, mag: 5, reserve: 30, reload: 3.67, speed: 200, zoomSpeed: 100,
    spread: 0.2, crouch: 1.7, stand: 2.0, move: 176.5, fire: 54, noscope: 60, zoom: [2.75, 11.4], scope: 'full', bolt: true, draw: 1.25 }),
  gun({ id: 'g3sg1', name: 'G3SG1', cls: 'sniper', price: 5000, blurb: 'Sniper automática, 20 tiros.', dmg: 80, armorPen: 0.825, rangeMod: 0.98, cycle: 0.25, mag: 20, reserve: 90, reload: 4.67, speed: 215, zoomSpeed: 120,
    spread: 0.3, crouch: 2.8, stand: 3.8, move: 145, fire: 13, noscope: 32, auto: true, zoom: [2.75, 7.6], scope: 'full', pattern: pat(20, 9, 9, 1, 8, 0.3) }),
  gun({ id: 'scar20', name: 'SCAR-20', cls: 'sniper', price: 5000, blurb: 'Sniper automática, 20 tiros.', dmg: 80, armorPen: 0.825, rangeMod: 0.98, cycle: 0.25, mag: 20, reserve: 90, reload: 3.07, speed: 215, zoomSpeed: 120,
    spread: 0.3, crouch: 2.8, stand: 3.8, move: 145, fire: 13, noscope: 32, auto: true, zoom: [2.75, 7.6], scope: 'full', pattern: pat(20, 9, 9, 1, 8, 0.3, 1) }),
];

const nade = (id: string, name: string, price: number, blurb: string): WeaponDef =>
  gun({ id, name, cls: 'nade', price, blurb, dmg: 0, armorPen: 0.6, rangeMod: 1, cycle: 0.6, mag: 0, reserve: 0, reload: 0, draw: 0.65, speed: 245, spread: 0, fire: 0 });
list.push(
  nade('he', 'Explosiva', 300, 'Até 99 de dano.'),
  nade('flash', 'Luz', 200, 'Cega quem olha. Leve até duas.'),
  nade('smoke', 'Fumaça', 300, 'Fecha a visão por 18 segundos.'),
  nade('molotov', 'Molotov', 400, 'Queima o chão por 7 segundos.'),
  nade('inc', 'Incendiária', 500, 'Queima o chão por 5,5 segundos.'),
  nade('decoy', 'Chamariz', 50, 'Imita os tiros da sua arma.'),
);

/**
 * Força do recuo dos fuzis em relação à M4A1-S, que é a referência e a mais leve.
 * A ordem é a do CS:GO; a distância entre eles é menor que a do jogo.
 */
export const RIFLE_KICK: Record<string, number> = { famas: 1.06, galil: 1.1, m4a4: 1.15, aug: 1.2, sg553: 1.28, ak47: 1.35 };
{
  const top = (p: P): number => Math.max(...p.map((q) => q[1])), wide = (p: P): number => Math.max(...p.map((q) => q[0])) - Math.min(...p.map((q) => q[0]));
  const ref = list.find((w) => w.id === 'm4a1s')!.pattern, H = top(ref), L = wide(ref);
  for (const w of list) {
    const k = RIFLE_KICK[w.id]; if (!k) continue;
    // o desenho para os lados continua o de cada arma; a subida é meio a meio com a da M4A1-S
    const h = top(w.pattern), l = wide(w.pattern);
    w.pattern = w.pattern.map(([x, y], i) => [(x / l) * L * k, ((y / h + ref[Math.min(i, ref.length - 1)][1] / H) / 2) * H * k]);
  }
  for (const w of list) if (w.cls === 'rifle') w.pattern = w.pattern.map(([x, y]) => [x * RIFLE_X, y]);
}

export const WEAPONS: Record<string, WeaponDef> = Object.fromEntries(list.map((w) => [w.id, w]));
WEAPONS.c4 = { ...WEAPONS.knife, id: 'c4', name: 'C4', dmg: 0, draw: 0.45 };
export const WEAPON_LIST = list;
export const NADES = ['he', 'flash', 'smoke', 'molotov', 'inc', 'decoy'] as const;
export type NadeId = (typeof NADES)[number];
export const NADE_MAX: Record<NadeId, number> = { he: 1, flash: 2, smoke: 1, molotov: 1, inc: 1, decoy: 1 };
export const NADE_TOTAL = 4;
export const noNades = (): Record<NadeId, number> => ({ he: 0, flash: 0, smoke: 0, molotov: 0, inc: 0, decoy: 0 });

/** O que só um lado compra: 0 = TR, 1 = CT. O resto é dos dois. */
const ONLY: Record<string, 0 | 1> = {
  glock: 0, tec9: 0, mac10: 0, sawedoff: 0, galil: 0, ak47: 0, sg553: 0, g3sg1: 0, molotov: 0,
  usp: 1, p2000: 1, fiveseven: 1, mp9: 1, mag7: 1, famas: 1, m4a4: 1, m4a1s: 1, aug: 1, scar20: 1, inc: 1, kit: 1,
};
export const SIDE_NAME = ['TR', 'CT'] as const;
export const sells = (side: number, item: string): boolean => (ONLY[item] ?? side) === side;

export interface GearDef { id: string; name: string; price: number; blurb: string }
export const GEAR: GearDef[] = [
  { id: 'vest', name: 'Colete', price: 650, blurb: 'Reduz o dano no corpo.' },
  { id: 'helmet', name: 'Colete e capacete', price: 1000, blurb: 'Também protege a cabeça.' },
  { id: 'kit', name: 'Kit de desarme', price: 400, blurb: 'Desarma em 5 s em vez de 10 s.' },
];

/** Preço do equipamento para quem já tem parte dele: só o capacete sai por 350, e refazer o colete de quem tem capacete, por 650. 0 = nada a comprar. */
export function gearPrice(p: { armor: number; helmet: boolean; kit: boolean }, id: string): number {
  if (id === 'kit') return p.kit ? 0 : 400;
  if (id === 'vest') return p.armor >= 100 ? 0 : 650;
  return p.armor >= 100 ? (p.helmet ? 0 : 350) : p.helmet ? 650 : 1000;
}

/** Ordem de armas da Corrida Armada. */
export const GUN_LADDER = ['mp9', 'mac10', 'mp7', 'ump45', 'p90', 'nova', 'xm1014', 'galil', 'famas', 'ak47', 'm4a4', 'm4a1s', 'sg553', 'aug', 'ssg08', 'awp', 'deagle', 'fiveseven', 'glock', 'knife'];

/** Dano após distância, antes de hitbox e colete. */
export function rangedDamage(w: WeaponDef, d: number): number {
  return d > w.range ? 0 : w.dmg * Math.pow(w.rangeMod, d / 12.7);
}
