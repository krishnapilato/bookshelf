/**
 * Dove vivono i dati del gestionale. Due implementazioni con la stessa forma: il catalogo finto in memoria
 * (sviluppo e test) e Supabase (la biblioteca vera, con l'accesso del personale). Pagine e ricerca non sanno
 * quale stanno usando.
 */
import type { BookForm, GenreForm, RenameGenreForm } from '#lib/library/forms.ts';
import type { Book, GenreEntry, Loan, Reader } from '#lib/library/types.ts';

/** Il catalogo intero in un istante: la ricerca, i gruppi e i conteggi lavorano su questo. */
export interface Snapshot {
	books: Book[];
	readers: Reader[];
	/** I prestiti in corso, e in `readers` solo chi ne ha uno: lo storico non serve, quindi non si legge. */
	loans: Loan[];
}

/** 'taken': tutte le copie sono fuori. 'missing': il libro non c'è, o non c'è più. */
export type LendOutcome = 'ok' | 'taken' | 'missing';

/** 'exists': c'è già un genere con quel nome, maiuscole a parte. */
type AddGenreOutcome = 'ok' | 'exists';

/** Come per l'aggiunta; 'missing': il genere da rinominare non c'è (più). */
type RenameGenreOutcome = 'ok' | 'exists' | 'missing';

/** Come è andato un rinnovo: se no, perché. */
export type RenewOutcome = 'ok' | 'too_many_renewals' | 'not_found';

/** Un telefono associato all'app Android. */
export interface Device {
	id: string;
	name: string;
	createdAt: string;
	lastSeenAt: string | null;
}

export interface Store {
	snapshot(): Promise<Snapshot>;
	/** L'elenco dei generi, nell'ordine in cui sono entrati. */
	genres(): Promise<GenreEntry[]>;
	/** Un genere nuovo in fondo alla sua famiglia. */
	addGenre(form: GenreForm): Promise<AddGenreOutcome>;
	/** Cambia nome al genere e ai libri che lo hanno, insieme. */
	renameGenre(form: RenameGenreForm): Promise<RenameGenreOutcome>;
	/** Toglie il genere dall'elenco e dai libri: quanti libri ne restano senza, o null se non c'era. */
	removeGenre(name: string): Promise<number | null>;
	updateBook(form: BookForm): Promise<boolean>;
	/** Dà una copia libera a una persona per trenta giorni: bastano nome e telefono. */
	lend(bookId: string, name: string, phone: string, today: string): Promise<LendOutcome>;
	/** Il personale ha sollecitato un prestito in ritardo. */
	markReminded(loanId: string, today: string): Promise<boolean>;
	returnLoan(loanId: string, today: string): Promise<boolean>;
	/** Altri trenta giorni, al massimo due volte. */
	renewLoan(loanId: string, today: string): Promise<RenewOutcome>;
	removeBook(id: string): Promise<boolean>;
	/** I telefoni associati e non revocati, dal più recente. */
	devices(): Promise<Device[]>;
	/** Un codice monouso da mostrare come QR al telefono da associare. */
	pairingCode(name: string): Promise<string>;
	revokeDevice(id: string): Promise<boolean>;
}

export const LOAN_DAYS = 30;

/** «Mario Rossi, Anna Bianchi» → ['Mario Rossi', 'Anna Bianchi']. */
export function splitAuthors(text: string): string[] {
	return text
		.split(',')
		.map((name) => name.trim())
		.filter(Boolean)
		.slice(0, 10);
}
