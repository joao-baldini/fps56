import { Btn, DT } from './constants.ts';
import { angDiff, anglesTo, rng, v3, type Vec3 } from './math.ts';
import { eyePos, type Cmd } from './player.ts';
import type { World } from './world.ts';
import type { Brain, Client, Match } from './match.ts';

/** Regras da sala de treino; os painéis da parede mexem direto aqui. */
export interface TrainOpts { count: number; arc: 90 | 180 | 240; dist: 'perto' | 'medio' | 'longe' | 'misto'; move: 'parado' | 'lados' | 'tudo'; armor: boolean; head: boolean; ammo: boolean }
export const TRAIN: TrainOpts = { count: 10, arc: 180, dist: 'medio', move: 'parado', armor: true, head: false, ammo: false };
const RANGE = { perto: [7, 12], medio: [12, 21], longe: [21, 31], misto: [7, 31] } as const;

/** Lugar livre para um alvo novo, dentro do arco e da distância escolhidos. */
export function targetSpot(w: World, o: TrainOpts, taken: Vec3[], r: () => number): { pos: Vec3; yaw: number } {
  const [a, b] = RANGE[o.dist]; let best = v3(0, 0, -a), bd = -1;
  for (let i = 0; i < 12 && bd < 2.2; i++) {
    // sorteio uniforme na área, não no raio: longe não fica vazio
    const t = ((r() - 0.5) * o.arc * Math.PI) / 180, d = Math.sqrt(a * a + r() * (b * b - a * a)), x = -Math.sin(t) * d, z = -Math.cos(t) * d;
    if (Math.abs(x) > 31.5 || Math.abs(z) > 31.5) continue;
    const near = Math.min(99, ...taken.map((q) => Math.hypot(q.x - x, q.z - z))); if (near > bd) { bd = near; best = v3(x, w.ground(v3(x, 5, z), 8).pos.y - 0.05, z); }
  }
  return { pos: best, yaw: Math.atan2(best.x, best.z) };
}

/** Alvo: não atira. Parado, de um lado para o outro (ADAD) ou também agachando e pulando. */
export class Dummy implements Brain {
  private r: () => number; private seq = 0; private home = v3(); private dir = 1; private flipAt = 0; private duckAt = 0; private jump = false;
  constructor(seed: number) { this.r = rng(seed * 917 + 5); }
  onRound(m: Match, c: Client): void { this.home = { ...c.p.pos }; this.dir = this.r() < 0.5 ? -1 : 1; this.flipAt = m.time + this.r() * 0.5; this.duckAt = m.time + 1 + this.r() * 3; }
  think(m: Match, c: Client): Cmd {
    const p = c.p, t = m.time, mode = m.train.move; let b = 0, yaw = p.yaw; const you = m.clients.values().next().value!.p;
    yaw += angDiff(anglesTo(eyePos(p), eyePos(you)).yaw, yaw) * DT * 8;
    if (mode !== 'parado') {
      const off = (p.pos.x - this.home.x) * Math.cos(yaw) - (p.pos.z - this.home.z) * Math.sin(yaw);
      if (t > this.flipAt || off * this.dir > 1.6) { this.dir = off * this.dir > 1.6 ? -Math.sign(off) : -this.dir; this.flipAt = t + 0.25 + this.r() * 0.6; }
      b |= this.dir > 0 ? Btn.RIGHT : Btn.LEFT;
      if (mode === 'tudo') { if (t > this.duckAt + 0.5) { this.duckAt = t + 0.6 + this.r() * 2; this.jump = this.r() < 0.35; } else if (t > this.duckAt) b |= this.jump ? Btn.JUMP : Btn.CROUCH; }
    }
    return { seq: ++this.seq, b, yaw, pitch: 0, sel: '', rt: m.tickN };
  }
}
