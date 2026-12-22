export type Difficulty = 'facil' | 'medio' | 'dificil' | 'pro';

export interface Skill {
  name: string;
  /** Tempo até reagir a um alvo novo (s). */
  react: number;
  /** Erro médio de mira (graus) e velocidade de correção. */
  err: number; gain: number; turn: number;
  head: number;
  recoil: number;
  hear: number;
  nade: number;
  stop: number;
  /** Jogo de equipe: chance de seguir o plano, checar ângulos, recuar e usar as informações dos outros. */
  mind: number;
}

export const SKILLS: Record<Difficulty, Skill> = {
  facil: { name: 'Fácil', react: 0.55, err: 2.6, gain: 5, turn: 200, head: 0.12, recoil: 0.25, hear: 0.6, nade: 0.15, stop: 0.35, mind: 0.35 },
  medio: { name: 'Médio', react: 0.36, err: 1.5, gain: 8, turn: 320, head: 0.35, recoil: 0.55, hear: 0.85, nade: 0.45, stop: 0.75, mind: 0.65 },
  dificil: { name: 'Difícil', react: 0.25, err: 0.85, gain: 12, turn: 480, head: 0.6, recoil: 0.8, hear: 1, nade: 0.7, stop: 0.95, mind: 0.9 },
  pro: { name: 'Profissional', react: 0.225, err: 0.74, gain: 13, turn: 510, head: 0.61, recoil: 0.82, hear: 0.96, nade: 0.85, stop: 0.94, mind: 0.96 },
};

// Escalações da HLTV consultadas em 22/12/2026.
export const PRO_TEAMS: Record<string,string[]> = {
  FURIA: ['FalleN','yuurih','YEKINDAR','KSCERATO','molodoy'],
  Vitality: ['apEX','ropz','ZywOo','flameZ','mezii'],
  NAVI: ['Aleksib','iM','b1t','w0nderful','makazze'],
  MOUZ: ['torzsi','Spinx','xertioN','PR','xelex'],
  FaZe: ['frozen','Twistzz','Neityu','jcobbb','JBOEN'],
};

const NAMES = ['Zeca', 'Tonho', 'Bia', 'Caju', 'Nina', 'Dudu', 'Preta', 'Juca', 'Lia', 'Baiano', 'Rafa', 'Mandi', 'Tainá', 'Beto', 'Iara', 'Nando'];
/** Nome que ninguém na partida usa. */
export function botName(used: string[] = []): string { const l = NAMES.filter((n) => !used.includes(n)); return l[Math.floor(Math.random() * l.length)] ?? `Bot ${used.length}`; }
