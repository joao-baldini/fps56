import type { GameMap } from './maps/builder.ts';

export type ModeId = 'duelo' | 'bomba' | 'tdm' | 'mata' | 'corrida' | 'practice' | 'treino';

export interface ModeDef {
  id: ModeId;
  name: string;
  blurb: string;
  rules: string[];
  /** Tipo de mapa e número de jogadores; bots completam as vagas. */
  maps: GameMap['kind'] | 'todos';
  size: number;
  /** Aceita equipes de qualquer tamanho e número de rodadas. */
  custom: boolean;
  /** Alvos que não atiram, sem fim de partida. */
  train: boolean;
  /** Sozinho em qualquer mapa: voar, comprar em todo lugar e munição sem fim. */
  practice?: boolean;
  rounds: boolean;
  bomb: boolean;
  /** Mata-mata: renasce com o kit escolhido e troca de arma quando quiser. */
  dm: boolean;
  /** Cada um por si: a cor da roupa não quer dizer nada. */
  ffa?: boolean;
  ladder: boolean;
  /** Rodadas ou eliminações para vencer. */
  target: number;
  freeze: number;
  roundTime: number;
  respawn: number;
}

export const MODES: Record<ModeId, ModeDef> = {
  duelo: {
    id: 'duelo', name: 'Duelo', blurb: 'Uma vida por rodada, do 1 contra 1 ao 8 contra 8.',
    rules: ['Primeiro a vencer 7 rodadas', 'Todas as armas liberadas, colete e capacete', 'Troca de lado na metade'],
    maps: 'duelo', size: 2, custom: true, train: false, rounds: true, bomb: false, dm: false, ladder: false, target: 7, freeze: 3, roundTime: 75, respawn: 0,
  },
  bomba: {
    id: 'bomba', name: 'Bomba', blurb: '5 contra 5: plante a bomba num dos dois pontos ou impeça.',
    rules: ['O ataque planta no A ou no B, a defesa impede ou desarma', '5 equipa a C4, G solta, segure E para plantar ou desarmar', 'Y abre o chat geral', 'A bomba explode em 40 segundos'],
    maps: 'bomba', size: 10, custom: true, train: false, rounds: true, bomb: true, dm: false, ladder: false, target: 7, freeze: 3, roundTime: 115, respawn: 0,
  },
  tdm: {
    id: 'tdm', name: 'TDM', blurb: 'Mata-mata em equipe, 6 contra 6. Renasce do lado do seu time.',
    rules: ['A equipe que fizer 200 eliminações vence, ou 10 minutos', 'Troca de ponta na metade do placar', 'Compra liberada com B', 'Eliminar devolve 50 de vida e enche o pente'],
    maps: 'tdm', size: 12, custom: false, train: false, rounds: false, bomb: false, dm: true, ladder: false, target: 200, freeze: 3, roundTime: 600, respawn: 1.5,
  },
  mata: {
    id: 'mata', name: 'Mata-mata', blurb: 'DM com 12 jogadores, cada um por si. Renasce na hora com qualquer arma.',
    rules: ['O primeiro a fazer 30 eliminações vence, ou 10 minutos', 'Todo mundo é inimigo', 'Compra liberada com B', 'Eliminar devolve 50 de vida e enche o pente'],
    maps: 'grande', size: 12, custom: false, train: false, rounds: false, bomb: false, dm: true, ffa: true, ladder: false, target: 30, freeze: 3, roundTime: 600, respawn: 1.5,
  },
  corrida: {
    id: 'corrida', name: 'Corrida Armada', blurb: 'Cada eliminação troca sua arma. Termine com a faca.',
    rules: ['20 armas, da MP9 até a faca', 'Morrer na faca faz perder um nível', 'Sem compra e sem pausa'],
    maps: 'duelo', size: 2, custom: false, train: false, rounds: false, bomb: false, dm: false, ladder: true, target: 20, freeze: 3, roundTime: 600, respawn: 1.5,
  },
  practice: {
    id: 'practice', name: 'Practice', blurb: 'Qualquer mapa só para você: noclip, dinheiro e munição infinitos.',
    rules: ['N liga e desliga o noclip', 'B compra em qualquer lugar, das armas dos dois lados', 'Pente e granadas não acabam', 'Tab adiciona bots se quiser companhia'],
    maps: 'todos', size: 1, custom: false, train: false, practice: true, rounds: false, bomb: false, dm: true, ladder: false, target: 1e9, freeze: 0, roundTime: 1e9, respawn: 0.8,
  },
  treino: {
    id: 'treino', name: 'Treino', blurb: 'Alvos sem parar e painéis na parede para ajustar mira e arma.',
    rules: ['Os alvos não atiram', 'Clique nos painéis da parede atrás de você', 'Compra liberada com B'],
    maps: 'treino', size: 1, custom: false, train: true, rounds: false, bomb: false, dm: true, ladder: false, target: 1e9, freeze: 0, roundTime: 1e9, respawn: 0.35,
  },
};
/** Quem pode ser ferido por quem: a outra equipe, ou todos os outros quando é cada um por si. */
export const rival = (mode: ModeDef, a: { id: number; team: number }, b: { id: number; team: number }): boolean => a.id !== b.id && (!!mode.ffa || a.team !== b.team);
export const MODE_LIST = Object.values(MODES);
