/**
 * The first pages of a book: what's written, even for those who listen to them, just what the library really
 * knows.
 */
import { LOCALE, TEXT } from '#lib/text.ts';
import type { Book } from './types.ts';

/** Endpaper, half title, title page with the library card on the reverse, bookplate, and blank page. */
export const LEAVES = 5;
/** The openings: no page turned, one, two... */
export const SPREADS = LEAVES + 1;
/** The default spread shows the title page on the right. */
export const FIRST_SPREAD = 2;

const day = new Intl.DateTimeFormat(LOCALE, {
	day: 'numeric',
	month: 'long',
	year: 'numeric',
	timeZone: 'UTC'
});

/** Library card rows on the back of the title page. */
export function cardRows({ title, author, genres, year, addedAt }: Book): [string, string][] {
	const rows: [string, string | undefined][] = [
		[TEXT.card.title, title],
		[TEXT.card.author, author],
		[TEXT.card.genre, genres[0]],
		[TEXT.card.year, year === null ? undefined : String(year)],
		[TEXT.card.since, day.format(new Date(`${addedAt}T00:00:00Z`))]
	];
	return rows.flatMap(([name, value]): [string, string][] => (value ? [[name, value]] : []));
}

/** L'apertura, a parole. */
export function spreadText(book: Book, turned: number): string {
	const card = cardRows(book)
		.map(([name, value]) => `${name}: ${value}`)
		.join('. ');
	return TEXT.spreads(book, card)[turned] ?? '';
}
