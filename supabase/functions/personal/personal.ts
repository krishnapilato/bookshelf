// Lo spazio dei privati: fa entrare con la passkey e passa al database ciò che l'app chiede. È separato dal proxy
// della biblioteca e non ne conosce le tabelle. Chi vede che cosa lo decide il database (personal_space).
import {
	generateAuthenticationOptions,
	generateRegistrationOptions,
	verifyAuthenticationResponse,
	verifyRegistrationResponse,
	type AuthenticationResponseJSON,
	type RegistrationResponseJSON
} from '@simplewebauthn/server';
import { decodeClientDataJSON, isoBase64URL, isoUint8Array } from '@simplewebauthn/server/helpers';
import type { Rpc } from './database.ts';

export interface Settings {
	rpc: Rpc;
	/** Il dominio a cui sono legate le passkey: cambiarlo le rende inutilizzabili. */
	site: string;
	/** Le app ammesse: "android:apk-key-hash:" e l'impronta del certificato che le firma. */
	origins: string[];
}

type Body = Record<string, unknown>;

const MAX_BODY = 64 * 1024;
const PER_ADDRESS = 60;
const PER_PROFILE = 120;

/** Una risposta d'errore con un codice stabile, che l'app traduce in un messaggio. */
class Refused extends Error {
	readonly status: number;
	constructor(status: number, code: string) {
		super(code);
		this.status = status;
	}
}

async function sha256(text: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
	return isoUint8Array.toHex(new Uint8Array(digest));
}

async function read(request: Request): Promise<Body> {
	const text = await request.text();
	if (text.length > MAX_BODY) throw new Refused(413, 'too_big');
	try {
		const body: unknown = JSON.parse(text);
		if (typeof body === 'object' && body !== null) return body as Body;
	} catch {
		// Come un corpo che non è un oggetto.
	}
	throw new Refused(400, 'bad_request');
}

function challengeIn(credential: RegistrationResponseJSON | AuthenticationResponseJSON): string {
	try {
		return decodeClientDataJSON(credential.response.clientDataJSON).challenge;
	} catch {
		throw new Refused(400, 'bad_passkey');
	}
}

/** Una passkey che non torna (firma, dominio, app) è un rifiuto, non un guasto. */
async function verified<T extends { verified: boolean }>(check: Promise<T>): Promise<T & { verified: true }> {
	const result = await check.catch(() => null);
	if (!result?.verified) throw new Refused(403, 'bad_passkey');
	return result as T & { verified: true };
}

export function personal({ rpc, site, origins }: Settings): (request: Request) => Promise<Response> {
	const expected = { expectedOrigin: origins, expectedRPID: site };

	async function allow(who: string, max: number): Promise<void> {
		if (!(await rpc<boolean>('personal_allow', { p_who: who, p_max: max })))
			throw new Refused(429, 'slow_down');
	}

	/** Con un nome, per iscriversi; senza, per rientrare con la passkey che il telefono ha già. */
	async function passkeyOptions({ username }: Body): Promise<object> {
		if (username === undefined) {
			const options = await generateAuthenticationOptions({ rpID: site, userVerification: 'required' });
			await rpc('personal_add_challenge', { p_challenge: options.challenge, p_profile: null });
			return options;
		}
		if (!(await rpc<boolean>('personal_is_free', { p_username: username }))) throw new Refused(409, 'taken');
		const profile = crypto.randomUUID();
		const options = await generateRegistrationOptions({
			rpName: 'Bookshelf',
			rpID: site,
			userName: String(username),
			userID: new TextEncoder().encode(profile),
			authenticatorSelection: { residentKey: 'required', userVerification: 'required' }
		});
		await rpc('personal_add_challenge', { p_challenge: options.challenge, p_profile: profile });
		return options;
	}

	/** Il numero firmato era nostro, ancora valido e chiesto per questo scopo. Da qui non vale più. */
	async function useChallenge(challenge: string): Promise<string | null> {
		const used = await rpc<{ profile: string | null } | null>('personal_use_challenge', {
			p_challenge: challenge
		});
		if (!used) throw new Refused(403, 'passkey_expired');
		return used.profile;
	}

	/** Il gettone resta sul telefono; nel database solo la sua impronta. */
	async function newToken(): Promise<{ token: string; hash: string }> {
		const token = isoUint8Array.toHex(crypto.getRandomValues(new Uint8Array(32)));
		return { token, hash: await sha256(token) };
	}

	async function create({ credential, username, discoverable, email }: Body): Promise<object> {
		const response = credential as RegistrationResponseJSON;
		const expectedChallenge = challengeIn(response);
		const profile = await useChallenge(expectedChallenge);
		if (!profile) throw new Refused(403, 'bad_passkey');
		const { registrationInfo } = await verified(
			verifyRegistrationResponse({ response, expectedChallenge, ...expected })
		);
		const passkey = registrationInfo!.credential;
		const { token, hash } = await newToken();
		const created = await rpc<boolean>('personal_create', {
			p_profile: profile,
			p_username: username,
			p_discoverable: discoverable ?? false,
			p_email: email ?? null,
			p_passkey: passkey.id,
			p_public_key: isoBase64URL.fromBuffer(passkey.publicKey),
			p_counter: passkey.counter,
			p_token_hash: hash
		});
		if (!created) throw new Refused(409, 'taken');
		return { token };
	}

	async function signIn({ credential }: Body): Promise<object> {
		const response = credential as AuthenticationResponseJSON;
		const expectedChallenge = challengeIn(response);
		if (await useChallenge(expectedChallenge)) throw new Refused(403, 'bad_passkey');
		const passkey = await rpc<{ publicKey: string; counter: number } | null>('personal_passkey', {
			p_passkey: response.id
		});
		if (!passkey) throw new Refused(404, 'no_profile');
		const { authenticationInfo } = await verified(
			verifyAuthenticationResponse({
				response,
				expectedChallenge,
				...expected,
				credential: {
					id: response.id,
					publicKey: isoBase64URL.toBuffer(passkey.publicKey),
					counter: passkey.counter
				}
			})
		);
		const { token, hash } = await newToken();
		await rpc('personal_sign_in', {
			p_passkey: response.id,
			p_counter: authenticationInfo.newCounter,
			p_token_hash: hash
		});
		return { token };
	}

	/** Le rotte per chi non è ancora entrato; undefined se questa non lo è. */
	async function outside(route: string, id: string, request: Request): Promise<object | undefined> {
		const open = ['GET username', 'POST passkey', 'POST profile', 'POST session'];
		if (!open.includes(route)) return undefined;
		// shortcut: il primo indirizzo lo può inventare chi chiama; contro chi lo fa resta il tetto di iscrizioni al
		// giorno nel database. Da rivedere se Supabase documenterà un'intestazione sicura.
		const address = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '';
		await allow(await sha256(address), PER_ADDRESS);
		if (route === 'GET username') return { free: await rpc<boolean>('personal_is_free', { p_username: id }) };
		const body = await read(request);
		if (route === 'POST passkey') return passkeyOptions(body);
		return route === 'POST profile' ? create(body) : signIn(body);
	}

	/** Le rotte di chi è entrato. Un booleano dice se c'era qualcosa da fare; null è sempre riuscito. */
	async function inside(route: string, id: string, request: Request): Promise<object | boolean | null> {
		const token = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get('authorization') ?? '')?.[1];
		const hash = token && (await sha256(token));
		const me = hash && (await rpc<string | null>('personal_session', { p_token_hash: hash }));
		if (!me) throw new Refused(401, 'signed_out');
		await allow(me, PER_PROFILE);
		const mine = { p_profile: me };
		switch (route) {
			case 'DELETE session':
				return rpc('personal_sign_out', { p_token_hash: hash });
			case 'GET space':
				return rpc<object>('personal_space', mine);
			case 'PUT profile': {
				const { discoverable, email } = await read(request);
				return rpc('personal_update', { ...mine, p_discoverable: discoverable, p_email: email ?? null });
			}
			case 'DELETE profile':
				return rpc('personal_delete', mine);
			case 'PUT username': {
				const { username } = await read(request);
				if (!(await rpc<boolean>('personal_rename', { ...mine, p_username: username })))
					throw new Refused(409, 'taken');
				return null;
			}
			case 'GET people':
				return { people: await rpc<string[]>('personal_find', { ...mine, p_starts: id }) };
			case 'POST books':
				return rpc<object>('personal_add_book', { ...mine, p_book: await read(request) });
			case 'PUT books':
				return rpc<boolean>('personal_edit_book', { ...mine, p_book: id, p_data: await read(request) });
			case 'DELETE books':
				return rpc<boolean>('personal_undo', { ...mine, p_book: id, p_added_copy: false });
			case 'POST undo': {
				const { bookId, addedCopy } = await read(request);
				return rpc<boolean>('personal_undo', { ...mine, p_book: bookId, p_added_copy: addedCopy });
			}
			case 'PUT shares': {
				const { person, books } = await read(request);
				// Tutto il catalogo va chiesto con un null esplicito: un campo dimenticato non deve aprire ogni libro.
				if (books === undefined) throw new Refused(400, 'bad_request');
				return rpc<boolean>('personal_share', { ...mine, p_person: person, p_books: books });
			}
			case 'DELETE shares':
				return rpc<boolean>('personal_stop', { ...mine, p_share: id });
			default:
				throw new Refused(404, 'not_found');
		}
	}

	return async (request) => {
		const headers = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
		const fail = (status: number, error: string) => Response.json({ error }, { status, headers });
		try {
			// In produzione il percorso comincia con il nome della funzione.
			const [what = '', id = ''] = new URL(request.url).pathname.replace(/^.*\/personal\//, '').split('/');
			const route = `${request.method} ${what}`;
			const name = decodeURIComponent(id);
			const result = (await outside(route, name, request)) ?? (await inside(route, name, request));
			if (result === false) return fail(404, 'not_found');
			return typeof result === 'object' && result !== null
				? Response.json(result, { headers })
				: new Response(null, { status: 204, headers });
		} catch (error) {
			if (error instanceof Refused) return fail(error.status, error.message);
			if (error instanceof URIError) return fail(400, 'bad_request');
			const code = String((error as { code?: unknown }).code);
			if (code === '54000') return fail(409, 'too_many');
			// L'ISBN scritto correggendo un libro è già di un altro suo libro.
			if (code === '23505') return fail(409, 'same_isbn');
			// Dati che il database non accetta: tipo sbagliato (22…), campo mancante o fuori dalle regole.
			if (/^22|^23502$|^23514$/.test(code)) return fail(400, 'bad_request');
			console.error('richiesta non riuscita', error);
			return fail(502, 'unavailable');
		}
	};
}
