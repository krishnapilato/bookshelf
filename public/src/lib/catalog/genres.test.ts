import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { genreFamilies } from './genres.ts';

describe('genreFamilies', () => {
	it('offers every genre of the library once, whatever the catalog holds', () => {
		const all = genreFamilies([]).flatMap(({ genres }) => genres);
		expect(all).toContain('Narrativa');
		expect(all).toContain('Viaggi');
		expect(new Set(all).size).toBe(all.length);
	});

	it('is the same list as the desk app, which shares no code with the site', () => {
		const admin = readFileSync(
			new URL('../../../../admin/src/lib/library/types.ts', import.meta.url),
			'utf8'
		);
		const families = /GENRE_FAMILIES = \[([\s\S]*?)\] as const/.exec(admin)?.[1] ?? '';
		const listed = [...families.matchAll(/genres: \[([^\]]*)\]/g)].flatMap(([, genres = '']) =>
			[...genres.matchAll(/'([^']+)'/g)].map(([, genre = '']) => genre)
		);
		expect(genreFamilies([]).flatMap(({ genres }) => genres)).toStrictEqual(listed);
	});

	it('keeps a genre nobody foresaw, at the end', () => {
		expect(genreFamilies(['Narrativa', 'Numismatica']).at(-1)).toStrictEqual({
			name: 'Altri',
			genres: ['Numismatica']
		});
	});
});
