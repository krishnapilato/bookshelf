/** Il client Supabase vero e proprio: un modulo a parte, così il gestionale lo carica solo quando serve. */
import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;

export function connect(url: string, key: string): SupabaseClient {
	client ??= createBrowserClient(url, key);
	return client;
}
