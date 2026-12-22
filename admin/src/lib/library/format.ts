import { formatInstant, formatNumber, translate, type Lang, type Text } from '../i18n/translate.ts';
import type { Entry, LoanView, Status } from './types.ts';

const DAY = 86_400_000;

/** `2026-12-12` → `12 dicembre` */
export function formatDay(isoDate: string, lang: Lang): string {
	return formatInstant(lang, `${isoDate}T00:00:00Z`, { day: 'numeric', month: 'long', timeZone: 'UTC' });
}

/** `2026-12-12` → `12 dicembre 2026` */
export function formatDate(isoDate: string, lang: Lang): string {
	const full = { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' } as const;
	return formatInstant(lang, `${isoDate}T00:00:00Z`, full);
}

export function addDays(isoDate: string, days: number): string {
	return new Date(Date.parse(`${isoDate}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
}

export function todayIso(): string {
	return new Date().toISOString().slice(0, 10);
}

/** Minuscolo e senza accenti, per confrontare i testi nella ricerca. */
export function normalize(text: string): string {
	return text
		.toLowerCase()
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '');
}

/**
 * Iniziale del cognome del primo autore, cioè della sua ultima parola: l'ordine degli scaffali veri.
 * "#" se l'autore manca (un libro appena scansionato) o non comincia con una lettera.
 */
export function surnameLetter(author: string): string {
	const first = author.split(',')[0] ?? '';
	const letter = normalize(first.trim().split(/\s+/).at(-1) ?? '')
		.charAt(0)
		.toUpperCase();
	return /^[A-Z]$/.test(letter) ? letter : '#';
}

export const STATUS_LABEL = {
	available: 'Disponibile',
	loan: 'In prestito',
	late: 'In ritardo'
} as const satisfies Record<Status, Text>;

/** Chi ha il libro; con più copie fuori, il più urgente e quanti altri. */
function borrower(loans: LoanView[], lang: Lang): string {
	const first = loans[0]?.reader?.name ?? '';
	if (!first || loans.length === 1) return first;
	return loans.length === 2
		? translate(lang, '{name} e un altro', { name: first })
		: translate(lang, '{name} e altri {n}', { name: first, n: loans.length - 1 });
}

/** Il dettaglio accanto allo stato: chi ha il libro e quando torna. Niente, se è sullo scaffale. */
export function statusNote(
	{ book, loans, status }: Entry,
	today: string,
	lang: Lang
): { who: string; when: string; urgent: boolean } | null {
	if (book.dueBack === null) return null;
	const who = borrower(loans, lang);
	return status === 'late'
		? {
				who,
				when: translate(lang, 'doveva tornare il {day}', { day: formatDay(book.dueBack, lang) }),
				urgent: true
			}
		: { who, when: dueNote(book.dueBack, today, lang), urgent: false };
}

/** Le due scorciatoie del banco, sotto la ricerca: cosa è fuori e chi richiamare. */
export function deskShortcuts(
	{ onLoan, late }: { onLoan: number; late: number },
	lang: Lang
): readonly {
	status: 'loan' | 'late';
	count: string;
	label: string;
}[] {
	return [
		{
			status: 'loan',
			count: formatNumber(lang, onLoan),
			label: translate(lang, onLoan === 1 ? '{n} libro in prestito' : '{n} libri in prestito', {
				n: formatNumber(lang, onLoan)
			})
		},
		{
			status: 'late',
			count: formatNumber(lang, late),
			label: translate(lang, late === 1 ? '{n} prestito in ritardo' : '{n} prestiti in ritardo', {
				n: formatNumber(lang, late)
			})
		}
	] as const;
}

/** La scadenza di un prestito come la si dice al banco. */
export function dueNote(dueOn: string, today: string, lang: Lang): string {
	const day = formatDay(dueOn, lang);
	if (dueOn < today) return translate(lang, 'in ritardo dal {day}', { day });
	if (dueOn === today) return translate(lang, 'scade oggi');
	return translate(lang, 'torna il {day}', { day });
}
