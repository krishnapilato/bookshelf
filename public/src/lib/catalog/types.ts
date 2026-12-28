import * as v from 'valibot';

export const PAGE_SIZE = 48;
export const bookId = v.pipe(
	v.string(),
	v.regex(/^[a-z0-9-]{1,40}$/),
	v.check((id) => id !== 'constructor')
);

export function plainText(value: string): string {
	return value
		.normalize('NFC')
		.replace(/[\p{Cc}\p{Bidi_Control}]/gu, ' ')
		.trim();
}

const label = (max: number) =>
	v.pipe(
		v.string(),
		v.transform(plainText),
		v.transform((value) => value.replace(/\s+/gu, ' ')),
		v.minLength(1),
		v.maxLength(max)
	);
const date = v.pipe(
	v.string(),
	v.isoDate(),
	v.check((value) => {
		const time = Date.parse(value);
		return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
	})
);

/** A gender name: words and spaces, never code. The list is not fixed: it grows with the catalog. */
export const genreName = v.pipe(label(40), v.regex(/^[\p{L}\p{M}' .&-]+$/u));

/** A catalogue book. The schema validates input data (Supabase, or the fake JSON for development and testing). */
export const bookSchema = v.object({
	id: bookId,
	title: label(200),
	author: label(120),
	/** The main genre, if available. */
	genres: v.pipe(v.array(genreName), v.maxLength(1)),
	/** Year of edition, if the sources know it. */
	year: v.nullable(v.pipe(v.number(), v.integer(), v.minValue(1450), v.maxValue(2100))),
	/** Return date (`YYYY-MM-DD`) if the book is on loan, otherwise `null`. */
	dueBack: v.nullable(date),
	/** When the library put it in the catalogue, it decides the "new arrivals". */
	addedAt: date,
	/** Reported by the library: it can appear among the recommended at the opening. */
	recommended: v.boolean()
});

/** The answer of a search: a page of books and how many are in everything. */
export const searchPageSchema = v.object({
	books: v.pipe(
		v.array(bookSchema),
		v.maxLength(PAGE_SIZE),
		v.check(
			(books) =>
				books.every((book) => book.dueBack === null) &&
				new Set(books.map((book) => book.id)).size === books.length
		)
	),
	total: v.pipe(v.number(), v.integer(), v.minValue(0))
});

export type SearchPage = v.InferOutput<typeof searchPageSchema>;

export type Book = v.InferOutput<typeof bookSchema>;
