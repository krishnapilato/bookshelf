/**
 * Tema e lingua, scelti nel pannello del profilo o sotto l'accesso. Stanno in un cookie, così la pagina arriva dal server già
 * giusta, senza un lampo di quella sbagliata. Nessun cookie: come il computer.
 */
import type { Lang } from '../i18n/translate.ts';

export type Theme = 'system' | 'light' | 'dark';

/** Ciò che si ricarica quando si cambia tema o lingua: solo queste scelte, non il catalogo. */
export const PREFERENCES = 'gestionale:preferenze';
export const THEME_COOKIE = 'tema';
export const LANG_COOKIE = 'lingua';

export function readTheme(cookie: string | undefined): Theme {
	return cookie === 'light' || cookie === 'dark' ? cookie : 'system';
}

/** Quella scelta; se no la prima lingua del browser che c'è anche qui; altrimenti l'italiano, come nell'app. */
export function chooseLang(cookie: string | undefined, acceptLanguage: string | null): Lang {
	if (cookie === 'it' || cookie === 'en') return cookie;
	const known = /(?:^|,)\s*(it|en)\b/i.exec(acceptLanguage ?? '');
	return known?.[1]?.toLowerCase() === 'en' ? 'en' : 'it';
}
