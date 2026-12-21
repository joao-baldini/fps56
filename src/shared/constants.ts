/** Todas as medidas são em metros. U converte unidades Source (1u = 1 polegada). */
export const U = 0.0254;

export const TICK_RATE = 64;
export const DT = 1 / TICK_RATE;

export const HULL = 16 * U;            // meia-largura do jogador
export const STAND_H = 72 * U;
export const CROUCH_H = 54 * U;
export const EYE_STAND = 64 * U;
export const EYE_CROUCH = 46 * U;
export const STEP_H = 18 * U;

export const GRAVITY = 800 * U;
export const JUMP_V = 302 * U;
export const ACCEL = 5.5;
export const FRICTION = 5.2;
export const STOP_SPEED = 80 * U;
export const AIR_ACCEL = 12;
export const AIR_WISH = 30 * U;
export const WALK_MUL = 0.52;
export const CROUCH_MUL = 0.34;
export const RUN_SPEED = 250 * U;

/** Quanto do recuo aparece na câmera (o resto só desloca as balas), como no CS. */
export const VIEW_TRACK = 0.45;

export const Btn = {
  FWD: 1, BACK: 2, LEFT: 4, RIGHT: 8, JUMP: 16, CROUCH: 32, WALK: 64,
  FIRE: 128, ALT: 256, RELOAD: 512, USE: 1024,
} as const;

export const MAX_MONEY = 16000;
