import { describe, expect, it, vi } from 'vitest';
import * as v from 'valibot';
import { bookSchema, searchPageSchema } from './types.ts';
import { readCriteria, readOffset, readBook, bookParams } from './criteria.ts';
import { CatalogController } from './controller.ts';

const first = {
	id: '1',
	title: 'Un libro',
	author: 'R. Rossi',
	genres: [],
	year: null,
	dueBack: null,
	addedAt: '2024-02-29',
	recommended: false
};
const linked = { ...first, id: '2' };
const criteria = readCriteria(new URLSearchParams('q=libro'));

describe('catalogue boundaries', () => {
	it('ignores ambiguous parameters and malformed offsets', () => {
		const params = new URLSearchParams('q=a&q=b&libro=1&libro=2&da=20px&vista=elenco&vista=x');
		expect(readCriteria(params)).toMatchObject({ query: '', view: 'shelf' });
		expect(readBook(params)).toBeNull();
		expect(readOffset(params)).toBe(0);
		expect(bookParams(criteria, '1&vista=elenco')).toBe('q=libro');
	});
	it('normalizes labels and rejects invalid dates, identities and repeated records', () => {
		expect(v.parse(bookSchema, { ...first, title: '  Cafe\u0301\u202e   noir ' }).title).toBe('Café noir');
		expect(v.is(bookSchema, { ...first, addedAt: '2025-02-29' })).toBe(false);
		expect(v.is(bookSchema, { ...first, id: 'constructor' })).toBe(false);
		expect(v.is(searchPageSchema, { books: [first, first], total: 2 })).toBe(false);
	});
	it('counts source rows separately from a linked book, merging only once', async () => {
		const last = { ...first, id: '3' };
		const read = vi.fn(() => Promise.resolve({ books: [linked, last], total: 3 }));
		const controller = new CatalogController(criteria, [linked, first], 3, read, 1);
		expect(await Promise.all([controller.more(), controller.more()])).toStrictEqual([[last], []]);
		expect(await controller.more()).toStrictEqual([]);
		expect(read).toHaveBeenCalledExactlyOnceWith(criteria, 1);
	});
});
