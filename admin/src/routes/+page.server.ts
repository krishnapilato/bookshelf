import { error, fail } from '@sveltejs/kit';
import * as v from 'valibot';
import { readCriteria } from '#lib/library/criteria.ts';
import { todayIso } from '#lib/library/format.ts';
import { bookForm, fieldErrors, formValues, idForm } from '#lib/library/forms.ts';
import { catalogGenres, catalogLetters, findEntry, searchCatalog, summary } from '#lib/server/library.ts';
import { deviceActions } from '#lib/server/device-actions.ts';
import { loanActions } from '#lib/server/loan-actions.ts';
import type { Store } from '#lib/server/store.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url, locals }) => {
	const { staff, store } = locals;
	if (!staff) error(401, 'Accesso richiesto');
	const criteria = readCriteria(url.searchParams);
	const today = todayIso();
	const [snapshot, devices] = await Promise.all([store.snapshot(), store.devices()]);
	const genres = catalogGenres(snapshot);
	return {
		criteria,
		today,
		...searchCatalog(snapshot, criteria, today),
		summary: summary(snapshot, today),
		letters: catalogLetters(snapshot),
		genres,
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

export const actions: Actions = {
	...loanActions,
	...deviceActions,

	salva: async ({ request, locals }) => {
		const values = await read(request);
		const result = v.safeParse(bookForm, values);
		if (!result.success) return refuse(400, 'salva', values['id'] ?? '', fieldErrors(result.issues));
		const out = await copiesOut(locals.store, result.output.id);
		if (result.output.copies < out) {
			const message = out === 1 ? 'Una copia è in prestito.' : `${String(out)} copie sono in prestito.`;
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
