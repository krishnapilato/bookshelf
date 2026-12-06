import { fail, redirect } from '@sveltejs/kit';
import * as v from 'valibot';
import { fieldErrors, formValues } from '#lib/library/forms.ts';
import type { Actions, PageServerLoad } from './$types';

const signInForm = v.object({
	email: v.pipe(
		v.string(),
		v.trim(),
		v.toLowerCase(),
		v.email('Manca qualcosa nell’indirizzo: di solito è come nome@biblioteca.it.'),
		v.maxLength(254)
	),
	password: v.pipe(v.string(), v.minLength(1, 'Scrivi la password per continuare.'), v.maxLength(200))
});

export const load: PageServerLoad = ({ locals }) => {
	// Senza Supabase non c'è nulla da cui entrare: la prova locale è già aperta. In sviluppo però la pagina
	// si vede lo stesso, per provarla; "Avanti" apre il catalogo finto.
	if (!locals.supabase && !import.meta.env.DEV) redirect(303, '/');
	return {};
};

export const actions: Actions = {
	entra: async ({ request, locals }) => {
		const values = formValues(await request.formData());
		const result = v.safeParse(signInForm, values);
		if (!result.success)
			return fail(400, { email: values['email'] ?? '', errors: fieldErrors(result.issues) });
		if (!locals.supabase) redirect(303, '/');

		const { error } = await locals.supabase.auth.signInWithPassword(result.output);
		// Stesso messaggio per email sconosciuta e password sbagliata: non si rivela chi ha un account.
		if (error) {
			const busy = error.status === 429;
			return fail(busy ? 429 : 400, {
				email: result.output.email,
				errors: {
					form: busy
						? 'Tanti tentativi di fila: aspetta qualche minuto e riprova.'
						: 'Email e password non corrispondono. Riprova, oppure entra con la passkey.'
				}
			});
		}
		redirect(303, '/');
	},

	esci: async ({ locals }) => {
		await locals.supabase?.auth.signOut();
		redirect(303, '/accesso');
	}
};
