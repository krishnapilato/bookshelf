import { TEXT } from '#lib/text.ts';

/** All kinds of the library, by family: the same as the management (admin/src/lib/library/types.ts). */
const GENRE_FAMILIES = [
	{
		name: 'Romanzi e racconti',
		genres: [
			'Narrativa',
			'Classici',
			'Avventura',
			'Fantascienza',
			'Fantasy',
			'Gialli',
			'Horror',
			'Romanzi rosa',
			'Romanzi storici'
		]
	},
	{ name: 'Ragazzi e fumetti', genres: ['Ragazzi', 'Fumetti'] },
	{ name: 'Poesia e teatro', genres: ['Poesia', 'Teatro'] },
	{
		name: 'Storia e società',
		genres: ['Storia', 'Biografie', 'Attualità', 'Politica', 'Diritto', 'Economia', 'Tradizioni']
	},
	{
		name: 'Scienza e pensiero',
		genres: ['Scienza', 'Natura', 'Salute', 'Psicologia', 'Filosofia', 'Religione', 'Lingue']
	},
	{ name: 'Arte e tempo libero', genres: ['Arte', 'Musica', 'Cucina', 'Sport', 'Viaggi'] }
] as const;

export interface GenreFamily {
	name: string;
	genres: string[];
}

/** The whole families; a kind of catalog that is not in any ends at the bottom, so you can always choose. */
export function genreFamilies(inUse: readonly string[]): GenreFamily[] {
	const known = new Set<string>(GENRE_FAMILIES.flatMap(({ genres }) => [...genres]));
	const others = inUse.filter((genre) => !known.has(genre));
	const families = GENRE_FAMILIES.map(({ name, genres }) => ({ name, genres: [...genres] as string[] }));
	return others.length > 0 ? [...families, { name: TEXT.filters.otherGenres, genres: others }] : families;
}
