import type { GameMap } from './maps/builder.ts';

export type ModeId = 'duelo' | 'bomba' | 'mata' | 'corrida' | 'treino';

export interface ModeDef {
  id: ModeId;
  name: string;
  blurb: string;
  rules: string[];
  /** Tipo de mapa e número de jogadores; bots completam as vagas. */
  maps: GameMap['kind'];
  size: number;
  /** Alvos que não atiram, sem fim de partida. */
  train: boolean;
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
    maps: 'duelo', size: 2, train: false, rounds: true, bomb: false, dm: false, ladder: false, target: 7, freeze: 3, roundTime: 75, respawn: 0,
  },
  bomba: {
    id: 'bomba', name: 'Bomba', blurb: 'Um planta, o outro defende dois pontos. Blefe e rotação.',
    rules: ['Primeiro a vencer 7 rodadas', 'Segure E para plantar ou desarmar', 'A bomba explode em 40 segundos'],
    maps: 'grande', size: 2, train: false, rounds: true, bomb: true, dm: false, ladder: false, target: 7, freeze: 3, roundTime: 90, respawn: 0,
  },
  mata: {
    id: 'mata', name: 'Mata-mata', blurb: '12 jogadores, 6 contra 6. Renasce na hora com qualquer arma.',
    rules: ['A equipe que fizer 200 eliminações vence, ou 10 minutos', 'Compra liberada com B', 'Eliminar devolve 50 de vida e enche o pente'],
    maps: 'grande', size: 12, train: false, rounds: false, bomb: false, dm: true, ladder: false, target: 200, freeze: 3, roundTime: 600, respawn: 1.5,
  },
  corrida: {
    id: 'corrida', name: 'Corrida Armada', blurb: 'Cada eliminação troca sua arma. Termine com a faca.',
    rules: ['20 armas, da MP9 até a faca', 'Morrer na faca faz perder um nível', 'Sem compra e sem pausa'],
    maps: 'duelo', size: 2, train: false, rounds: false, bomb: false, dm: false, ladder: true, target: 20, freeze: 3, roundTime: 600, respawn: 1.5,
  },
  treino: {
    id: 'treino', name: 'Treino', blurb: 'Alvos sem parar e painéis na parede para ajustar mira e arma.',
    rules: ['Os alvos não atiram', 'Clique nos painéis da parede atrás de você', 'Compra liberada com B'],
    maps: 'treino', size: 1, train: true, rounds: false, bomb: false, dm: true, ladder: false, target: 1e9, freeze: 0, roundTime: 1e9, respawn: 0.35,
  },
};
export const MODE_LIST = Object.values(MODES);
