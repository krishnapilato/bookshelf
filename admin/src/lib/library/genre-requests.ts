/**
 * Le azioni sui generi chiamate dal menu del genere: la scheda del libro resta aperta e il suo modulo non parte.
 * Dopo una riuscita si ricarica la pagina, così l'elenco e i conteggi sono quelli nuovi.
 */
import { deserialize } from '$app/forms';
import { refreshAll } from '$app/navigation';
import { action } from './action.ts';

export type GenreRequest = 'genere' | 'rinomina-genere' | 'togli-genere';
export type GenreOutcome = { done: true; name: string } | { done: false; problem: string };

const RETRY = 'Non è andato, riprova.';

function text(value: unknown): string | undefined {
	return typeof value === 'string' ? value : undefined;
}

/** Il messaggio di un rifiuto: quello del nome, o della famiglia, o uno generico. */
function refusal(data: Record<string, unknown> | undefined): string {
	const errors = (data?.['errors'] ?? {}) as Record<string, unknown>;
	return text(errors['name']) ?? text(errors['family']) ?? RETRY;
}

export async function sendGenre(name: GenreRequest, fields: Record<string, string>): Promise<GenreOutcome> {
	const body = new FormData();
	for (const [key, value] of Object.entries(fields)) body.set(key, value);
	let response: Response;
	try {
		response = await fetch(action(name), { method: 'POST', body, headers: { 'x-sveltekit-action': 'true' } });
	} catch {
		return { done: false, problem: 'Non è andato: controlla la connessione.' };
	}
	const result = deserialize(await response.text());
	if (result.type === 'failure') return { done: false, problem: refusal(result.data) };
	if (result.type !== 'success') return { done: false, problem: RETRY };
	await refreshAll();
	return { done: true, name: text(result.data?.['name']) ?? fields['name'] ?? '' };
}
