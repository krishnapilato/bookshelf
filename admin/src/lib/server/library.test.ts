import { describe, expect, it } from 'vitest';
import { defaultCriteria, type Criteria } from '#lib/library/criteria.ts';
import { addDays } from '#lib/library/format.ts';
import { findEntry, searchCatalog, summary } from './library.ts';
import { memoryStore } from './memory-store.ts';

const TODAY = '2026-11-24';
const store = memoryStore();
const search = async (changes: Partial<Criteria>) =>
	searchCatalog(await store.snapshot(), { ...defaultCriteria(), ...changes }, TODAY);
const counts = async () => summary(await store.snapshot(), TODAY);
const entryOf = async (bookId: string) => findEntry(await store.snapshot(), bookId, TODAY);
const firstAvailable = async () => {
	const [entry] = (await search({ status: 'available' })).entries;
	if (!entry) throw new Error('nessun libro disponibile nel catalogo finto');
	return entry.book;
};

describe('searchCatalog', () => {
	it('pages through every result exactly once', async () => {
		const { total, pages } = await search({ status: 'loan' });
		const seen = new Set<string>();
		for (let page = 1; page <= pages; page++) {
			for (const { book } of (await search({ status: 'loan', page })).entries) seen.add(book.id);
		}
		expect(seen.size).toBe(total);
	});

	it('clamps a page past the end to the last one', async () => {
		const result = await search({ status: 'late', page: 9_999 });
		expect(result.page).toBe(result.pages);
		expect(result.entries.length).toBeGreaterThan(0);
	});

	it('lists the oldest overdue loans first', async () => {
		const dates = (await search({ status: 'late' })).entries.map((e) => e.book.dueBack ?? '');
		expect(dates).toStrictEqual(dates.toSorted());
		for (const date of dates) expect(date < TODAY).toBe(true);
	});

	it('splits the results into status groups, desk priorities first, with counts that add up', async () => {
		const { groups, total, entries } = await search({ group: 'status' });
		expect(groups.map((g) => g.key)).toStrictEqual(['ritardo', 'prestito', 'disponibili']);
		expect(groups.reduce((sum, g) => sum + g.total, 0)).toBe(total);
		expect(groups.find((g) => g.key === 'ritardo')?.total).toBe((await search({ status: 'late' })).total);
		// Nessuna sezione aperta: nessuna riga da caricare.
		expect(entries).toStrictEqual([]);
	});

	it('pages the open group on its own and sorts it like the matching filter', async () => {
		const open = await search({ group: 'status', section: 'ritardo', page: 2 });
		const filter = await search({ status: 'late', page: 2 });
		expect(open.entries.map((e) => e.book.id)).toStrictEqual(filter.entries.map((e) => e.book.id));
		expect(open.pages).toBe(filter.pages);
		expect(open.page).toBe(2);
	});

	it('drops empty groups and keeps filters inside the groups', async () => {
		const { groups } = await search({ group: 'genre', genre: 'Cucina', status: 'late' });
		expect(groups).toHaveLength(1);
		expect(groups[0]?.key).toBe('Cucina');
		expect(groups[0]?.total).toBe((await search({ genre: 'Cucina', status: 'late' })).total);
	});

	it('keeps "recent" to books that arrived in the last 30 days', async () => {
		for (const { book } of (await search({ recent: true })).entries) {
			expect(book.addedAt >= addDays(TODAY, -30)).toBe(true);
		}
	});
});

describe('circulation', () => {
	it('remembers when a late reader was reminded', async () => {
		const [late] = (await search({ status: 'late' })).entries;
		const loan = (await store.snapshot()).loans.find(
			(l) => l.bookId === late?.book.id && l.returnedOn === null
		);
		expect(await store.markReminded(loan?.id ?? '', TODAY)).toBe(true);
		expect((await store.snapshot()).loans.find((l) => l.id === loan?.id)?.remindedOn).toBe(TODAY);
	});

	it('saves edits to the book data', async () => {
		const book = await firstAvailable();
		expect(
			await store.updateBook({
				...book,
				genre: 'Gialli',
				title: 'Titolo corretto',
				copies: 3
			})
		).toBe(true);
		const [saved] = (await search({ query: 'Titolo corretto' })).entries;
		expect(saved?.book).toMatchObject({ id: book.id, genres: ['Gialli'], copies: 3 });
	});

	it('lends a free copy for 30 days, to one person per copy', async () => {
		const book = await firstAvailable();
		const before = (await counts()).onLoan;
		expect(await store.lend(book.id, 'Maria Rossi', '333 123 4567', TODAY)).toBe('ok');
		expect(await store.lend(book.id, 'Rita Galli', '02 8765 4321', TODAY)).toBe('taken');
		expect(await store.lend('non-esiste', 'Rita Galli', '02 8765 4321', TODAY)).toBe('missing');
		expect((await counts()).onLoan).toBe(before + 1);
		const entry = await entryOf(book.id);
		expect(entry?.status).toBe('loan');
		expect(entry?.book.dueBack).toBe(addDays(TODAY, 30));
	});

	it('keeps a book available until its last copy is out', async () => {
		const book = await firstAvailable();
		await store.updateBook({ ...book, genre: 'Gialli', copies: 2 });
		expect(await store.lend(book.id, 'Maria Rossi', '333 123 4567', TODAY)).toBe('ok');
		expect((await entryOf(book.id))?.status).toBe('available');
		expect(await store.lend(book.id, 'Rita Galli', '02 8765 4321', TODAY)).toBe('ok');
		expect((await entryOf(book.id))?.status).toBe('loan');
	});

	it('renews twice at most, and puts the book back on the shelf when it returns', async () => {
		const book = await firstAvailable();
		await store.lend(book.id, 'Anna Bianchi', '333 765 4321', TODAY);
		const loan = (await entryOf(book.id))?.loans[0]?.loan.id ?? '';
		expect(await store.renewLoan(loan, TODAY)).toBe('ok');
		expect(await store.renewLoan(loan, TODAY)).toBe('ok');
		expect(await store.renewLoan(loan, TODAY)).toBe('too_many_renewals');
		expect(await store.returnLoan(loan, TODAY)).toBe(true);
		expect((await entryOf(book.id))?.book.dueBack).toBeNull();
	});

	it('keeps name and phone of who has a book, and finds it by that name', async () => {
		const book = await firstAvailable();
		await store.lend(book.id, 'Sara Vattelapesca', '348 222 3344', TODAY);
		expect((await entryOf(book.id))?.loans.map((view) => view.reader)).toMatchObject([
			{ name: 'Sara Vattelapesca', phone: '348 222 3344' }
		]);
		const found = await search({ query: 'sara vattelapesca' });
		expect(found.entries.map((entry) => entry.book.id)).toStrictEqual([book.id]);
	});

	it('does not mix up two people who share a phone number', async () => {
		for (const name of ['Carlo Fumagalli', 'Dora Fumagalli']) {
			const book = await firstAvailable();
			await store.lend(book.id, name, '0383 11 22 33', TODAY);
			expect((await entryOf(book.id))?.loans[0]?.reader?.name).toBe(name);
		}
	});

	it('removes a book together with its loans', async () => {
		const book = await firstAvailable();
		await store.lend(book.id, 'Elena Sala', '02 7788 9900', TODAY);
		expect(await store.removeBook(book.id)).toBe(true);
		const snapshot = await store.snapshot();
		expect(snapshot.books.some((item) => item.id === book.id)).toBe(false);
		expect(snapshot.loans.some((loan) => loan.bookId === book.id)).toBe(false);
	});
});

describe('genre list', () => {
	it('adds, renames and removes genres, carrying the change to the books that have them', async () => {
		const own = memoryStore();
		const used = (await own.snapshot()).books.find((book) => book.genres.length > 0);
		if (!used) throw new Error('nessun libro con un genere nel catalogo finto');
		const [genre = ''] = used.genres;
		const holders = async (name: string) =>
			(await own.snapshot()).books.filter((book) => book.genres[0] === name).length;
		const before = await holders(genre);

		expect(await own.addGenre({ family: 'Ragazzi e fumetti', name: 'Manga' })).toBe('ok');
		expect(await own.addGenre({ family: 'Ragazzi e fumetti', name: 'manga' })).toBe('exists');
		expect((await own.genres()).at(-1)).toEqual({ name: 'Manga', family: 'Ragazzi e fumetti' });

		expect(await own.renameGenre({ old: genre, name: 'Manga' })).toBe('exists');
		expect(await own.renameGenre({ old: 'Nessuno così', name: 'Altro' })).toBe('missing');
		expect(await own.renameGenre({ old: genre, name: 'Rinominato' })).toBe('ok');
		expect(await holders('Rinominato')).toBe(before);
		expect(await holders(genre)).toBe(0);

		expect(await own.removeGenre('Rinominato')).toBe(before);
		expect(await own.removeGenre('Rinominato')).toBeNull();
		expect(await holders('Rinominato')).toBe(0);
		expect((await own.genres()).some((entry) => entry.name === 'Rinominato')).toBe(false);
	});
});
