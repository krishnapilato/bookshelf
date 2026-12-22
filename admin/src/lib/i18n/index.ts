/** I testi dell'interfaccia nella lingua di chi guarda: `page` è diversa per ogni richiesta, anche sul server. */
import { page } from '$app/state';
import { translate, translateAny, type Lang, type Text } from './translate.ts';

export function lang(): Lang {
	return page.data.lang ?? 'it';
}

export function t(text: Text, values?: Record<string, string | number>): string {
	return translate(lang(), text, values);
}

/** Un testo che arriva dal server: l'errore di un modulo, il nome di un gruppo. */
export function tAny(text: string): string {
	return translateAny(lang(), text);
}
