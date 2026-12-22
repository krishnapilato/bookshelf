/**
 * Ricerca, gruppi e conteggi del gestionale, su una fotografia del catalogo (vedi store.ts). Funzioni pure:
 * gli stessi dati danno sempre la stessa tabella, che arrivino dal catalogo finto o da Supabase.
 */
import {
	PAGE_SIZE,
	sectionsOfEntry,
	sectionsOf,
	sectionStatus,
	type Criteria,
	type Section
} from '#lib/library/criteria.ts';
import { addDays, normalize, surnameLetter } from '#lib/library/format.ts';
import { statusOf, type Entry, type LoanView } from '#lib/library/types.ts';
import type { Snapshot } from './store.ts';

const RECENT_DAYS = 30;

interface Group extends Section {
	total: number;
}

export interface LetterPlace {
	letter: string;
	at: number;
}

export interface CatalogPage {
	/** Un blocco di righe; con i gruppi, quelle della sezione aperta. */
	entries: Entry[];
	/** Tutti i risultati, qualunque sezione sia aperta. */
	total: number;
	/** Dove comincia ogni lettera nell'elenco che scorre; vuoto quando l'ordine non è quello degli scaffali. */
	letters: LetterPlace[];
	groups: Group[];
}

export interface Summary {
	total: number;
	onLoan: number;
	late: number;
}

/** I prestiti in corso di ogni libro, dal più urgente, con chi ha il libro. */
function loansByBook({ loans, readers }: Snapshot): Map<string, LoanView[]> {
	const people = new Map(readers.map((reader) => [reader.id, reader]));
	const byBook = new Map<string, LoanView[]>();
	for (const loan of loans.toSorted((a, b) => a.dueOn.localeCompare(b.dueOn))) {
		const view = { loan, reader: people.get(loan.readerId) ?? null };
		const list = byBook.get(loan.bookId);
		if (list) list.push(view);
		else byBook.set(loan.bookId, [view]);
	}
	return byBook;
}

function entries(snapshot: Snapshot, today: string): Entry[] {
	const byBook = loansByBook(snapshot);
	return snapshot.books.map((book) => ({
		book,
		loans: byBook.get(book.id) ?? [],
		status: statusOf(book, today)
	}));
}

function matchesFilters({ book, status }: Entry, criteria: Criteria, recentFrom: string): boolean {
	return (
		(criteria.status === 'all' || status === criteria.status) &&
		(criteria.genre === 'all' || book.genres.includes(criteria.genre)) &&
		(criteria.letter === null || surnameLetter(book.author) === criteria.letter) &&
		(!criteria.recent || book.addedAt >= recentFrom)
	);
}

/** Si cerca anche per ISBN e per nome di chi ha il libro: è così che ci si presenta al banco. */
function matchesQuery({ book, loans }: Entry, query: string): boolean {
	if (!query) return true;
	const names = loans.map(({ reader }) => reader?.name ?? '').join(' ');
	return normalize(`${book.title} ${book.author} ${book.isbn ?? ''} ${names}`).includes(query);
}

/** Uno solo per tutti i confronti: crearlo a ogni confronto, su diecimila libri, si sente. */
const shelf = new Intl.Collator('it');

/** Ordine utile al banco: i ritardi più vecchi per primi, il resto come sugli scaffali. */
function compare(criteria: Criteria, list: Entry[]): (a: Entry, b: Entry) => number {
	const letters = new Map(list.map((entry) => [entry, surnameLetter(entry.book.author)]));
	const shelfOrder = (a: Entry, b: Entry) =>
		shelf.compare(letters.get(a) ?? '', letters.get(b) ?? '') ||
		shelf.compare(a.book.author, b.book.author) ||
		shelf.compare(a.book.title, b.book.title);
	if (sectionStatus(criteria) === 'late') {
		return (a, b) => (a.book.dueBack ?? '').localeCompare(b.book.dueBack ?? '') || shelfOrder(a, b);
	}
	return shelfOrder;
}

/** `from`: da quale riga, mentre si scorre. */
export function searchCatalog(snapshot: Snapshot, criteria: Criteria, today: string, from = 0): CatalogPage {
	const query = normalize(criteria.query.trim());
	const recentFrom = addDays(today, -RECENT_DAYS);
	const found = entries(snapshot, today).filter(
		(entry) => matchesFilters(entry, criteria, recentFrom) && matchesQuery(entry, query)
	);
	const hits = found.toSorted(compare(criteria, found));
	const slice = (list: Entry[]) => list.slice(from, from + PAGE_SIZE);
	if (criteria.group === 'none') {
		const letters = sectionStatus(criteria) === 'late' ? [] : letterPlaces(hits);
		return { entries: slice(hits), total: hits.length, letters, groups: [] };
	}

	// Un libro con due generi sta in due sezioni: i conteggi delle sezioni possono superare il totale.
	const groups = sectionsOf(criteria.group, catalogGenres(snapshot))
		.map((section) => ({
			...section,
			total: hits.filter((entry) => sectionsOfEntry(entry, criteria.group).includes(section.key)).length
		}))
		.filter((group) => group.total > 0);
	const open = hits.filter((entry) =>
		sectionsOfEntry(entry, criteria.group).includes(criteria.section ?? '')
	);
	return { entries: slice(open), total: hits.length, letters: [], groups };
}

function letterPlaces(list: Entry[]): LetterPlace[] {
	const places: LetterPlace[] = [];
	for (const [at, { book }] of list.entries()) {
		const letter = surnameLetter(book.author);
		if (places.at(-1)?.letter !== letter) places.push({ letter, at });
	}
	return places;
}

/** La scheda aperta, letta dall'URL: resta disponibile anche quando il libro esce dai filtri. */
export function findEntry(snapshot: Snapshot, id: string, today: string): Entry | null {
	return entries(snapshot, today).find((entry) => entry.book.id === id) ?? null;
}

export function summary(snapshot: Snapshot, today: string): Summary {
	let onLoan = 0;
	let late = 0;
	for (const { status } of entries(snapshot, today)) {
		if (status === 'loan') onLoan++;
		if (status === 'late') late++;
	}
	return { total: snapshot.books.length, onLoan, late };
}

const italian = new Intl.Collator('it', { sensitivity: 'base' });

/** I generi usati nel catalogo, in ordine alfabetico: filtri e gruppi mostrano solo quelli che ci sono. */
export function catalogGenres({ books }: Snapshot): string[] {
	return [...new Set(books.flatMap((book) => book.genres))].toSorted(italian.compare);
}

export function catalogLetters({ books }: Snapshot): string[] {
	return [...new Set(books.map((book) => surnameLetter(book.author)))].toSorted();
}
