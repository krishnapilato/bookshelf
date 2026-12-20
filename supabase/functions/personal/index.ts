// L'ingresso su Supabase Edge Functions. Indirizzo e chiave segreta li mette Supabase; PERSONAL_SITE e
// PERSONAL_ORIGINS (separate da virgole) si impostano tra i segreti della funzione.
import { database } from './database.ts';
import { personal } from './personal.ts';

declare const Deno: {
	env: { get(name: string): string | undefined };
	serve(handler: (request: Request) => Promise<Response>): void;
};

function setting(name: string): string {
	const value = Deno.env.get(name);
	if (!value) throw new Error(`${name} mancante`);
	return value;
}

const { default: key } = JSON.parse(setting('SUPABASE_SECRET_KEYS')) as { default: string };

Deno.serve(
	personal({
		rpc: database(setting('SUPABASE_URL'), key),
		site: setting('PERSONAL_SITE'),
		origins: setting('PERSONAL_ORIGINS').split(',')
	})
);
