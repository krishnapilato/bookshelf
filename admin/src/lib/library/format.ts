import type { Entry, LoanView } from './types.ts';

const dayAndMonth = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat('it-IT', {
	day: 'numeric',
	month: 'long',
	year: 'numeric',
	timeZone: 'UTC'
});
const DAY = 86_400_000;

/** `2026-12-12` → `12 dicembre` */
export function formatDay(isoDate: string): string {
	return dayAndMonth.format(new Date(`${isoDate}T00:00:00Z`));
}

/** `2026-12-12` → `12 dicembre 2026` */
export function formatDate(isoDate: string): string {
	return fullDate.format(new Date(`${isoDate}T00:00:00Z`));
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
} as const;

/** Chi ha il libro; con più copie fuori, il più urgente e quanti altri. */
function borrower(loans: LoanView[]): string {
	const first = loans[0]?.reader?.name ?? '';
	if (!first || loans.length === 1) return first;
	return loans.length === 2 ? `${first} e un altro` : `${first} e altri ${String(loans.length - 1)}`;
}

/** Il dettaglio accanto allo stato: chi ha il libro e quando torna. Niente, se è sullo scaffale. */
export function statusNote(
	{ book, loans, status }: Entry,
	today: string
): { who: string; when: string; urgent: boolean } | null {
	if (book.dueBack === null) return null;
	const who = borrower(loans);
	return status === 'late'
		? { who, when: `doveva tornare il ${formatDay(book.dueBack)}`, urgent: true }
		: { who, when: dueNote(book.dueBack, today), urgent: false };
}

const count = new Intl.NumberFormat('it-IT');

/** Le due scorciatoie del banco, sotto la ricerca: cosa è fuori e chi richiamare. */
export function deskShortcuts({ onLoan, late }: { onLoan: number; late: number }): readonly {
	status: 'loan' | 'late';
	label: string;
}[] {
	return [
		{
			status: 'loan',
			label: `${count.format(onLoan)} ${onLoan === 1 ? 'libro' : 'libri'} in prestito`
		},
		{
			status: 'late',
			label: `${count.format(late)} ${late === 1 ? 'prestito in ritardo' : 'prestiti in ritardo'}`
		}
	] as const;
}

/** La scadenza di un prestito come la si dice al banco. */
export function dueNote(dueOn: string, today: string): string {
	if (dueOn < today) return `in ritardo dal ${formatDay(dueOn)}`;
	if (dueOn === today) return 'scade oggi';
	return `torna il ${formatDay(dueOn)}`;
}
