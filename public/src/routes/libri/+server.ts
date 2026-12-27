import { hasCriteria, readCriteria, readOffset } from '#lib/catalog/criteria.ts';
import { searchCatalog } from '#lib/server/catalog.ts';
import type { RequestHandler } from './$types';

const headers = { 'cache-control': 'public, max-age=60' };

/** Le pagine successive dei risultati, mentre si scorre lo scaffale. Sola lettura. */
export const GET: RequestHandler = async ({ url }) => {
	const criteria = readCriteria(url.searchParams);
	const offset = readOffset(url.searchParams);
	if (!hasCriteria(criteria)) return Response.json({ books: [], total: 0 }, { headers });
	return Response.json(await searchCatalog(criteria, offset), { headers });
};
