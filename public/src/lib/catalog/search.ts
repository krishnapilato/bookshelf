/**
 * The search in the catalog: only accounts, no network. They use the server and serverless demonstration
 * (`demo/`), so they find the same things in the same order.
 */
import { LOCALE } from '#lib/text.ts';
import type { Criteria } from './criteria.ts';
import { genresInUse, lettersInUse, matchesFilters } from './filters.ts';
import { authorLetter, normalize } from './format.ts';
import { PAGE_SIZE, type Book, type SearchPage } from './types.ts';

export { PAGE_SIZE };
/** At the opening: the last books arrived in the library, in the order of a real shelf. */
const OPENING_SIZE = 50;

export type Wanted = Pick<Criteria, 'query' | 'filters'>;

export interface Catalog {
	books: readonly Book[];
	searchable: { book: Book; title: string; author: string; shelfMark: string }[];
	letters: string[];
	genres: string[];
	newest: Book[];
}

const byShelfMark = (a: { shelfMark: string }, b: { shelfMark: string }) =>
	a.shelfMark.localeCompare(b.shelfMark, LOCALE);

/** Ready for research: only the books that you can take now. */
export function indexBooks(all: readonly Book[]): Catalog {
	const books = all.filter((book) => book.dueBack === null);
	const searchable = books.map((book) => ({
		book,
		title: normalize(book.title),
		author: normalize(book.author),
		shelfMark: `${authorLetter(book)} ${normalize(book.author.split(' ').at(-1) ?? '')} ${normalize(book.title)}`
	}));
	return {
		books,
		searchable,
		letters: [...lettersInUse(books)].filter(Boolean).toSorted(),
		genres: genresInUse(books),
		newest: searchable
			.toSorted((a, b) => b.book.addedAt.localeCompare(a.book.addedAt))
			.slice(0, OPENING_SIZE)
			.toSorted(byShelfMark)
			.map(({ book }) => book)
	};
}

/** The shelf, with the book of a shared link: if there is not already, is first. */
export function withBook(books: readonly Book[], all: readonly Book[], id: string | null): Book[] {
	const wanted = id === null ? undefined : all.find((book) => book.id === id);
	if (!wanted || books.some((book) => book.id === id)) return [...books];
	return [wanted, ...books];
}

/** The lower the book, the higher the results. */
function relevance(title: string, author: string, query: string): number {
	if (title.startsWith(query)) return 0;
	if (title.includes(` ${query}`)) return 1;
	if (title.includes(query)) return 2;
	if (author.split(' ').some((part) => part.startsWith(query))) return 3;
	return author.includes(query) ? 4 : -1;
}

/**
 * Search throughout the catalog. With a text: sorted by relevance. Only with filters: in the order of a real
 * shelf, by last name of the author and then title.
 */
export function searchIn(
	{ searchable }: Catalog,
	{ query, filters }: Wanted,
	offset = 0,
	limit = PAGE_SIZE
): SearchPage {
	const wanted = normalize(query);
	const hits = searchable
		.filter(({ book }) => matchesFilters(book, filters))
		.map((entry) => ({ ...entry, rank: wanted ? relevance(entry.title, entry.author, wanted) : 0 }))
		.filter(({ rank }) => rank >= 0)
		.toSorted((a, b) => a.rank - b.rank || byShelfMark(a, b));
	return {
		books: hits.slice(offset, offset + limit).map(({ book }) => book),
		total: hits.length
	};
}
