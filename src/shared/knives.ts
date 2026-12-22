/** Aparência da faca: não muda dano, alcance nem velocidade. */
export const KNIVES: Record<string, string> = {
  padrao: 'Faca padrão', baioneta: 'Baioneta', butterfly: 'Butterfly', karambit: 'Karambit',
  esqueleto: 'Faca Esqueleto', nomade: 'Faca Nômade', combate: 'M9 Baioneta', adagas: 'Adagas Sombrias',
};
export const KNIFE_IDS = Object.keys(KNIVES);
export const knifeId = (s: unknown): string => (typeof s === 'string' && Object.hasOwn(KNIVES, s) ? s : 'padrao');
