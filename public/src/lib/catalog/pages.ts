/**
 * Use catalog metadata for printed pages and screen reader announcements.
 */
import { LOCALE, readText } from '#lib/text.ts';
import type { Book } from './types.ts';

/** Endpaper, half title, title page with the library card on the reverse, bookplate, and blank page. */
export const LEAVES = 5;
/** A book has one more spread than it has leaves. */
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
	const { card } = readText();
	const rows: [string, string | undefined][] = [
		[card.title, title],
		[card.author, author],
		[card.genre, genres[0]],
		[card.year, year === null ? undefined : String(year)],
		[card.since, day.format(new Date(`${addedAt}T00:00:00Z`))]
	];
	return rows.flatMap(([name, value]): [string, string][] => (value ? [[name, value]] : []));
}

/** Screen reader description of the current spread. */
export function spreadText(book: Book, turned: number): string {
	const card = cardRows(book)
		.map(([name, value]) => `${name}: ${value}`)
		.join('. ');
	return readText().spreads(book, card)[turned] ?? '';
}
