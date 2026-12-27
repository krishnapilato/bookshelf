/**
 * Tutto ciò che il sito dice, a vista e a voce, e i nomi che usa negli indirizzi. Per un'altra lingua si cambiano questo
 * file, i generi (catalog/genres.ts) e il catalogo.
 */
import type { Book } from '#lib/catalog/types.ts';

export const LOCALE = 'it-IT';

const count = new Intl.NumberFormat(LOCALE);

export const LIBRARY = 'Biblioteca Comunale';

/** Il telefono: come si legge e come si compone; `null` finché la biblioteca non ne pubblica uno. */
export const PHONE: { label: string; e164: string } | null = null;

/** I nomi dei parametri negli indirizzi: cambiarli rompe i link già condivisi. */
export const ADDRESS = {
	genre: 'genere',
	letter: 'lettera',
	period: 'anno',
	view: 'vista',
	list: 'elenco',
	book: 'libro'
};

export const TEXT = {
	title: `Catalogo — ${LIBRARY}`,
	description: `Cerca un libro sugli scaffali della ${LIBRARY}.`,
	heading: `Catalogo della ${LIBRARY}`,
	shelf: 'Scaffale',
	list: 'Elenco',
	books: 'Libri',
	showShelf: 'Mostra lo scaffale',
	showList: 'Mostra come elenco',
	search: {
		label: 'Cerca per titolo o autore'
	},
	results: {
		empty: 'Lo scaffale si sta riempiendo: torna presto.',
		none: 'Nessun libro trovato. Chiedi al banco: lo cerchiamo per te.',
		found(total: number, shown: number, list: boolean): string {
			if (total === 1) return '1 libro trovato.';
			const scroll = list ? 'scorri' : 'scorri lo scaffale';
			return `${count.format(total)} libri trovati${shown < total ? ` — ${scroll} per vederli tutti.` : '.'}`;
		}
	},
	filters: {
		name: 'Filtri',
		hints: {
			genre: 'Per esempio, romanzi o storia',
			letter: 'Prima lettera del cognome',
			period: 'Quando è uscito il libro'
		},
		back: 'Indietro',
		allGenres: 'Tutti i generi',
		allYears: 'Tutti gli anni',
		all: 'Tutti',
		allLetters: 'Tutte le lettere',
		none: 'nessuno attivo',
		reset: 'Azzera filtri',
		genre: 'Genere',
		letter: 'Lettera dell’autore',
		period: 'Anno di edizione',
		before: (year: number): string => `Prima del ${String(year)}`,
		since: (year: number): string => `Dal ${String(year)}`,
		authorsIn: (letter: string): string => `Autori in ${letter}`,
		surnamesIn: (letter: string): string => `Autori con il cognome in ${letter}`,
		otherGenres: 'Altri'
	},
	book: {
		open: 'Apri il libro',
		shut: 'Chiudi il libro',
		before: 'Pagina prima',
		after: 'Pagina dopo',
		close: 'Chiudi la scheda',
		putBack: 'Riponi sullo scaffale',

		/** Più autori di quanti il dorso ne può dire. */
		others: ' e altri'
	},
	card: { title: 'Titolo', author: 'Autore', genre: 'Genere', year: 'Anno', since: 'In biblioteca dal' },
	print: { exLibris: 'Ex libris' },
	/** Le aperture del libro, per chi le ascolta. */
	spreads: ({ title, author }: Book, card: string): string[] => [
		'Risguardo.',
		`Occhietto: ${title}.`,
		`Frontespizio: ${title}, di ${author}.`,
		`Scheda della biblioteca. ${card}. Ex libris: ${LIBRARY}.`,
		'Pagina bianca.',
		'Pagina bianca.'
	]
};
