export type ModeId = 'duelo' | 'bomba' | 'mata' | 'corrida';

export interface ModeDef {
  id: ModeId;
  name: string;
  blurb: string;
  rules: string[];
  rounds: boolean;
  economy: boolean;
  bomb: boolean;
  /** Compra liberada e gratuita. */
  freeBuy: boolean;
  ladder: boolean;
  /** Rodadas ou eliminações para vencer. */
  target: number;
  freeze: number;
  roundTime: number;
  respawn: number;
}

export const MODES: Record<ModeId, ModeDef> = {
  duelo: {
    id: 'duelo', name: 'Duelo', blurb: 'Rodadas de uma vida, com economia. Quem sobreviver pontua.',
    rules: ['Primeiro a vencer 7 rodadas', 'Compra no início da rodada', 'Troca de lado na metade'],
    rounds: true, economy: true, bomb: false, freeBuy: false, ladder: false, target: 7, freeze: 12, roundTime: 75, respawn: 0,
  },
  bomba: {
    id: 'bomba', name: 'Bomba', blurb: 'Um planta, o outro defende dois pontos. Blefe e rotação.',
    rules: ['Primeiro a vencer 7 rodadas', 'Segure E para plantar ou desarmar', 'A bomba explode em 35 segundos'],
    rounds: true, economy: true, bomb: true, freeBuy: false, ladder: false, target: 7, freeze: 12, roundTime: 90, respawn: 0,
  },
  mata: {
    id: 'mata', name: 'Mata-mata', blurb: 'Renasce na hora e qualquer arma é de graça. Bom para aquecer.',
    rules: ['25 eliminações ou 6 minutos', 'Compra liberada com B', 'Eliminar devolve 50 de vida e enche o pente'],
    rounds: false, economy: false, bomb: false, freeBuy: true, ladder: false, target: 25, freeze: 3, roundTime: 360, respawn: 1.5,
  },
  corrida: {
    id: 'corrida', name: 'Corrida Armada', blurb: 'Cada eliminação troca sua arma. Termine com a faca.',
    rules: ['15 armas, da MP9 até a faca', 'Morrer na faca faz perder um nível', 'Sem compra e sem pausa'],
    rounds: false, economy: false, bomb: false, freeBuy: false, ladder: true, target: 15, freeze: 3, roundTime: 600, respawn: 1.5,
  },
};
export const MODE_LIST = Object.values(MODES);
