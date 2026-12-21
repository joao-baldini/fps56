/**
 * @license
 * @unsurf/cs-movement — Counter-Strike style movement physics
 * Copyright 2026 unsurf
 * SPDX-License-Identifier: Apache-2.0
 */
// Modificado para o RIXA: caminhos de importação `.ts`; sem as partes que dependem de tela.

// Public surface. The simulation core (vec3, constants, physics/*, player/*,
// PlayerController.tick) is renderer-agnostic and runs headless in node. The
// only browser-dependent pieces are PlayerController.bindInput and
// loadSettings/saveSettings — call those from a DOM environment or not at all.

export * from './math/vec3.ts';
export * from './constants.ts';

export * from './physics/Friction/Friction.ts';
export * from './physics/Friction/Friction.config.ts';
export * from './physics/Accelerate/Accelerate.ts';
export * from './physics/Accelerate/Accelerate.config.ts';
export type { AccelerateModifiers } from './physics/Accelerate/Accelerate.types.ts';
export * from './physics/AirAccelerate/AirAccelerate.ts';
export * from './physics/AirAccelerate/AirAccelerate.config.ts';
export * from './physics/ClipVelocity/ClipVelocity.ts';
export * from './physics/ClipVelocity/ClipVelocity.config.ts';
export * from './physics/Stamina/Stamina.ts';
export * from './physics/PerfBonus/PerfBonus.ts';
export * from './physics/Collision/Collision.ts';
export * from './physics/Collision/Collision.config.ts';
export * from './physics/World/World.ts';

export type * from './settings/Settings.types.ts';
export { DEFAULT_SETTINGS } from './settings/Settings.config.ts';

export * from './player/Jump/Jump.config.ts';
export * from './player/Duck/Duck.config.ts';
export * from './player/Ladder/Ladder.config.ts';
export * from './player/StepMove/StepMove.config.ts';
export * from './player/TryPlayerMove/TryPlayerMove.config.ts';
export * from './player/CategorizePosition/CategorizePosition.config.ts';
export * from './player/MouseInput/MouseInput.config.ts';
export * from './player/PlayerController.ts';
