import { italianText, LOCALE, readText } from '#lib/text.ts';
import { authorLetter } from './format.ts';
import type { Book } from './types.ts';

export const ALL = italianText.filters.all;

const PERIODS = [
	{ label: italianText.filters.before(1990), from: 0, to: 1989 },
	{ label: '1990–1999', from: 1990, to: 1999 },
	{ label: '2000–2009', from: 2000, to: 2009 },
	{ label: '2010–2019', from: 2010, to: 2019 },
	{ label: italianText.filters.since(2020), from: 2020, to: 9999 }
];

export const LETTERS = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));

export const FILTER_OPTIONS = {
	/** The actual genre choices come from the catalog. */
	genre: [ALL],
	letter: [ALL, ...LETTERS],
	period: [ALL, ...PERIODS.map((period) => period.label)]
};

export type FilterKey = keyof typeof FILTER_OPTIONS;
export type Filters = Record<FilterKey, string>;
export const FILTER_KEYS = Object.keys(FILTER_OPTIONS) as FilterKey[];

/** Genres present in the catalog, sorted in Italian alphabetical order. */
export function genresInUse(books: readonly Book[]): string[] {
	return [...new Set(books.flatMap((book) => book.genres))].toSorted((a, b) => a.localeCompare(b, LOCALE));
}

export function noFilters(): Filters {
	return { genre: ALL, letter: ALL, period: ALL };
}

/** In the menu the active letter reads better as "Authors in C". */
export function activeFilterLabels(filters: Filters): string[] {
	return FILTER_KEYS.filter((key) => filters[key] !== ALL).map((key) =>
		key === 'letter' ? readText().filters.authorsIn(filters.letter) : filters[key]
	);
}

/** Initials present in the catalog. The menu disables the others. */
export function lettersInUse(books: readonly Book[]): Set<string> {
	return new Set(books.map(authorLetter));
}

export function matchesFilters(book: Book, filters: Filters): boolean {
	const period = PERIODS.find((p) => p.label === filters.period);
	const genreOk = filters.genre === ALL || book.genres.includes(filters.genre);
	const letterOk = filters.letter === ALL || authorLetter(book) === filters.letter;
	const periodOk = !period || (book.year !== null && book.year >= period.from && book.year <= period.to);
	return genreOk && letterOk && periodOk;
}
