import { hasCriteria, readBook, readCriteria } from '#lib/catalog/criteria.ts';
import {
	catalogGenres,
	catalogLetters,
	openingShelf,
	searchCatalog,
	shelfWithBook
} from '#lib/server/catalog.ts';
import type { PageServerLoad } from './$types';

/** Without search or filters: the opening shelf. Otherwise the first page of the results. */
export const load: PageServerLoad = async ({ url }) => {
	const criteria = readCriteria(url.searchParams);
	const shelf = hasCriteria(criteria)
		? await searchCatalog(criteria)
		: { books: await openingShelf(), total: null };
	const linked = readBook(url.searchParams);
	return {
		criteria,
		linked,
		total: shelf.total,
		offset: shelf.books.length,
		books: await shelfWithBook(shelf.books, linked),
		letters: await catalogLetters(),
		genres: await catalogGenres()
	};
};
