import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { addDays, statusNote, surnameLetter } from './format.ts';
import { bookForm, genreForm, lendForm, renameGenreForm } from './forms.ts';
import { GENRE_FAMILIES, groupGenres, statusOf, type Book, type LoanView } from './types.ts';

const TODAY = '2026-11-24';
const book = (overrides: Partial<Book> = {}): Book => ({
	id: 'x-01',
	title: 'Il quaderno blu',
	author: 'Rosalba Fenu',
	genres: ['Narrativa'],
	year: 2001,
	dueBack: null,
	addedAt: '2020-01-01',
	isbn: null,
	publisher: null,
	copies: 1,
	state: 'ready',
	...overrides
});
const loan = (name: string, dueOn: string): LoanView => ({
	loan: {
		id: '1',
		bookId: 'x-01',
		readerId: '1',
		startedOn: '2026-11-02',
		dueOn,
		returnedOn: null,
		renewals: 0,
		remindedOn: null
	},
	reader: { id: '1', name, phone: '3331234567' }
});

describe('statusOf', () => {
	it('is late only from the day after the due date', () => {
		expect(statusOf(book({ dueBack: TODAY }), TODAY)).toBe('loan');
		expect(statusOf(book({ dueBack: addDays(TODAY, -1) }), TODAY)).toBe('late');
	});
});

describe('notes next to the status', () => {
	it('says who has the book and when it comes back', () => {
		const entry = {
			book: book({ dueBack: '2026-12-02' }),
			loans: [loan('Maria Rossi', '2026-12-02')],
			status: 'loan' as const
		};
		expect(statusNote(entry, TODAY, 'it')).toStrictEqual({
			who: 'Maria Rossi',
			when: 'torna il 2 dicembre',
			urgent: false
		});
		const two = { ...entry, loans: [...entry.loans, loan('Luca Neri', '2026-12-09')] };
		expect(statusNote(two, TODAY, 'it')?.who).toBe('Maria Rossi e un altro');
		expect(statusNote({ book: book(), loans: [], status: 'available' }, TODAY, 'it')).toBeNull();
	});

	it('marks a late book as urgent', () => {
		const entry = {
			book: book({ dueBack: '2026-11-20' }),
			loans: [loan('Maria Rossi', '2026-11-20')],
			status: 'late' as const
		};
		expect(statusNote(entry, TODAY, 'it')).toStrictEqual({
			who: 'Maria Rossi',
			when: 'doveva tornare il 20 novembre',
			urgent: true
		});
		expect(statusNote(entry, TODAY, 'en')?.when).toBe('was due back on 20 November');
	});

	it('shelves by surname, ignoring accents', () => {
		expect(surnameLetter('Émile Àlvarez')).toBe('A');
		expect(surnameLetter('  Cinzia   Carè ')).toBe('C');
	});
});

describe('bookForm', () => {
	const valid = {
		id: 'x-01',
		title: ' Il quaderno blu ',
		author: 'Rosalba Fenu',
		genre: 'Narrativa',
		year: '2001',
		copies: '2',
		addedAt: '2020-01-01'
	};

	it('trims text and turns year and copies into numbers', () => {
		expect(v.parse(bookForm, valid)).toMatchObject({
			title: 'Il quaderno blu',
			year: 2001,
			copies: 2
		});
	});

	it('rejects empty titles, impossible years and genres that are not words', () => {
		for (const bad of [
			{ title: '   ' },
			{ year: '20' },
			{ year: '2300' },
			{ copies: '0' },
			{ copies: 'due' },
			{ genre: '<script>' },
			{ genre: 'x'.repeat(41) },
			{ id: '../x' }
		]) {
			expect(v.safeParse(bookForm, { ...valid, ...bad }).success, JSON.stringify(bad)).toBe(false);
		}
	});
});

describe('lendForm', () => {
	it('accepts real names and numbers and rejects markup or short numbers', () => {
		const check = (name: string, phone: string) => v.safeParse(lendForm, { id: 'x-01', name, phone }).success;
		expect(check("Gianna D'Amico", '000 000 0000')).toBe(true);
		expect(check('<b>Maria</b>', '333 123 4567')).toBe(false);
		expect(check('Maria Rossi', '333 12')).toBe(false);
		expect(check('Maria Rossi', '34998989898')).toBe(false);
		expect(check('Maria Rossi', '+39 333 123 4567')).toBe(true);
	});
});

describe('genres', () => {
	it('groups the list by family, in menu order, keeping the order genres were added', () => {
		const families = groupGenres([
			{ name: 'Gialli', family: 'Romanzi e racconti' },
			{ name: 'Manga', family: 'Ragazzi e fumetti' },
			{ name: 'Narrativa', family: 'Romanzi e racconti' }
		]);
		expect(families.map(({ name }) => name)).toEqual(GENRE_FAMILIES.map(({ name }) => name));
		expect(families[0]?.genres).toEqual(['Gialli', 'Narrativa']);
		expect(families[1]?.genres).toEqual(['Manga']);
		expect(families[2]?.genres).toEqual([]);
	});

	it('accepts a new genre only with a name made of words and a known family', () => {
		const check = (family: string, name: string) => v.safeParse(genreForm, { family, name }).success;
		expect(check('Ragazzi e fumetti', ' Manga ')).toBe(true);
		expect(check('Ragazzi e fumetti', 'Libri d’avventura')).toBe(true);
		expect(check('Ragazzi e fumetti', '   ')).toBe(false);
		expect(check('Ragazzi e fumetti', '<b>Manga</b>')).toBe(false);
		expect(check('Cose varie', 'Manga')).toBe(false);
		expect(v.parse(renameGenreForm, { old: 'Gialli', name: ' Noir ' }).name).toBe('Noir');
	});
});
