/// <reference types="unplugin-icons/types/svelte" />
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Lang } from '#lib/i18n/translate.ts';
import type { Theme } from '#lib/library/preferences.ts';
import type { Staff } from '#lib/server/session.ts';
import type { Store } from '#lib/server/store.ts';

// See https://svelte.dev/docs/kit/types#app.d.ts
declare global {
	namespace App {
		interface PageData {
			lang?: Lang;
		}
		interface Locals {
			lang: Lang;
			theme: Theme;
			/** I dati: il catalogo finto o Supabase con la sessione di chi è entrato. */
			store: Store;
			/** Chi è entrato; assente sulla pagina d'accesso finché nessuno l'ha fatto. */
			staff?: Staff;
			/** Solo con Supabase: serve all'accesso e all'uscita. */
			supabase?: SupabaseClient;
		}
	}
}

export {};
