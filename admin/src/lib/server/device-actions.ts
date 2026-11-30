/** I telefoni del menu profilo: servono da ogni pagina del gestionale, perché il menu è in tutte. */
import { fail, type ActionFailure, type RequestEvent } from '@sveltejs/kit';
import * as v from 'valibot';
import { deviceForm, deviceIdForm, fieldErrors, formValues, type FieldErrors } from '#lib/library/forms.ts';

type Refusal<A> = ActionFailure<{ action: A; id: string; errors: FieldErrors }>;

export const deviceActions = {
	/** Associa un telefono: il codice torna una volta sola, per il QR, e non resta da nessuna parte. */
	associa: async ({
		request,
		locals
	}: RequestEvent): Promise<
		Refusal<'associa'> | { action: 'associa'; id: string; code: string; name: string }
	> => {
		const result = v.safeParse(deviceForm, formValues(await request.formData()));
		if (!result.success) return fail(400, { action: 'associa', id: '', errors: fieldErrors(result.issues) });
		const code = await locals.store.pairingCode(result.output.name);
		return { action: 'associa', id: '', code, name: result.output.name };
	},

	revoca: async ({
		request,
		locals
	}: RequestEvent): Promise<Refusal<'revoca'> | { action: 'revoca'; id: string }> => {
		const result = v.safeParse(deviceIdForm, formValues(await request.formData()));
		if (!result.success)
			return fail(400, { action: 'revoca', id: '', errors: { form: 'Richiesta non valida.' } });
		if (!(await locals.store.revokeDevice(result.output.device))) {
			return fail(404, { action: 'revoca', id: '', errors: { form: 'Telefono non trovato.' } });
		}
		return { action: 'revoca', id: '' };
	}
};
