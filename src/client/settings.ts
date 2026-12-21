export interface Settings { name: string; sens: number; volume: number; quality: 'baixa' | 'media' | 'alta'; holdAds: boolean; crossColor: string; crossSize: number; crossGap: number; crossThick: number; crossDot: boolean; crossDyn: boolean; map: string; mode: string; diff: string }
export const DEFAULTS: Settings = { name: 'Você', sens: 1.6, volume: 0.6, quality: 'alta', holdAds: false, crossColor: '#5dff7f', crossSize: 6, crossGap: 3, crossThick: 2, crossDot: false, crossDyn: true, map: 'poeira', mode: 'duelo', diff: 'medio' };
const KEY = 'rixa:v1';
export const settings: Settings = { ...DEFAULTS };
try { Object.assign(settings, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* armazenamento indisponível: segue com o padrão */ }
export function save(): void { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* idem */ } }
