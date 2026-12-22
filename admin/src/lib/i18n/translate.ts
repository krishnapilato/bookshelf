/** Italiano e inglese, come l'app. Nel codice si scrive l'italiano: l'inglese si cerca in `en.ts`. */
import { EN } from './en.ts';

export type Lang = 'it' | 'en';
export type Text = keyof typeof EN;

const LOCALE = { it: 'it-IT', en: 'en-GB' } as const;
const english: Partial<Record<string, string>> = EN;

/** Un testo che arriva dal server (l'errore di un modulo): se non è nell'elenco resta com'è. */
export function translateAny(lang: Lang, text: string): string {
	return lang === 'en' ? (english[text] ?? text) : text;
}

/** `{nome}` nel testo prende il valore con quel nome. */
export function translate(lang: Lang, text: Text, values: Record<string, string | number> = {}): string {
	return translateAny(lang, text).replace(/\{(\w+)\}/g, (hole, name: string) => String(values[name] ?? hole));
}

export function formatNumber(lang: Lang, value: number): string {
	return new Intl.NumberFormat(LOCALE[lang]).format(value);
}

export function formatInstant(lang: Lang, when: Date | string, options: Intl.DateTimeFormatOptions): string {
	return new Intl.DateTimeFormat(LOCALE[lang], options).format(new Date(when));
}
