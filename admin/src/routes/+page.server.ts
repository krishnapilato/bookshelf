import { error, fail } from '@sveltejs/kit';
import * as v from 'valibot';
import { translate } from '#lib/i18n/translate.ts';
import { readCriteria } from '#lib/library/criteria.ts';
import { todayIso } from '#lib/library/format.ts';
import { bookForm, fieldErrors, formValues, idForm } from '#lib/library/forms.ts';
import { catalogGenres, catalogLetters, findEntry, searchCatalog, summary } from '#lib/server/library.ts';
import { groupGenres } from '#lib/library/types.ts';
import { deviceActions } from '#lib/server/device-actions.ts';
import { genreActions } from '#lib/server/genre-actions.ts';
import { loanActions } from '#lib/server/loan-actions.ts';
import type { Store } from '#lib/server/store.ts';
import type { Actions, PageServerLoad } from './$types';

/** Quanti libri ha ogni genere: il cestino del menu dice quanti ne resterebbero senza. */
function genreUse(books: readonly { genres: readonly string[] }[]): Record<string, number> {
	const use: Record<string, number> = {};
	for (const genre of books.flatMap((book) => book.genres)) use[genre] = (use[genre] ?? 0) + 1;
	return use;
}

export const load: PageServerLoad = async ({ url, locals }) => {
	const { staff, store } = locals;
	if (!staff) error(401, 'Accesso richiesto');
	const criteria = readCriteria(url.searchParams);
	const today = todayIso();
	const [snapshot, devices, genreList] = await Promise.all([
		store.snapshot(),
		store.devices(),
		store.genres()
	]);
	const genres = catalogGenres(snapshot);
	return {
		criteria,
		today,
		...searchCatalog(snapshot, criteria, today),
		summary: summary(snapshot, today),
		initials: catalogLetters(snapshot),
		genres,
		genreList: { families: groupGenres(genreList), use: genreUse(snapshot.books) },
		staff,
		devices,
		opened: findEntry(snapshot, url.searchParams.get('libro') ?? '', today)
	};
};

type Action = 'salva' | 'rimuovi';

/** Le risposte di errore dicono sempre a quale libro e a quale campo si riferiscono. */
function refuse(status: number, action: Action, id: string, errors: Record<string, string | undefined>) {
	return fail(status, { action, id, errors });
}

async function read(request: Request): Promise<Record<string, string>> {
	return formValues(await request.formData());
}

/** Le copie in prestito: non si può dire di averne di meno. */
async function copiesOut(store: Store, bookId: string): Promise<number> {
	const { loans } = await store.snapshot();
	return loans.filter((loan) => loan.bookId === bookId && loan.returnedOn === null).length;
}

/** Nessuno, uno dell'elenco, o quello che il libro ha già (anche se nell'elenco non c'è più). */
async function genreAllowed(store: Store, bookId: string, genre: string): Promise<boolean> {
	if (genre === '') return true;
	const [list, { books }] = await Promise.all([store.genres(), store.snapshot()]);
	return (
		list.some((entry) => entry.name === genre) ||
		books.some((book) => book.id === bookId && book.genres[0] === genre)
	);
}

export const actions: Actions = {
	...loanActions,
	...deviceActions,
	...genreActions,

	salva: async ({ request, locals }) => {
		const values = await read(request);
		const result = v.safeParse(bookForm, values);
		if (!result.success) return refuse(400, 'salva', values['id'] ?? '', fieldErrors(result.issues));
		if (!(await genreAllowed(locals.store, result.output.id, result.output.genre)))
			return refuse(400, 'salva', result.output.id, { genre: 'Scegli un genere dall’elenco.' });
		const out = await copiesOut(locals.store, result.output.id);
		if (result.output.copies < out) {
			const message =
				out === 1
					? 'Una copia è in prestito.'
					: translate(locals.lang, '{n} copie sono in prestito.', { n: out });
			return refuse(409, 'salva', result.output.id, { copies: message });
		}
		if (!(await locals.store.updateBook(result.output)))
			return refuse(404, 'salva', result.output.id, { form: 'Libro non trovato.' });
		return { action: 'salva' as const, id: result.output.id };
	},

	rimuovi: async ({ request, locals }) => {
		const result = v.safeParse(idForm, await read(request));
		if (!result.success) return refuse(400, 'rimuovi', '', { form: 'Richiesta non valida.' });
		const { id } = result.output;
		if (!(await locals.store.removeBook(id)))
			return refuse(404, 'rimuovi', id, { form: 'Libro non trovato.' });
		return { action: 'rimuovi' as const, id };
	}
};
