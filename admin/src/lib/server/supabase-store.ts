/**
 * I dati veri, su Supabase, con la sessione di chi è entrato: le regole del database (RLS) decidono cosa può
 * fare. Il catalogo di un piccolo comune sta comodamente in memoria, quindi si legge tutto e si cerca qui;
 * oltre qualche decina di migliaia di libri conviene spostare la ricerca nel database.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import * as v from 'valibot';
import {
	bookSchema,
	loanSchema,
	readerSchema,
	type Book,
	type Loan,
	type Reader
} from '#lib/library/types.ts';
import { splitAuthors, type Device, type Store } from './store.ts';

/** PostgREST risponde al massimo con 1.000 righe alla volta. */
const PAGE = 1000;

const BOOK_COLUMNS = 'id, title, authors, genres, year, due_back, added_at, isbn, publisher, copies, status';

const bookRow = v.object({
	id: v.number(),
	title: v.string(),
	authors: v.array(v.string()),
	genres: v.array(v.string()),
	year: v.nullable(v.number()),
	due_back: v.nullable(v.string()),
	added_at: v.string(),
	isbn: v.nullable(v.string()),
	publisher: v.nullable(v.string()),
	copies: v.number(),
	status: v.string()
});

const genreRow = v.object({ name: v.string(), family: v.string() });

/** Il codice di Postgres per una riga doppia: qui, un genere che c'è già (l'indice ignora le maiuscole). */
const UNIQUE_VIOLATION = '23505';

const deviceRow = v.object({
	id: v.number(),
	name: v.string(),
	created_at: v.string(),
	last_seen_at: v.nullable(v.string())
});

/** Il giorno in Italia, non in UTC: un libro aggiunto alle 00:30 è "di oggi". */
const romeDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' });

function toBook(row: v.InferOutput<typeof bookRow>): Book {
	return v.parse(bookSchema, {
		id: String(row.id),
		title: row.title,
		author: row.authors.join(', '),
		genres: row.genres.slice(0, 1),
		year: row.year,
		dueBack: row.due_back,
		addedAt: romeDay.format(new Date(row.added_at)),
		isbn: row.isbn,
		publisher: row.publisher,
		copies: row.copies,
		state: row.status === 'completing' ? 'completing' : 'ready'
	});
}

const readerRow = v.object({ id: v.number(), name: v.string(), phone: v.nullable(v.string()) });

const loanRow = v.object({
	id: v.number(),
	book_id: v.number(),
	reader_id: v.number(),
	started_on: v.string(),
	due_on: v.string(),
	returned_on: v.nullable(v.string()),
	renewals: v.number(),
	reminded_on: v.nullable(v.string()),
	readers: readerRow
});

function toReader({ id, name, phone }: v.InferOutput<typeof readerRow>): Reader {
	return v.parse(readerSchema, { id: String(id), name, phone });
}

function toLoan(row: v.InferOutput<typeof loanRow>): Loan {
	return v.parse(loanSchema, {
		id: String(row.id),
		bookId: String(row.book_id),
		readerId: String(row.reader_id),
		startedOn: row.started_on,
		dueOn: row.due_on,
		returnedOn: row.returned_on,
		renewals: row.renewals,
		remindedOn: row.reminded_on
	});
}

/** Un errore del database ferma la richiesta: meglio una pagina d'errore che dati a metà. */
function check<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
	if (result.error) throw new Error(`Supabase: ${result.error.message}`);
	if (result.data === null || result.data === undefined) throw new Error('Supabase: risposta vuota');
	return result.data;
}

export function supabaseStore(db: SupabaseClient): Store {
	async function allBooks(): Promise<Book[]> {
		const books: Book[] = [];
		for (let from = 0; ; from += PAGE) {
			const rows = check(
				await db
					.from('books')
					.select(BOOK_COLUMNS)
					.order('id')
					.range(from, from + PAGE - 1)
			);
			books.push(...v.parse(v.array(bookRow), rows).map(toBook));
			if (rows.length < PAGE) return books;
		}
	}

	return {
		async snapshot() {
			const [books, activeLoans] = await Promise.all([
				allBooks(),
				db
					.from('loans')
					.select(
						'id, book_id, reader_id, started_on, due_on, returned_on, renewals, reminded_on, readers(id, name, phone)'
					)
					.is('returned_on', null)
					.then(check)
			]);
			const loans = v.parse(v.array(loanRow), activeLoans);
			return {
				books,
				readers: loans.map((loan) => toReader(loan.readers)),
				loans: loans.map(toLoan)
			};
		},

		async genres() {
			const rows = check(await db.from('genres').select('name, family').order('id'));
			return v.parse(v.array(genreRow), rows);
		},

		async addGenre({ family, name }) {
			const { error } = await db.from('genres').insert({ family, name });
			if (error?.code === UNIQUE_VIOLATION) return 'exists';
			if (error) throw new Error(`Supabase: ${error.message}`);
			return 'ok';
		},

		async renameGenre({ old, name }) {
			const result: unknown = check(await db.rpc('rename_genre', { p_old: old, p_new: name }));
			return v.parse(v.picklist(['ok', 'exists', 'missing']), result);
		},

		async removeGenre(name) {
			const cleared = v.parse(v.number(), check(await db.rpc('delete_genre', { p_name: name })));
			return cleared < 0 ? null : cleared;
		},

		async returnLoan(loanId) {
			const result: unknown = check(await db.rpc('return_loan', { p_loan: Number(loanId) }));
			return result === true;
		},

		async renewLoan(loanId) {
			const { error } = await db.rpc('renew_loan', { p_loan: Number(loanId) });
			if (error?.message.includes('too_many_renewals')) return 'too_many_renewals';
			if (error?.message.includes('no_loan')) return 'not_found';
			if (error) throw new Error(`Supabase: ${error.message}`);
			return 'ok';
		},

		async updateBook({ id, title, author, genre, year, copies }) {
			const changes = {
				title,
				authors: splitAuthors(author),
				genres: genre ? [genre] : [],
				year,
				copies
			};
			const rows = check(await db.from('books').update(changes).eq('id', Number(id)).select('id'));
			return rows.length > 0;
		},

		async lend(bookId, name, phone) {
			const result: unknown = check(
				await db.rpc('lend_book', { p_book: Number(bookId), p_name: name, p_phone: phone })
			);
			return v.parse(v.picklist(['ok', 'taken', 'missing']), result);
		},

		async markReminded(loanId, today) {
			const rows = check(
				await db
					.from('loans')
					.update({ reminded_on: today })
					.eq('id', Number(loanId))
					.is('returned_on', null)
					.select('id')
			);
			return rows.length > 0;
		},

		async removeBook(id) {
			const rows = check(await db.from('books').delete().eq('id', Number(id)).select('id'));
			return rows.length > 0;
		},

		async devices(): Promise<Device[]> {
			const rows = check(
				await db
					.from('devices')
					.select('id, name, created_at, last_seen_at')
					.is('revoked_at', null)
					.order('created_at', { ascending: false })
			);
			return v.parse(v.array(deviceRow), rows).map((row) => ({
				id: String(row.id),
				name: row.name,
				createdAt: row.created_at,
				lastSeenAt: row.last_seen_at
			}));
		},

		async pairingCode(name) {
			return v.parse(v.string(), check(await db.rpc('create_pairing_code', { p_name: name })));
		},

		async revokeDevice(id) {
			const rows = check(
				await db
					.from('devices')
					.update({ revoked_at: new Date().toISOString() })
					.eq('id', Number(id))
					.is('revoked_at', null)
					.select('id')
			);
			return rows.length > 0;
		}
	};
}
