/**
 * Il catalogo finto, in memoria: per sviluppare e per i test senza database. Parte da mock/books.json e
 * mock/circulation.json; le modifiche durano finché il server resta acceso.
 */
import * as v from 'valibot';
import { bookSchema, GENRE_FAMILIES, type Book, type GenreEntry } from '#lib/library/types.ts';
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
	// Come la tabella appena creata: i generi di partenza, nel loro ordine.
	const genres: GenreEntry[] = GENRE_FAMILIES.flatMap(({ name: family, genres: names }) =>
		names.map((name) => ({ name, family }))
	);

	return {
		snapshot: () =>
			Promise.resolve({
				books: [...books.values()],
				readers: [...circulationStore.readers],
				loans: circulationStore.loans.filter((loan) => loan.returnedOn === null)
			}),

		...circulationStore,

		genres: () => Promise.resolve(genres.map((genre) => ({ ...genre }))),

		addGenre({ family, name }) {
			const taken = genres.some((genre) => genre.name.toLowerCase() === name.toLowerCase());
			if (taken) return Promise.resolve('exists');
			genres.push({ name, family });
			return Promise.resolve('ok');
		},

		renameGenre({ old, name }) {
			const entry = genres.find((genre) => genre.name === old);
			if (!entry) return Promise.resolve('missing');
			const taken = genres.some(
				(genre) => genre !== entry && genre.name.toLowerCase() === name.toLowerCase()
			);
			if (taken) return Promise.resolve('exists');
			entry.name = name;
			for (const book of books.values()) {
				if (book.genres[0] === old) books.set(book.id, { ...book, genres: [name] });
			}
			return Promise.resolve('ok');
		},

		removeGenre(name) {
			const index = genres.findIndex((genre) => genre.name === name);
			if (index < 0) return Promise.resolve(null);
			genres.splice(index, 1);
			let cleared = 0;
			for (const book of books.values()) {
				if (book.genres[0] !== name) continue;
				books.set(book.id, { ...book, genres: [] });
				cleared += 1;
			}
			return Promise.resolve(cleared);
		},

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
