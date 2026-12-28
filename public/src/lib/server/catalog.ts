/**
 * Access to catalog data. With Supabase configured reads the true catalog with the public key (read only, decide
 * the rules of the database); without, use `mock/books.json` (10,000 mock books) for development and testing.
 * Pages and components do not know which of the two are using.On the shelf there are only books that you can
 * take now: those on loan do not see.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { report } from '#lib/report.ts';
import * as v from 'valibot';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '$app/env/private';
import { indexBooks, searchIn, withBook, type Catalog, type Wanted } from '#lib/catalog/search.ts';
import { withGenres } from '#lib/catalog/mock.ts';
import { bookSchema, type Book, type SearchPage } from '#lib/catalog/types.ts';
import mockBooks from './mock/books.json';

/** The catalogue can be read at most once a minute: a new book appears within a minute. */
const CACHE_MS = 60_000;
/** PostgREST responds to the maximum with 1,000 lines at a time. */
const DB_PAGE = 1000;

const db: SupabaseClient | null =
	SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY
		? createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } })
		: null;

const row = v.object({
	id: v.pipe(v.number(), v.safeInteger(), v.minValue(1)),
	title: v.string(),
	authors: v.array(v.pipe(v.string(), v.trim(), v.minLength(1))),
	genres: v.array(v.string()),
	year: v.nullable(v.number()),
	due_back: v.nullable(v.string()),
	added_at: v.string(),
	recommended: v.boolean()
});

const databaseBook = v.pipe(
	row,
	v.transform((raw) => ({
		id: String(raw.id),
		title: raw.title,
		author: raw.authors.join(', '),
		genres: raw.genres.slice(0, 1),
		year: raw.year,
		dueBack: raw.due_back,
		addedAt: raw.added_at.slice(0, 10),
		recommended: raw.recommended
	})),
	bookSchema
);

/** All ready books: those that the app is still completing are not shown to readers. */
async function loadFromDatabase(client: SupabaseClient): Promise<Book[]> {
	const books = new Map<string, Book>();
	for (let from = 0; ; from += DB_PAGE) {
		const { data, error } = await client
			.from('books')
			.select('id, title, authors, genres, year, due_back, added_at, recommended')
			.neq('status', 'completing')
			.order('id')
			.range(from, from + DB_PAGE - 1);
		if (error) throw new Error(`Supabase: ${error.message}`);
		const rows = v.parse(v.array(v.unknown()), data);
		// A single incomplete card should not make the catalog indisposable.
		let skipped = 0;
		for (const value of rows) {
			const result = v.safeParse(databaseBook, value);
			if (result.success) books.set(result.output.id, result.output);
			else skipped++;
		}
		if (skipped) report('Invalid book records skipped', skipped);
		if (rows.length < DB_PAGE) return [...books.values()];
	}
}

let cached: { at: number; catalog: Promise<Catalog> } | null = null;

/** Valid once (the fake) or at most once a minute (Supabase). */
function catalog(): Promise<Catalog> {
	if (!db) {
		cached ??= {
			at: 0,
			catalog: Promise.resolve(indexBooks(v.parse(v.array(bookSchema), mockBooks.map(withGenres))))
		};
		return cached.catalog;
	}
	if (!cached || Date.now() - cached.at > CACHE_MS) {
		const loading = loadFromDatabase(db).then(indexBooks);
		// A mistake remains in memory: the next request repeats.
		loading.catch(() => {
			if (cached?.catalog === loading) cached = null;
		});
		cached = { at: Date.now(), catalog: loading };
	}
	return cached.catalog;
}

/** At the opening: the last 50 books arrived, from the most recent. */
export async function openingShelf(): Promise<Book[]> {
	return (await catalog()).newest;
}

export async function searchCatalog(criteria: Wanted, offset?: number, limit?: number): Promise<SearchPage> {
	return searchIn(await catalog(), criteria, offset, limit);
}

/** With the book of a shared link, if it is in catalog. */
export async function shelfWithBook(books: readonly Book[], id: string | null): Promise<Book[]> {
	return id === null ? [...books] : withBook(books, (await catalog()).books, id);
}

export async function catalogLetters(): Promise<string[]> {
	return (await catalog()).letters;
}

/** The kinds of the catalogue, for the "Genere" filter. */
export async function catalogGenres(): Promise<string[]> {
	return (await catalog()).genres;
}
