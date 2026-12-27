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

/** Un nome di genere: parole e spazi, mai codice. L'elenco non è fisso: cresce con il catalogo. */
export const genreName = v.pipe(label(40), v.regex(/^[\p{L}\p{M}' .&-]+$/u));

/** Un libro del catalogo. Lo schema valida i dati in ingresso (Supabase, o il JSON finto per sviluppo e test). */
export const bookSchema = v.object({
	id: bookId,
	title: label(200),
	author: label(120),
	/** Il genere principale, se disponibile. */
	genres: v.pipe(v.array(genreName), v.maxLength(1)),
	/** Anno di edizione, se le fonti lo conoscono. */
	year: v.nullable(v.pipe(v.number(), v.integer(), v.minValue(1450), v.maxValue(2100))),
	/** Data di rientro (`YYYY-MM-DD`) se il libro è in prestito, altrimenti `null`. */
	dueBack: v.nullable(date),
	/** Quando la biblioteca l'ha messo a catalogo: decide i "nuovi arrivi". */
	addedAt: date,
	/** Segnalato dalla biblioteca: può comparire tra i consigliati all'apertura. */
	recommended: v.boolean()
});

/** La risposta di una ricerca: una pagina di libri e quanti sono in tutto. */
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
