export type ModeId = 'duelo' | 'bomba' | 'mata' | 'corrida';

export interface ModeDef {
  id: ModeId;
  name: string;
  blurb: string;
  rules: string[];
  rounds: boolean;
  bomb: boolean;
  /** Mata-mata: renasce com o kit escolhido e troca de arma quando quiser. */
  dm: boolean;
  ladder: boolean;
  /** Rodadas ou eliminações para vencer. */
  target: number;
  freeze: number;
  roundTime: number;
  respawn: number;
}

export const MODES: Record<ModeId, ModeDef> = {
  duelo: {
    id: 'duelo', name: 'Duelo', blurb: 'Rodadas de uma vida, com tudo grátis. Quem sobreviver pontua.',
    rules: ['Primeiro a vencer 7 rodadas', 'Todas as armas liberadas, colete e capacete', 'Troca de lado na metade'],
    rounds: true, bomb: false, dm: false, ladder: false, target: 7, freeze: 8, roundTime: 75, respawn: 0,
  },
  bomba: {
    id: 'bomba', name: 'Bomba', blurb: 'Um planta, o outro defende dois pontos. Blefe e rotação.',
    rules: ['Primeiro a vencer 7 rodadas', 'Segure E para plantar ou desarmar', 'A bomba explode em 40 segundos'],
    rounds: true, bomb: true, dm: false, ladder: false, target: 7, freeze: 12, roundTime: 90, respawn: 0,
  },
  mata: {
    id: 'mata', name: 'Mata-mata', blurb: 'Renasce na hora e qualquer arma é de graça. Bom para aquecer.',
    rules: ['25 eliminações ou 6 minutos', 'Compra liberada com B', 'Eliminar devolve 50 de vida e enche o pente'],
    rounds: false, bomb: false, dm: true, ladder: false, target: 25, freeze: 3, roundTime: 360, respawn: 1.5,
  },
  corrida: {
    id: 'corrida', name: 'Corrida Armada', blurb: 'Cada eliminação troca sua arma. Termine com a faca.',
    rules: ['20 armas, da MP9 até a faca', 'Morrer na faca faz perder um nível', 'Sem compra e sem pausa'],
    rounds: false, bomb: false, dm: false, ladder: true, target: 20, freeze: 3, roundTime: 600, respawn: 1.5,
  },
};
export const MODE_LIST = Object.values(MODES);
