/**
 * Tutto ciò che il sito dice, a vista e a voce, e i nomi che usa negli indirizzi. Per un'altra lingua si cambiano questo
 * file, i generi (catalog/genres.ts) e il catalogo.
 */
import type { Book } from '#lib/catalog/types.ts';
import { writable } from 'svelte/store';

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

export type Language = 'it' | 'en';
let language: Language = 'it';
export const locale = writable<Language>('it');

const EN: Record<string, unknown> = {
	title: 'Catalog — Community Library',
	description: 'Find a book on the Community Library shelves.',
	heading: 'Community Library catalog',
	shelf: 'Shelf',
	list: 'List',
	books: 'Books',
	showShelf: 'Show shelf',
	showList: 'Show as a list',
	'search.label': 'Search by title or author',
	'results.empty': 'The shelves are being filled. Come back soon.',
	'results.none': 'No books found. Ask at the desk and we will help you find one.',
	'filters.name': 'Filters',
	'filters.hints.genre': 'For example, novels or history',
	'filters.hints.letter': 'First letter of the surname',
	'filters.hints.period': 'When the book was published',
	'filters.back': 'Back',
	'filters.allGenres': 'All genres',
	'filters.allYears': 'All years',
	'filters.all': 'All',
	'filters.allLetters': 'All letters',
	'filters.none': 'none active',
	'filters.reset': 'Clear filters',
	'filters.genre': 'Genre',
	'filters.letter': 'Author initial',
	'filters.period': 'Publication year',
	'filters.otherGenres': 'Other',
	'filters.before': (year: number) => `Before ${String(year)}`,
	'filters.since': (year: number) => `Since ${String(year)}`,
	'filters.authorsIn': (letter: string) => `Authors beginning with ${letter}`,
	'filters.surnamesIn': (letter: string) => `Authors whose surname begins with ${letter}`,
	'results.found': (total: number, shown: number, isList: boolean) =>
		total === 1
			? '1 book found.'
			: `${new Intl.NumberFormat('en-US').format(total)} books found${shown < total ? ` — ${isList ? 'scroll' : 'scroll the shelf'} to see them all.` : '.'}`,
	'book.open': 'Open book',
	'book.shut': 'Close book',
	'book.before': 'Previous page',
	'book.after': 'Next page',
	'book.close': 'Close book card',
	'book.putBack': 'Return to shelf',
	'book.others': ' and others',
	'card.title': 'Title',
	'card.author': 'Author',
	'card.genre': 'Genre',
	'card.year': 'Year',
	'card.since': 'In the library since',
	'print.exLibris': 'Ex libris',
	spreads: (book: Book, card: string): string[] => [
		'Endpaper.',
		`Half title: ${book.title}.`,
		`Title page: ${book.title}, by ${book.author}.`,
		`Library card. ${card}. Ex libris: Community Library.`,
		'Blank page.',
		'Blank page.'
	]
};

function translated(path: string, value: unknown): unknown {
	if (typeof value !== 'object' || value === null) return EN[path] ?? value;
	return new Proxy(value, {
		get(target, key, receiver) {
			const child = Reflect.get(target, key, receiver) as unknown;
			return typeof key === 'string' ? translated(path ? `${path}.${key}` : key, child) : child;
		}
	});
}

function createText() {
	return new Proxy(BASE_TEXT, {
		get(target, key, receiver) {
			const value = Reflect.get(target, key, receiver) as unknown;
			return language === 'en' && typeof key === 'string' ? translated(key, value) : value;
		}
	}) as typeof BASE_TEXT;
}

export const TEXT = createText();
export const getText = (): typeof BASE_TEXT => createText();

export const currentLanguage = (): Language => language;
export const setLanguage = (next: Language): void => {
	language = next;
	locale.set(next);
};
