/**
 * L'elenco dei generi, dal menu del genere: aggiungere (il "+"), rinominare (la matita), togliere (il cestino).
 * Il menu le chiama senza lasciare la scheda del libro e poi si ricarica l'elenco; un errore torna come testo,
 * da mostrare lì dove si stava scrivendo.
 */
import { fail, type ActionFailure, type RequestEvent } from '@sveltejs/kit';
import * as v from 'valibot';
import {
	fieldErrors,
	formValues,
	genreForm,
	removeGenreForm,
	renameGenreForm,
	type FieldErrors
} from '#lib/library/forms.ts';

type GenreAction = 'genere' | 'rinomina-genere' | 'togli-genere';
type Refusal<A extends GenreAction> = ActionFailure<{ action: A; id: string; errors: FieldErrors }>;
interface Done<A extends GenreAction> {
	action: A;
	id: string;
	name: string;
}

const EXISTS = 'C’è già un genere con questo nome.';
const MISSING = 'Questo genere non c’è più.';

function refuse<A extends GenreAction>(status: number, action: A, errors: FieldErrors): Refusal<A> {
	return fail(status, { action, id: '', errors });
}

export const genreActions = {
	genere: async ({ request, locals }: RequestEvent): Promise<Refusal<'genere'> | Done<'genere'>> => {
		const result = v.safeParse(genreForm, formValues(await request.formData()));
		if (!result.success) return refuse(400, 'genere', fieldErrors(result.issues));
		const outcome = await locals.store.addGenre(result.output);
		if (outcome === 'exists') return refuse(409, 'genere', { name: EXISTS });
		return { action: 'genere', id: '', name: result.output.name };
	},

	'rinomina-genere': async ({
		request,
		locals
	}: RequestEvent): Promise<Refusal<'rinomina-genere'> | Done<'rinomina-genere'>> => {
		const result = v.safeParse(renameGenreForm, formValues(await request.formData()));
		if (!result.success) return refuse(400, 'rinomina-genere', fieldErrors(result.issues));
		const outcome = await locals.store.renameGenre(result.output);
		if (outcome === 'exists') return refuse(409, 'rinomina-genere', { name: EXISTS });
		if (outcome === 'missing') return refuse(404, 'rinomina-genere', { name: MISSING });
		return { action: 'rinomina-genere', id: '', name: result.output.name };
	},

	'togli-genere': async ({
		request,
		locals
	}: RequestEvent): Promise<Refusal<'togli-genere'> | Done<'togli-genere'>> => {
		const result = v.safeParse(removeGenreForm, formValues(await request.formData()));
		if (!result.success) return refuse(400, 'togli-genere', { name: 'Richiesta non valida.' });
		if ((await locals.store.removeGenre(result.output.name)) === null)
			return refuse(404, 'togli-genere', { name: MISSING });
		return { action: 'togli-genere', id: '', name: result.output.name };
	}
};
