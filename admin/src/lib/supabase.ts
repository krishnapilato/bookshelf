/**
 * Il client Supabase del browser: serve al tempo reale e alle passkey, che passano dal browser. La sessione è
 * la stessa del server, nei cookie. `null` nella prova locale senza Supabase.
 *
 * Pesa una cinquantina di kB: si carica solo quando serve, dopo che la pagina è già pronta, così il primo
 * caricamento del gestionale resta leggero.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '$app/env/public';

let client: Promise<SupabaseClient | null> | undefined;

export function browserClient(): Promise<SupabaseClient | null> {
	const url = SUPABASE_URL;
	const key = SUPABASE_PUBLISHABLE_KEY;
	client ??=
		url && key
			? import('./supabase-browser.ts').then(({ connect }) => connect(url, key))
			: Promise.resolve(null);
	return client;
}
