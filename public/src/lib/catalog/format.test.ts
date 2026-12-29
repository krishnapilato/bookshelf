import { expect, test } from 'vitest';
import { sectionsOf } from './format.ts';
import type { Book } from './types.ts';

const by = (author: string) => ({ book: { author } as Book });

test('books are divided by the letter of the surname, and each section knows where it begins', () => {
	const items = [by('Carla Albani'), by('Ugo Àrditi'), by('Nino Neri')];
	expect(sectionsOf(items)).toStrictEqual([
		{ letter: 'A', start: 0, items: items.slice(0, 2) },
		{ letter: 'N', start: 2, items: items.slice(2) }
	]);
	expect(sectionsOf([])).toStrictEqual([]);
});
