/**
 * I prestiti, dalla scheda del libro. Le risposte di errore dicono sempre a quale azione e a quale campo si
 * riferiscono, come le altre del gestionale.
 */
import { fail, type ActionFailure, type RequestEvent } from '@sveltejs/kit';
import * as v from 'valibot';
import { todayIso } from '#lib/library/format.ts';
import { fieldErrors, formValues, lendForm, loanForm, type FieldErrors } from '#lib/library/forms.ts';
import type { LendOutcome, RenewOutcome } from './store.ts';

/** Ciò che si dice al banco quando un rinnovo non va. */
const OUTCOME_MESSAGES: Record<Exclude<RenewOutcome, 'ok'>, string> = {
	too_many_renewals: 'Questo prestito è già stato rinnovato due volte.',
	not_found: 'Prestito non trovato.'
};

/** Perché un libro non si può dare. */
const LEND_REFUSED: Record<Exclude<LendOutcome, 'ok'>, { status: number; message: string }> = {
	taken: { status: 409, message: 'Nessuna copia libera: sono tutte in prestito.' },
	missing: { status: 404, message: 'Libro non trovato.' }
};

type LoanAction = 'presta' | 'restituito' | 'rinnova' | 'sollecitato';
type Outcome = Promise<
	ActionFailure<{ action: LoanAction; id: string; errors: FieldErrors }> | { action: LoanAction; id: string }
>;

async function read(event: RequestEvent): Promise<Record<string, string>> {
	return formValues(await event.request.formData());
}

export const loanActions = {
	/** Il libro si dà a una persona: da qui parte il prestito. */
	presta: async (event: RequestEvent): Outcome => {
		const values = await read(event);
		const result = v.safeParse(lendForm, values);
		if (!result.success) {
			return fail(400, { action: 'presta', id: values['id'] ?? '', errors: fieldErrors(result.issues) });
		}
		const { id, name, phone } = result.output;
		const outcome = await event.locals.store.lend(id, name, phone, todayIso());
		if (outcome !== 'ok') {
			const { status, message } = LEND_REFUSED[outcome];
			return fail(status, { action: 'presta', id, errors: { form: message } });
		}
		return { action: 'presta', id };
	},

	restituito: async (event: RequestEvent): Outcome => {
		const result = v.safeParse(loanForm, await read(event));
		if (!result.success)
			return fail(400, { action: 'restituito', id: '', errors: { form: 'Richiesta non valida.' } });
		if (!(await event.locals.store.returnLoan(result.output.loan, todayIso()))) {
			return fail(404, { action: 'restituito', id: '', errors: { form: 'Prestito già chiuso.' } });
		}
		return { action: 'restituito', id: '' };
	},

	rinnova: async (event: RequestEvent): Outcome => {
		const result = v.safeParse(loanForm, await read(event));
		if (!result.success)
			return fail(400, { action: 'rinnova', id: '', errors: { form: 'Richiesta non valida.' } });
		const outcome = await event.locals.store.renewLoan(result.output.loan, todayIso());
		if (outcome !== 'ok')
			return fail(409, { action: 'rinnova', id: '', errors: { form: OUTCOME_MESSAGES[outcome] } });
		return { action: 'rinnova', id: '' };
	},

	/** Il lettore in ritardo è stato sollecitato: la scheda ricorda il giorno. */
	sollecitato: async (event: RequestEvent): Outcome => {
		const result = v.safeParse(loanForm, await read(event));
		if (!result.success)
			return fail(400, { action: 'sollecitato', id: '', errors: { form: 'Richiesta non valida.' } });
		if (!(await event.locals.store.markReminded(result.output.loan, todayIso()))) {
			return fail(404, { action: 'sollecitato', id: '', errors: { form: 'Prestito già chiuso.' } });
		}
		return { action: 'sollecitato', id: '' };
	}
};
