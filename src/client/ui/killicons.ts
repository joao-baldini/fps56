/** Ícones do aviso de morte, desenhados para o jogo. Cada um diz como a eliminação aconteceu. */
const S = 'fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"';
const ICON: Record<string, [string, string]> = {
  blind: ['atirou cego', `<path ${S} d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.8" fill="currentColor"/><path ${S} d="M4.5 20.5 19.5 3.5"/>`],
  air: ['no ar', `<circle cx="13.5" cy="4" r="2.6" fill="currentColor"/><path ${S} stroke-width="2.8" d="M13 8.5 11 14l4.5 2-1 4.5M11 14l-5 1.5M7 8.5l5.5.5 5 2.5"/><path ${S} d="M4 22h5M17 22h3.5"/>`],
  noscope: ['sem luneta', `<circle ${S} cx="12" cy="12" r="8"/><path ${S} d="M12 1.5v7M12 15.5v7M1.5 12h7M15.5 12h7"/><path ${S} stroke-width="2.8" d="M4 20 20 4"/>`],
  smoke: ['pela fumaça', '<path fill="currentColor" d="M6.5 19.5a4.7 4.7 0 0 1-.7-9.350A5.6 5.6 0 0 1 16 7.3a4.5 4.5 0 0 1 4.7 5.2 3.7 3.7 0 0 1-1.2 7z"/><path fill="currentColor" d="M3 6.5a2.3 2.3 0 1 1 4.6 0 2.3 2.3 0 0 1-4.6 0zM18.5 4a1.7 1.7 0 1 1 3.4 0 1.7 1.7 0 0 1-3.4 0z"/>'],
  wall: ['pela parede', `<path fill="currentColor" d="M9 1.5h6v3.6H9zM9 6.3h6v3.2H9zM9 14.5h6v3.2H9zM9 18.9h6v3.6H9z"/><path ${S} d="M1.5 12H21M17 8l4.5 4-4.5 4"/>`],
  hs: ['na cabeça', '<path fill="currentColor" d="M12.5 2.5c-4.7 0-7.8 3-7.8 7.2 0 2.7 1.2 4.3 2.5 5.7v5.6h7.6v-3h2.4c1 0 1.5-.6 1.5-1.5v-2.3l1.8-.7-1.8-3.6c0-4.5-2.2-7.4-6.2-7.4z"/><path d="M0 9.6h9.5M8 6.2 12.7 9.6 8 13" fill="none" stroke="#c8281b" stroke-width="2.6" stroke-linejoin="round"/>'],
  fall: ['morreu sozinho', '<path fill="currentColor" fill-rule="evenodd" d="M12 2c-5.2 0-8.7 3.5-8.7 8.2 0 3 1.4 5.1 3.5 6.4V21h10.4v-4.4c2.1-1.3 3.5-3.4 3.5-6.4C20.7 5.5 17.2 2 12 2zM8.4 8.5a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6zm7.2 0a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6zM12 13.5l-1.4 2.7h2.8z"/>'],
};
export const KILL_KINDS = Object.keys(ICON);
export const killIcon = (k: string): string => `<svg class="ki" viewBox="0 0 24 24" role="img" aria-label="${ICON[k][0]}"><title>${ICON[k][0]}</title>${ICON[k][1]}</svg>`;
