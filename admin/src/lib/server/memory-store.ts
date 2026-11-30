/**
 * Il catalogo finto, in memoria: per sviluppare e per i test senza database. Parte da mock/books.json e
 * mock/circulation.json; le modifiche durano finché il server resta acceso.
 */
import * as v from 'valibot';
import { bookSchema, type Book } from '#lib/library/types.ts';
import mockBooks from './mock/books.json';
import mockCirculation from './mock/circulation.json';
import { memoryCirculation } from './memory-circulation.ts';
import { splitAuthors, type Device, type Store } from './store.ts';

const circulationSchema = v.object({
	overdue: v.array(v.object({ bookId: v.string(), dueBack: v.pipe(v.string(), v.isoDate()) }))
});

/** I libri finti hanno solo i campi del sito: gli altri prendono i valori di un libro già controllato. */
function mockBook(raw: unknown): Book {
	const { genre, ...rest } = raw as { genre?: string | null };
	const base = {
		isbn: null,
		publisher: null,
		copies: 1,
		state: 'ready',
		genres: genre ? [genre] : []
	};
	return v.parse(bookSchema, { ...base, ...rest });
}

export function memoryStore(): Store {
	const books = new Map(mockBooks.map(mockBook).map((book) => [book.id, book]));
	const circulation = v.parse(circulationSchema, mockCirculation);
	for (const { bookId, dueBack } of circulation.overdue) {
		const book = books.get(bookId);
		if (book) books.set(bookId, { ...book, dueBack });
	}
	const circulationStore = memoryCirculation(books);
	const devices: Device[] = [];

	return {
		snapshot: () =>
			Promise.resolve({
				books: [...books.values()],
				readers: [...circulationStore.readers],
				loans: circulationStore.loans.filter((loan) => loan.returnedOn === null)
			}),

		...circulationStore,

		updateBook({ id, author, genre, ...changes }) {
			const book = books.get(id);
			if (!book) return Promise.resolve(false);
			books.set(id, {
				...book,
				...changes,
				author: splitAuthors(author).join(', '),
				genres: genre ? [genre] : []
			});
			return Promise.resolve(true);
		},

		removeBook(id) {
			circulationStore.forget(id);
			return Promise.resolve(books.delete(id));
		},

		devices: () => Promise.resolve([...devices]),

		pairingCode(name) {
			devices.unshift({
				id: String(devices.length + 1),
				name,
				createdAt: new Date().toISOString(),
				lastSeenAt: null
			});
			return Promise.resolve('prova-locale-'.padEnd(48, '0'));
		},

		revokeDevice(id) {
			const index = devices.findIndex((device) => device.id === id);
			if (index >= 0) devices.splice(index, 1);
			return Promise.resolve(index >= 0);
		}
	};
}
