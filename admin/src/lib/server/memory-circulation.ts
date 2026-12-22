/**
 * I prestiti del catalogo finto. Imita le regole del database (vedi le migrazioni `lettori_prestiti` e
 * `durata_libera`): si dà solo una copia libera, e la data di rientro viene dai prestiti.
 */
import { addDays, normalize } from '#lib/library/format.ts';
import { LOAN_DAYS, type Book, type Loan, type Reader } from '#lib/library/types.ts';
import type { Store } from './store.ts';

type Circulation = Pick<Store, 'lend' | 'returnLoan' | 'renewLoan' | 'markReminded'>;

export interface MemoryCirculation extends Circulation {
	readers: Reader[];
	loans: Loan[];
	/** Un libro tolto dal catalogo si porta via i suoi prestiti. */
	forget(bookId: string): void;
}

const digits = (phone: string | null) => (phone ?? '').replace(/\D/g, '');
/** Chi ha in mano i libri finti già in prestito. */
const NAMES = [
	'Maria Rossi',
	'Luca Bianchi',
	'Giulia Verdi',
	'Paolo Neri',
	'Anna Galli',
	'Marco Conti',
	'Elena Sala'
];

/** Ogni libro con una data di rientro è in prestito a uno dei lettori finti. */
export function memoryCirculation(books: Map<string, Book>): MemoryCirculation {
	const readers: Reader[] = NAMES.map((name, index) => ({
		id: String(index + 1),
		name,
		phone: `333 000 000${String(index)}`
	}));
	const loans: Loan[] = [...books.values()]
		.filter((book) => book.dueBack !== null)
		.map((book, index) => ({
			id: String(index + 1),
			bookId: book.id,
			readerId: String((index % NAMES.length) + 1),
			startedOn: addDays(book.dueBack ?? '', -LOAN_DAYS),
			dueOn: book.dueBack ?? '',
			returnedOn: null,
			renewals: 0,
			remindedOn: null
		}));

	const active = (bookId: string) =>
		loans.filter((loan) => loan.bookId === bookId && loan.returnedOn === null);

	/** Come i trigger: la data di rientro viene dai prestiti. */
	function sync(bookId: string): void {
		const book = books.get(bookId);
		if (!book) return;
		const out = active(bookId);
		const dueBack = out.length >= book.copies ? (out.map((loan) => loan.dueOn).toSorted()[0] ?? null) : null;
		books.set(bookId, { ...book, dueBack });
	}

	let lastLoan = loans.length;
	function newLoan(bookId: string, readerId: string, days: number, today: string): void {
		loans.push({
			id: String(++lastLoan),
			bookId,
			readerId,
			startedOn: today,
			dueOn: addDays(today, days),
			returnedOn: null,
			renewals: 0,
			remindedOn: null
		});
	}

	function addReader(name: string, phone: string): string {
		const id = String(readers.length + 1);
		readers.push({ id, name, phone });
		return id;
	}

	return {
		readers,
		loans,

		forget(bookId) {
			for (let i = loans.length - 1; i >= 0; i--) {
				if (loans[i]?.bookId === bookId) loans.splice(i, 1);
			}
		},

		returnLoan(loanId, today) {
			const loan = loans.find((item) => item.id === loanId && item.returnedOn === null);
			if (!loan) return Promise.resolve(false);
			loan.returnedOn = today;
			sync(loan.bookId);
			return Promise.resolve(true);
		},

		renewLoan(loanId, days, today) {
			const loan = loans.find((item) => item.id === loanId && item.returnedOn === null);
			if (!loan) return Promise.resolve(false);
			loan.dueOn = addDays(loan.dueOn > today ? loan.dueOn : today, days);
			loan.renewals++;
			sync(loan.bookId);
			return Promise.resolve(true);
		},

		lend(bookId, name, phone, days, today) {
			const book = books.get(bookId);
			if (!book) return Promise.resolve('missing');
			if (active(bookId).length >= book.copies) return Promise.resolve('taken');
			// In famiglia il numero è spesso lo stesso: una persona è nome e telefono insieme.
			const reader =
				readers.find(
					(item) => digits(item.phone) === digits(phone) && normalize(item.name) === normalize(name)
				)?.id ?? addReader(name, phone);
			newLoan(bookId, reader, days, today);
			sync(bookId);
			return Promise.resolve('ok');
		},

		markReminded(loanId, today) {
			const loan = loans.find((item) => item.id === loanId && item.returnedOn === null);
			if (loan) loan.remindedOn = today;
			return Promise.resolve(loan !== undefined);
		}
	};
}
