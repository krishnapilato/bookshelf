import { defineEnvVars } from '@sveltejs/kit/env';
import * as v from 'valibot';

/** Vuoto o assente diventa `undefined`: senza Supabase il gestionale usa il catalogo finto. */
const optional = <T extends v.GenericSchema<string, string>>(schema: T) =>
	v.pipe(
		v.optional(v.string()),
		v.transform((value) => (value === '' ? undefined : value)),
		v.optional(schema)
	);

export const variables = defineEnvVars({
	ADMIN_UNPROTECTED_PREVIEW: {
		description:
			'Solo per i test con il catalogo finto: "true" permette di avviare la build senza Supabase. Con Supabase non conta: serve sempre l’accesso.',
		schema: v.pipe(
			v.optional(v.string(), 'false'),
			v.transform((value) => value === 'true')
		)
	},
	SUPABASE_URL: {
		description: 'Indirizzo del progetto Supabase (https://<ref>.supabase.co). Assente: catalogo finto.',
		public: true,
		schema: optional(v.pipe(v.string(), v.url(), v.startsWith('https://')))
	},
	PROXY_URL: {
		description:
			'Indirizzo del proxy Go che usa l’app Android: finisce nel QR con cui si associa un telefono.',
		public: true,
		schema: optional(v.pipe(v.string(), v.url(), v.startsWith('https://')))
	},
	SUPABASE_PUBLISHABLE_KEY: {
		description:
			'Chiave pubblica di Supabase (sb_publishable_…): da sola non apre nulla, decidono le regole RLS.',
		public: true,
		schema: optional(v.pipe(v.string(), v.startsWith('sb_publishable_')))
	}
});
