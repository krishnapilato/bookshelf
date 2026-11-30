import { describe, expect, it } from 'vitest';
import { activeFilters, defaultCriteria, readCriteria, writeCriteria } from './criteria.ts';

const read = (query: string) => readCriteria(new URLSearchParams(query));

describe('readCriteria', () => {
	it('reads every filter from Italian parameter names', () => {
		expect(
			read(
				'q=rossi&stato=ritardo&genere=Storia&lettera=C&recenti=1&gruppi=stato&sezione=ritardo&presta=1&pagina=3'
			)
		).toStrictEqual({
			query: 'rossi',
			status: 'late',
			genre: 'Storia',
			letter: 'C',
			recent: true,
			group: 'status',
			section: 'ritardo',
			lending: true,
			page: 3
		});
	});

	it('ignores values the interface could never produce instead of failing', () => {
		expect(read('stato=late&genere=%3Cb%3E&lettera=c&gruppi=autore&sezione=x&pagina=-4')).toStrictEqual(
			defaultCriteria()
		);
		expect(read('pagina=abc').page).toBe(1);
		// Una sezione vale solo per il proprio raggruppamento: un genere non apre un gruppo di stato.
		expect(read('gruppi=stato&sezione=Storia').section).toBeNull();
		expect(read('sezione=ritardo').section).toBeNull();
		expect(read('pagina=99999999').page).toBe(10_000);
	});

	it('caps the search at 80 characters and drops control characters', () => {
		expect(read(`q=${'a'.repeat(300)}`).query).toHaveLength(80);
		expect(read(`q=${encodeURIComponent('rossi\u0000\u001b')}`).query).toBe('rossi');
	});
});

describe('writeCriteria', () => {
	it('round-trips through the URL and leaves out defaults', () => {
		const criteria = {
			...defaultCriteria(),
			query: 'Carè',
			status: 'loan' as const,
			group: 'genre' as const,
			section: 'Cucina',
			lending: true,
			page: 2
		};
		expect(readCriteria(writeCriteria(criteria))).toStrictEqual(criteria);
		expect(writeCriteria(defaultCriteria()).toString()).toBe('');
		expect(writeCriteria({ ...defaultCriteria(), section: 'Cucina' }).has('sezione')).toBe(false);
	});
});

describe('activeFilters', () => {
	it('counts filters but not the search text, the grouping or the page', () => {
		expect(
			activeFilters({
				...defaultCriteria(),
				query: 'x',
				group: 'genre',
				section: 'Storia',
				page: 4
			})
		).toBe(0);
		expect(activeFilters({ ...defaultCriteria(), status: 'late', letter: 'B', recent: true })).toBe(3);
	});
});
