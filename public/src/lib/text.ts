/**
 * Interface copy and screen reader messages. Keep URL values independent of the selected language.
 */
import type { Book } from '#lib/catalog/types.ts';
import { writable } from 'svelte/store';

export const LOCALE = 'it-IT';

const count = new Intl.NumberFormat(LOCALE);

export const LIBRARY = 'Biblioteca Comunale';

/** The display number and dialing format. Use `null` until the library publishes a number. */
export const PHONE: { label: string; e164: string } | null = null;

/** Keep URL parameter names stable so shared links continue to work. */
export const ADDRESS = {
	genre: 'genere',
	letter: 'lettera',
	period: 'anno',
	view: 'vista',
	list: 'elenco',
	book: 'libro'
};

const BASE_TEXT = {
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

		/** More authors than the book spine can tell. */
		others: ' e altri'
	},
	card: { title: 'Titolo', author: 'Autore', genre: 'Genere', year: 'Anno', since: 'In biblioteca dal' },
	print: { exLibris: 'Ex libris' },
	/** The openings of the book, for those who listen to them. */
	spreads: ({ title, author }: Book, card: string): string[] => [
		'Risguardo.',
		`Occhietto: ${title}.`,
		`Frontespizio: ${title}, di ${author}.`,
		`Scheda della biblioteca. ${card}. Ex libris: ${LIBRARY}.`,
		'Pagina bianca.',
		'Pagina bianca.'
	]
};

export type Language = 'it' | 'en';
let language: Language = 'it';

const englishText: typeof BASE_TEXT = {
	title: 'Catalog — Community Library',
	description: 'Find a book on the Community Library shelves.',
	heading: 'Community Library catalog',
	shelf: 'Shelf',
	list: 'List',
	books: 'Books',
	showShelf: 'Show shelf',
	showList: 'Show as a list',
	search: {
		label: 'Search by title or author'
	},
	results: {
		empty: 'The shelves are being filled. Come back soon.',
		none: 'No books found. Ask at the desk and we will help you find one.',
		found: (total: number, shown: number, isList: boolean) =>
			total === 1
				? '1 book found.'
				: `${new Intl.NumberFormat('en-US').format(total)} books found${shown < total ? ` — ${isList ? 'scroll' : 'scroll the shelf'} to see them all.` : '.'}`
	},
	filters: {
		name: 'Filters',
		hints: {
			genre: 'For example, novels or history',
			letter: 'First letter of the surname',
			period: 'When the book was published'
		},
		back: 'Back',
		allGenres: 'All genres',
		allYears: 'All years',
		all: 'All',
		allLetters: 'All letters',
		none: 'none active',
		reset: 'Clear filters',
		genre: 'Genre',
		letter: 'Author initial',
		period: 'Publication year',
		otherGenres: 'Other',
		before: (year: number) => `Before ${String(year)}`,
		since: (year: number) => `Since ${String(year)}`,
		authorsIn: (letter: string) => `Authors beginning with ${letter}`,
		surnamesIn: (letter: string) => `Authors whose surname begins with ${letter}`
	},
	book: {
		open: 'Open book',
		shut: 'Close book',
		before: 'Previous page',
		after: 'Next page',
		close: 'Close book card',
		putBack: 'Return to shelf',
		others: ' and others'
	},
	card: {
		title: 'Title',
		author: 'Author',
		genre: 'Genre',
		year: 'Year',
		since: 'In the library since'
	},
	print: BASE_TEXT.print,
	spreads: (book: Book, card: string): string[] => [
		'Endpaper.',
		`Half title: ${book.title}.`,
		`Title page: ${book.title}, by ${book.author}.`,
		`Library card. ${card}. Ex libris: Community Library.`,
		'Blank page.',
		'Blank page.'
	]
};

export const localizedText = writable(BASE_TEXT);

export const TEXT = new Proxy(BASE_TEXT, {
	get(target, key, receiver) {
		return Reflect.get(language === 'en' ? englishText : target, key, receiver) as unknown;
	}
});

export const setLanguage = (next: Language): void => {
	language = next;
	localizedText.set(next === 'en' ? englishText : BASE_TEXT);
};
