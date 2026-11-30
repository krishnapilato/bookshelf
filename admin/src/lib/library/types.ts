import * as v from 'valibot';

/**
 * Tutti i generi tra cui scegliere, sempre in italiano e per famiglia: gli stessi che il database ricava dalle
 * fonti (vedi genres_from_subjects), e altri.
 */
export const GENRE_FAMILIES = [
	{
		name: 'Romanzi e racconti',
		genres: [
			'Narrativa',
			'Classici',
			'Avventura',
			'Fantascienza',
			'Fantasy',
			'Gialli',
			'Horror',
			'Romanzi rosa',
			'Romanzi storici'
		]
	},
	{ name: 'Ragazzi e fumetti', genres: ['Ragazzi', 'Fumetti'] },
	{ name: 'Poesia e teatro', genres: ['Poesia', 'Teatro'] },
	{
		name: 'Storia e società',
		genres: ['Storia', 'Biografie', 'Attualità', 'Politica', 'Diritto', 'Economia', 'Tradizioni']
	},
	{
		name: 'Scienza e pensiero',
		genres: ['Scienza', 'Natura', 'Salute', 'Psicologia', 'Filosofia', 'Religione', 'Lingue']
	},
	{ name: 'Arte e tempo libero', genres: ['Arte', 'Musica', 'Cucina', 'Sport', 'Viaggi'] }
] as const;

export type Genre = (typeof GENRE_FAMILIES)[number]['genres'][number];
export const GENRES: readonly Genre[] = GENRE_FAMILIES.flatMap(({ genres }) => [...genres]);

/** Un nome di genere: parole, spazi e poco altro, mai codice o caratteri di controllo. */
export const genreName = v.pipe(
	v.string(),
	v.trim(),
	v.minLength(1),
	v.maxLength(40),
	v.regex(/^[\p{L}\p{M}' .&-]+$/u)
);

/** Gli id sono numeri nel database e parole nel catalogo finto: per pagine e moduli sono solo testo. */
export const bookId = v.pipe(v.string(), v.regex(/^[a-z0-9-]{1,40}$/));
const isoDate = v.pipe(v.string(), v.isoDate());

export const bookSchema = v.object({
	id: bookId,
	title: v.pipe(v.string(), v.minLength(1), v.maxLength(200)),
	/** Tutti gli autori, come li scrive la biblioteca: «Nome Cognome, Nome Cognome». */
	author: v.pipe(v.string(), v.maxLength(400)),
	/** Al massimo uno, dai soggetti delle fonti o scelto dalla biblioteca. */
	genres: v.pipe(v.array(genreName), v.maxLength(1)),
	year: v.nullable(v.pipe(v.number(), v.integer(), v.minValue(1450), v.maxValue(2100))),
	/** Data di rientro se il libro è in prestito, altrimenti `null`. */
	dueBack: v.nullable(isoDate),
	addedAt: isoDate,
	isbn: v.nullable(v.pipe(v.string(), v.regex(/^\d{13}$/))),
	publisher: v.nullable(v.pipe(v.string(), v.maxLength(120))),
	copies: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(99)),
	/** Un libro appena registrato dall'app, mentre il proxy completa i dati; poi è pronto. */
	state: v.picklist(['completing', 'ready'])
});
export type Book = v.InferOutput<typeof bookSchema>;

/** Chi ha un libro in prestito: quanto basta per riconoscerlo e chiamarlo. */
export const readerSchema = v.object({
	id: bookId,
	name: v.pipe(v.string(), v.minLength(1), v.maxLength(80)),
	phone: v.nullable(v.pipe(v.string(), v.maxLength(24)))
});
export type Reader = v.InferOutput<typeof readerSchema>;

/** Un prestito: in corso finché `returnedOn` è null. Al massimo due rinnovi. */
export const loanSchema = v.object({
	id: bookId,
	bookId,
	readerId: bookId,
	startedOn: isoDate,
	dueOn: isoDate,
	returnedOn: v.nullable(isoDate),
	renewals: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(5)),
	/** L'ultimo sollecito mandato per un ritardo. */
	remindedOn: v.nullable(isoDate)
});
export type Loan = v.InferOutput<typeof loanSchema>;

export const MAX_RENEWALS = 2;

/** Un prestito come lo mostra il gestionale: con chi ha il libro. */
export interface LoanView {
	loan: Loan;
	reader: Reader | null;
}

export type Status = 'available' | 'loan' | 'late';

/** Un libro come lo vede il gestionale: i suoi dati, lo stato e i prestiti in corso, dal più urgente. */
export interface Entry {
	book: Book;
	loans: LoanView[];
	status: Status;
}

export function statusOf(book: Book, today: string): Status {
	if (book.dueBack === null) return 'available';
	return book.dueBack < today ? 'late' : 'loan';
}
