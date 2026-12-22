/** Le righe che servono mentre si scorre, a partire da `da`: stessi parametri della pagina. */
import { error } from '@sveltejs/kit';
import { readCriteria } from '#lib/library/criteria.ts';
import { todayIso } from '#lib/library/format.ts';
import { searchCatalog } from '#lib/server/library.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url, locals }) => {
	if (!locals.staff) error(401, 'Accesso richiesto');
	const from = Number(url.searchParams.get('da'));
	if (!Number.isSafeInteger(from) || from < 0) error(400, 'Richiesta non valida');
	const snapshot = await locals.store.snapshot();
	return Response.json(searchCatalog(snapshot, readCriteria(url.searchParams), todayIso(), from).entries);
};
