/**
 * @license
 * @unsurf/cs-movement — Counter-Strike style movement physics
 * Copyright 2026 unsurf
 * SPDX-License-Identifier: Apache-2.0
 */
// Modificado para o RIXA: padrões do CS:GO competitivo (o original usa os de servidores KZ).
import { CROUCH_SPEED, RUN_SPEED, WALK_SPEED } from '../constants.ts';
import { M_YAW } from '../player/MouseInput/MouseInput.config.ts';
import { DEFAULT_STAMINA_SETTINGS } from '../physics/Stamina/Stamina.config.ts';
import { DEFAULT_PERF_SETTINGS } from '../physics/PerfBonus/PerfBonus.config.ts';
import type { Settings } from './Settings.types.ts';

export const DEFAULT_SETTINGS: Settings = {
  sensitivity: 1.5,
  mYaw: M_YAW,
  fov: 90,
  tickRate: 64,
  autobhop: false,
  bhopSpeedClamp: true,
  noPrestrafe: true,
  airAccelerate: 12,
  runSpeed: RUN_SPEED,
  walkSpeed: WALK_SPEED,
  crouchSpeed: CROUCH_SPEED,
  showSpeed: true,
  showFps: true,
  showDebug: true,
  viewPunch: true,
  crosshair: {
    color: '#00ff00',
    size: 6,
    thickness: 2,
    gap: 4,
    outline: true,
    dot: false,
    tStyle: false,
  },
  stamina: { ...DEFAULT_STAMINA_SETTINGS, enabled: true },
  perf: { ...DEFAULT_PERF_SETTINGS },
};
