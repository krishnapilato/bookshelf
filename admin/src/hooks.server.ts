import { createServerClient } from '@supabase/ssr';
import { redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { sequence } from '@sveltejs/kit/hooks';
import { dev } from '$app/env';
import { ADMIN_UNPROTECTED_PREVIEW } from '$app/env/private';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '$app/env/public';
import * as v from 'valibot';
import { chooseLang, LANG_COOKIE, readTheme, THEME_COOKIE } from '#lib/library/preferences.ts';
import { memoryStore } from '#lib/server/memory-store.ts';
import { createHandle } from '#lib/server/security.ts';
import type { Store } from '#lib/server/store.ts';
import { demoStaff, staffMember } from '#lib/server/session.ts';
import { supabaseStore } from '#lib/server/supabase-store.ts';

const LOGIN = '/accesso';
const live = SUPABASE_URL !== undefined && SUPABASE_PUBLISHABLE_KEY !== undefined;

/** Il catalogo finto vive finché il server resta acceso: uno solo per tutte le richieste. */
let demo: Store | undefined;

const staffRow = v.object({ name: v.string() });

/**
 * Con Supabase ogni richiesta porta la sessione di chi è entrato (nei cookie) e il database applica le sue
 * regole. Chi non è del personale vede solo la pagina d'accesso.
 */
const session: Handle = async ({ event, resolve }) => {
	if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
		event.locals.store = demo ??= memoryStore();
		event.locals.staff = demoStaff();
		return resolve(event);
	}

	const supabase = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
		cookies: {
			getAll: () => event.cookies.getAll(),
			setAll: (cookies) => {
				for (const { name, value, options } of cookies) {
					event.cookies.set(name, value, { ...options, path: '/' });
				}
			}
		}
	});

	// getClaims verifica la firma del token: non ci si fida di un cookie solo perché c'è.
	const { data } = await supabase.auth.getClaims();
	const userId = data?.claims.sub;
	const row = userId
		? (await supabase.from('staff').select('name').eq('user_id', userId).maybeSingle()).data
		: null;
	const member = v.safeParse(staffRow, row);
	const atLogin = event.url.pathname === LOGIN;

	if (!member.success) {
		if (!atLogin) redirect(303, LOGIN);
	} else {
		if (atLogin && event.request.method === 'GET') redirect(303, '/');
		const email = data?.claims.email;
		event.locals.staff = staffMember(member.output.name, typeof email === 'string' ? email : null);
	}
	event.locals.supabase = supabase;
	event.locals.store = supabaseStore(supabase);

	return resolve(event, {
		filterSerializedResponseHeaders: (name) => name === 'content-range' || name === 'x-supabase-api-version'
	});
};

/** Tema e lingua di chi guarda, già scritti nella pagina che parte dal server. */
const preferences: Handle = ({ event, resolve }) => {
	const { cookies, locals, request } = event;
	locals.theme = readTheme(cookies.get(THEME_COOKIE));
	locals.lang = chooseLang(cookies.get(LANG_COOKIE), request.headers.get('accept-language'));
	return resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%lang%', locals.lang).replace('%theme%', locals.theme)
	});
};

export const handle = sequence(
	// Senza Supabase e fuori dallo sviluppo il gestionale non parte, salvo i test con il catalogo finto.
	createHandle({ locked: !dev && !live && !ADMIN_UNPROTECTED_PREVIEW }),
	preferences,
	session
);
