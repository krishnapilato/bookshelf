import * as v from 'valibot';

/**
 * I generi di partenza, sempre in italiano e per famiglia: gli stessi che il database ricava dalle fonti (vedi
 * genres_from_subjects), e altri. L'elenco vero sta nella tabella `genres`, che parte da questi e il personale
 * allunga dal menu del genere; qui servono al catalogo finto, e le famiglie restano queste.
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

/** Le famiglie, nell'ordine del menu: i generi nuovi entrano sempre in una di queste. */
export const FAMILY_NAMES = GENRE_FAMILIES.map(({ name }) => name);

/** Un genere dell'elenco, con la sua famiglia: una riga della tabella `genres`. */
export interface GenreEntry {
	name: string;
	family: string;
}

/** I generi di una famiglia, nell'ordine in cui sono entrati nell'elenco. */
export interface GenreFamily {
	name: string;
	genres: string[];
}

/** Cosa serve al menu del genere: l'elenco per famiglia e, per il cestino, quanti libri ha ogni genere. */
export interface GenreList {
	families: GenreFamily[];
	use: Record<string, number>;
}

/** Il menu del genere: le famiglie nel loro ordine, ognuna con i suoi generi. */
export function groupGenres(entries: readonly GenreEntry[]): GenreFamily[] {
	return FAMILY_NAMES.map((name) => ({
		name,
		genres: entries.filter((entry) => entry.family === name).map((entry) => entry.name)
	}));
}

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

/** Un prestito: in corso finché `returnedOn` è null. */
export const loanSchema = v.object({
	id: bookId,
	bookId,
	readerId: bookId,
	startedOn: isoDate,
	dueOn: isoDate,
	returnedOn: v.nullable(isoDate),
	renewals: v.pipe(v.number(), v.integer(), v.minValue(0)),
	/** L'ultimo sollecito mandato per un ritardo. */
	remindedOn: v.nullable(isoDate)
});
export type Loan = v.InferOutput<typeof loanSchema>;

/** La durata proposta; quella vera la sceglie chi sta al banco. */
export const LOAN_DAYS = 30;
/** Oltre un anno è quasi certamente un errore di battitura. */
export const MAX_LOAN_DAYS = 365;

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
