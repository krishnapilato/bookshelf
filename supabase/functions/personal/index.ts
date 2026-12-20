// L'ingresso su Supabase Edge Functions. Indirizzo e chiave segreta li mette Supabase.
import { database } from './database.ts';
import { personal } from './personal.ts';

declare const Deno: {
	env: { get(name: string): string | undefined };
	serve(handler: (request: Request) => Promise<Response>): void;
};

// Non sono segreti. Il sito (cartella passkey/) non si cambia più: le passkey esistenti smetterebbero di valere.
const SITE = 'bookshelf-io.vercel.app';
// Uno per certificato che firma l'app: oggi la chiave di debug, poi anche quella del Play Store.
const ORIGINS = ['android:apk-key-hash:dxBqhGNT3ocGlKKJv-iVba60U2E-aZaY2FXO1yOiPAM'];

function setting(name: string): string {
	const value = Deno.env.get(name);
	if (!value) throw new Error(`${name} mancante`);
	return value;
}

const { default: key } = JSON.parse(setting('SUPABASE_SECRET_KEYS')) as { default: string };

Deno.serve(personal({ rpc: database(setting('SUPABASE_URL'), key), site: SITE, origins: ORIGINS }));
