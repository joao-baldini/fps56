import { STEP_H } from '../shared/constants.ts';

// Filtra s? a altura dos p?s. Agachar e levantar continuam seguindo o jogador.
export class StairCamera {
  private last?: number;
  private offset = 0;

  height(y: number, grounded: boolean, dt: number): number {
    const step = y - (this.last ?? y);
    this.last = grounded ? y : undefined;
    if (!grounded || Math.abs(step) > STEP_H + 0.001) {
      this.offset = 0;
    } else {
      const residual = (this.offset - step) * Math.exp(-dt / 0.055);
      this.offset = Math.max(-0.22, Math.min(0.22, residual));
    }
    return y + this.offset;
  }
}
