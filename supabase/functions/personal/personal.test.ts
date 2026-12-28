// Prova la funzione intera contro un Postgres vero, in memoria, con tutte le migrazioni della biblioteca.
// Il telefono è finto ma firma davvero: se la verifica delle passkey smette di controllare, qui si vede.
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomBytes, sign, type KeyObject } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { before, beforeEach, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { isoCBOR } from '@simplewebauthn/server/helpers';
import { database } from './database.ts';
import { personal } from './personal.ts';

const SITE = 'libri.example';
const APP = 'android:apk-key-hash:prova';
const MIGRATIONS = new URL('../../migrations/', import.meta.url);
const OURS = '20261220120000_spazio_privato.sql';

// Ciò che Supabase ha già e un Postgres nuovo no: ruoli, utenti, permessi dati di base, pianificatore.
const SUPABASE = `
	create role anon; create role authenticated; create role service_role bypassrls;
	create schema extensions; create schema auth; create schema cron;
	grant usage on schema public to anon, authenticated, service_role;
	alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
	alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
	alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
	create table auth.users (id uuid primary key);
	create function auth.uid() returns uuid language sql stable as
		$$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
	create function cron.schedule(text, text, text) returns bigint language sql as 'select 1::bigint';
	create function cron.unschedule(text) returns boolean language sql as 'select true';
	create publication supabase_realtime;
`;

/** Tutto ciò che definisce la biblioteca: tabelle, colonne, permessi, regole, funzioni, trigger, tempo reale. */
const LIBRARY = `
	select 'tabella ' || c.relname || ' ' || c.relkind::text || ' ' || c.relrowsecurity || ' ' || coalesce(c.relacl::text, '') as it
		from pg_class c where c.relnamespace = 'public'::regnamespace
	union all select 'colonna ' || a.attrelid::regclass || ' ' || a.attname || ' ' || format_type(a.atttypid, a.atttypmod)
		|| ' ' || a.attnotnull || ' ' || coalesce(a.attacl::text, '')
		from pg_attribute a join pg_class c on c.oid = a.attrelid where c.relnamespace = 'public'::regnamespace
	union all select 'vincolo ' || conrelid::regclass || ' ' || pg_get_constraintdef(oid)
		from pg_constraint where connamespace = 'public'::regnamespace
	union all select 'regola ' || p::text from pg_policies p
	union all select 'funzione ' || pg_get_functiondef(oid) || ' ' || coalesce(proacl::text, '') from pg_proc
		where pronamespace = 'public'::regnamespace and not starts_with(proname, 'personal_')
	union all select 'trigger ' || pg_get_triggerdef(oid) from pg_trigger where not tgisinternal
	union all select 'tempo reale ' || p::text from pg_publication_tables p
	union all select 'genere ' || g::text from public.genres g
	order by 1`;

let db: PGlite;
let call: (request: Request) => Promise<Response>;
let libraryBefore: unknown[];
let libraryAfter: unknown[];

const migration = (name: string) =>
	readFileSync(new URL(name, MIGRATIONS), 'utf8').replace('create extension if not exists pg_cron;', '');

/** Risponde come PostgREST: gli argomenti sono JSON, il ruolo è service_role, gli errori portano il codice. */
async function postgrest(name: string, args: string): Promise<Response> {
	const { rows } = await db.query<{ args: string; nothing: boolean }>(
		`select pg_get_function_arguments(oid) as args, prorettype = 'void'::regtype as nothing from pg_proc
			where pronamespace = 'public'::regnamespace and proname = $1`,
		[name]
	);
	const found = rows[0]!;
	const names = found.args.split(', ').map((arg) => arg.split(' ')[0]!);
	assert.deepEqual(Object.keys(JSON.parse(args) as object).sort(), names.sort(), `argomenti di ${name}`);
	const invoke = `public.${name}(${names.map((arg) => `${arg} => a.${arg}`).join(', ')})`;
	try {
		return await db.transaction(async (tx) => {
			await tx.exec('set local role service_role');
			const result = await tx.query<{ value: unknown }>(
				`select ${found.nothing ? invoke : `to_jsonb(${invoke})`} as value from json_to_record($1::json) as a(${found.args})`,
				[args]
			);
			return found.nothing ? new Response(null, { status: 204 }) : Response.json(result.rows[0]!.value);
		});
	} catch (error) {
		const { code, message } = error as { code: string; message: string };
		return Response.json({ code, message }, { status: 400 });
	}
}

before(async () => {
	db = await PGlite.create({ extensions: { pgcrypto } });
	await db.exec(SUPABASE);
	for (const name of readdirSync(MIGRATIONS).sort()) {
		if (name === OURS) libraryBefore = (await db.query(LIBRARY)).rows;
		await db.exec(migration(name));
		if (name.includes('spazio_privato')) libraryAfter = (await db.query(LIBRARY)).rows;
	}
	globalThis.fetch = async (url, init) => {
		assert.equal(new Headers(init!.headers).get('apikey'), 'sb_secret_prova');
		return postgrest(String(url).split('/').at(-1)!, String(init!.body));
	};
	call = personal({ rpc: database('https://db.example', 'sb_secret_prova'), site: SITE, origins: [APP] });
});

beforeEach(async () => {
	await db.exec('truncate personal.profiles, personal.attempts, personal.challenges cascade');
});

interface Answer {
	status: number;
	body: any;
}

async function ask(
	method: string,
	path: string,
	{ token = '', body }: { token?: string; body?: unknown } = {}
): Promise<Answer> {
	const response = await call(
		new Request(`https://x.example/personal/${path}`, {
			method,
			headers: { authorization: `Bearer ${token}`, 'x-forwarded-for': '203.0.113.7' },
			...(body === undefined ? {} : { body: JSON.stringify(body) })
		})
	);
	const text = await response.text();
	return { status: response.status, body: text ? JSON.parse(text) : null };
}

const digest = (data: string | Uint8Array) => createHash('sha256').update(data).digest();
const base64 = (data: string | Uint8Array) => Buffer.from(data).toString('base64url');

/** Una passkey come la tiene Android: una chiave P-256 e un identificativo. */
class Phone {
	readonly id = randomBytes(16);
	readonly key: KeyObject;
	readonly publicKey: Map<number, number | Uint8Array>;

	constructor() {
		const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
		const { x, y } = publicKey.export({ format: 'jwk' });
		this.key = privateKey;
		this.publicKey = new Map<number, number | Uint8Array>([
			[1, 2],
			[3, -7],
			[-1, 1],
			[-2, new Uint8Array(Buffer.from(x!, 'base64url'))],
			[-3, new Uint8Array(Buffer.from(y!, 'base64url'))]
		]);
	}

	private answer(response: object) {
		return {
			id: base64(this.id),
			rawId: base64(this.id),
			type: 'public-key',
			clientExtensionResults: {},
			response
		};
	}

	private client(type: string, challenge: string, origin: string) {
		return JSON.stringify({ type, challenge, origin, androidPackageName: 'it.biblioteca.bookshelf' });
	}

	register(challenge: string, origin = APP) {
		const length = Buffer.from([0, this.id.length]);
		const flags = Buffer.from([0x45, 0, 0, 0, 0]); // presente, verificato, con i dati della chiave
		const key = isoCBOR.encode(this.publicKey);
		const authData = new Uint8Array(
			Buffer.concat([digest(SITE), flags, Buffer.alloc(16), length, this.id, key])
		);
		const attestation = isoCBOR.encode(
			new Map<string, any>([
				['fmt', 'none'],
				['attStmt', new Map()],
				['authData', authData]
			])
		);
		return this.answer({
			clientDataJSON: base64(this.client('webauthn.create', challenge, origin)),
			attestationObject: base64(attestation)
		});
	}

	signIn(challenge: string, { origin = APP, site = SITE, flags = 0x05, key = this.key } = {}) {
		const client = this.client('webauthn.get', challenge, origin);
		const authData = Buffer.concat([digest(site), Buffer.from([flags, 0, 0, 0, 0])]);
		return this.answer({
			clientDataJSON: base64(client),
			authenticatorData: base64(authData),
			signature: base64(sign('sha256', Buffer.concat([authData, digest(client)]), key))
		});
	}
}

const challenge = async (body: object = {}) =>
	(await ask('POST', 'passkey', { body })).body.challenge as string;

async function signUp(
	username: string,
	{
		phone = new Phone(),
		discoverable = true,
		email
	}: { phone?: Phone; discoverable?: boolean; email?: string } = {}
) {
	const credential = phone.register(await challenge({ username }));
	const { status, body } = await ask('POST', 'profile', {
		body: { credential, username, discoverable, email }
	});
	assert.equal(status, 200, JSON.stringify(body));
	return body.token as string;
}

const book = (title: string, more: object = {}) => ({ title, authors: ['Italo Calvino'], ...more });
const add = async (token: string, title: string, more: object = {}) =>
	(await ask('POST', 'books', { token, body: book(title, more) })).body.bookId as number;
const space = async (token: string) => (await ask('GET', 'space', { token })).body;
const titles = async (token: string) =>
	(await space(token)).books.map((b: any) => `${b.owner ?? 'io'}: ${b.title}`);

test('la biblioteca resta identica: tabelle, permessi, regole, funzioni, tempo reale', () => {
	assert.ok(libraryBefore.length > 100);
	assert.deepEqual(libraryAfter, libraryBefore);
});

test('sito, gestionale e personale non arrivano allo spazio dei privati', async () => {
	const { rows } = await db.query<{ it: string }>(`
		select r || ' esegue ' || proname as it from pg_proc, unnest(array['anon', 'authenticated']) r
			where pronamespace = 'public'::regnamespace and starts_with(proname, 'personal_')
				and has_function_privilege(r, oid, 'execute')
		union all select r || ' legge ' || relname from pg_class, unnest(array['anon', 'authenticated']) r
			where relnamespace = 'personal'::regnamespace and relkind = 'r'
				and has_table_privilege(r, oid, 'select, insert, update, delete')
		union all select r || ' entra nello schema' from unnest(array['anon', 'authenticated']) r
			where has_schema_privilege(r, 'personal', 'usage')
		union all select 'senza RLS: ' || relname from pg_class
			where relnamespace = 'personal'::regnamespace and relkind = 'r' and not relrowsecurity`);
	assert.deepEqual(rows, []);
});

test('la versione pubblicata e quella provata qui sono la stessa', () => {
	const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
	const version = read('../../package.json').devDependencies['@simplewebauthn/server'];
	assert.equal(
		read('./deno.json').imports['@simplewebauthn/server'],
		`npm:@simplewebauthn/server@${version}`
	);
});

test('ci si iscrive, si esce e si rientra con la stessa passkey', async () => {
	const phone = new Phone();
	const token = await signUp('krishna', { phone, discoverable: false, email: 'io@esempio.it' });
	const profile = { username: 'krishna', discoverable: false, email: 'io@esempio.it' };
	assert.deepEqual(await space(token), { profile, books: [], shares: [] });
	const stored = (await db.query<{ token_hash: string }>('select token_hash from personal.sessions')).rows;
	assert.notEqual(stored[0]!.token_hash, token);

	assert.equal((await ask('DELETE', 'session', { token })).status, 204);
	assert.equal((await ask('GET', 'space', { token })).status, 401);

	const again = await ask('POST', 'session', { body: { credential: phone.signIn(await challenge()) } });
	assert.deepEqual((await space(again.body.token)).profile, profile);
});

test('una passkey che non torna non entra', async () => {
	const phone = new Phone();
	await signUp('krishna', { phone });
	const enter = async (credential: object) => {
		const { status, body } = await ask('POST', 'session', { body: { credential } });
		return `${status} ${body.error}`;
	};
	const refused = '403 bad_passkey';
	assert.equal(
		await enter(phone.signIn(await challenge(), { origin: 'android:apk-key-hash:altra' })),
		refused
	);
	assert.equal(await enter(phone.signIn(await challenge(), { site: 'altro.example' })), refused);
	assert.equal(await enter(phone.signIn(await challenge(), { key: new Phone().key })), refused);
	assert.equal(
		await enter(phone.signIn(await challenge(), { flags: 0x01 })),
		refused,
		'senza impronta o PIN'
	);
	assert.equal(
		await enter(phone.signIn(await challenge({ username: 'altro' }))),
		refused,
		'numero di un’iscrizione'
	);
	assert.equal(await enter(new Phone().signIn(await challenge())), '404 no_profile');
	assert.equal(await enter(phone.signIn(base64('mai dato'))), '403 passkey_expired');
	assert.equal(await enter({}), '400 bad_passkey');

	const used = phone.signIn(await challenge());
	assert.equal((await ask('POST', 'session', { body: { credential: used } })).status, 200);
	assert.equal(await enter(used), '403 passkey_expired', 'la stessa firma vale una volta sola');

	const late = phone.signIn(await challenge());
	await db.exec(`update personal.challenges set expires_at = now() - interval '1 second'`);
	assert.equal(await enter(late), '403 passkey_expired');
});

test('un’iscrizione firmata da un’altra app, o con il numero di un rientro, non crea nulla', async () => {
	const username = 'krishna';
	for (const credential of [
		new Phone().register(await challenge({ username }), 'https://altro.example'),
		new Phone().register(await challenge())
	]) {
		assert.equal((await ask('POST', 'profile', { body: { credential, username } })).status, 403);
	}
	assert.deepEqual((await ask('GET', 'username/krishna')).body, { free: true });
});

test('un nome è di una persona sola', async () => {
	const credential = new Phone().register(await challenge({ username: 'marta' }));
	const token = await signUp('marta');
	assert.deepEqual((await ask('GET', 'username/marta')).body, { free: false });
	assert.deepEqual((await ask('GET', 'username/Ma')).body, { free: false });
	assert.equal((await ask('POST', 'passkey', { body: { username: 'marta' } })).status, 409);
	const late = await ask('POST', 'profile', { body: { credential, username: 'marta' } });
	assert.deepEqual(late, { status: 409, body: { error: 'taken' } }, 'preso mentre si creava la passkey');

	const other = await signUp('luca');
	assert.equal((await ask('PUT', 'username', { token: other, body: { username: 'marta' } })).status, 409);
	assert.equal((await ask('PUT', 'username', { token: other, body: { username: 'No!' } })).status, 400);
	for (const username of ['marta99', 'marta.l', 'Marta', 'ma rta', 'ma', 'm'.repeat(21)])
		assert.equal((await ask('PUT', 'username', { token: other, body: { username } })).status, 400, username);
	for (const email of ['Io@esempio.it', 'io@esempio', 'i o@esempio.it', 'io@@esempio.it'])
		assert.equal(
			(await ask('PUT', 'profile', { token, body: { discoverable: true, email } })).status,
			400,
			email
		);
	assert.equal((await ask('PUT', 'username', { token, body: { username: 'martalegge' } })).status, 204);
	assert.equal((await ask('PUT', 'username', { token: other, body: { username: 'marta' } })).status, 204);
	assert.equal((await space(token)).profile.username, 'martalegge');
});

test('i libri: solo i propri, una copia in più per lo stesso ISBN, mai nel catalogo della biblioteca', async () => {
	const token = await signUp('marta');
	const other = await signUp('luca');
	const isbn = '9788804668299';
	const first = await ask('POST', 'books', { token, body: book('Il barone rampante', { isbn, year: 1957 }) });
	const second = await ask('POST', 'books', { token, body: book('Il barone rampante', { isbn }) });
	const id = first.body.bookId;
	assert.deepEqual([first.body.addedCopy, second.body], [false, { bookId: id, addedCopy: true }]);
	assert.equal(
		(await ask('POST', 'books', { token: other, body: book('Suo', { isbn }) })).body.addedCopy,
		false
	);

	const copies = async () => (await space(token)).books.map((b: any) => b.copies);
	assert.equal((await ask('POST', 'undo', { token, body: { bookId: id, addedCopy: true } })).status, 204);
	assert.deepEqual(await copies(), [1]);
	assert.equal((await ask('POST', 'undo', { token, body: { bookId: id } })).status, 404);
	assert.deepEqual(await copies(), [1], 'senza dire che cosa annullare il libro resta');

	assert.equal((await ask('DELETE', `books/${id}`, { token: other })).status, 404);
	assert.equal(
		(await ask('POST', 'undo', { token: other, body: { bookId: id, addedCopy: false } })).status,
		404
	);
	assert.deepEqual(await copies(), [1]);
	for (const bad of [
		{ title: '' },
		book('x', { year: 12 }),
		book('x', { year: 'mai' }),
		book('x', { isbn: '1' }),
		{ title: 'x', authors: 'y' },
		book('a\u0007b'),
		[]
	]) {
		assert.equal((await ask('POST', 'books', { token, body: bad })).status, 400, JSON.stringify(bad));
	}
	assert.equal((await ask('DELETE', 'books/abc', { token })).status, 400);
	assert.equal((await ask('DELETE', `books/${id}`, { token })).status, 204);
	assert.deepEqual(await titles(token), []);
	assert.equal((await db.query<{ n: number }>('select count(*)::int as n from public.books')).rows[0]!.n, 0);
});

test('un libro si corregge: solo il proprio, chi lo vede lo vede corretto, e non ne diventa due uguali', async () => {
	const marta = await signUp('marta');
	const luca = await signUp('luca');
	const isbn = '9788804668299';
	const id = await add(marta, 'Il barone ranpante', { isbn, publisher: 'Einaudi', genre: 'Narrativa' });
	const other = await add(marta, 'Altro');
	await ask('PUT', 'shares', { token: marta, body: { person: 'luca', books: [id] } });
	const put = async (token: string, which: number, body: object) => {
		const answer = await ask('PUT', `books/${which}`, { token, body });
		return answer.body?.error ?? answer.status;
	};

	assert.equal(await put(marta, id, book('Il barone rampante', { isbn, year: 1957 })), 204);
	const [seen] = (await space(luca)).books;
	assert.deepEqual(
		[seen.title, seen.year, seen.publisher, seen.genre, seen.copies],
		['Il barone rampante', 1957, null, 'Narrativa', 1]
	);

	const corrected = { isbn, year: 1957 };
	for (const genre of ['Classici', null]) {
		assert.equal(await put(marta, id, book('Il barone rampante', { ...corrected, genre })), 204);
		assert.equal((await space(luca)).books[0].genre, genre);
	}

	assert.equal(await put(luca, id, book('Mio')), 'not_found', 'chi lo vede condiviso non lo tocca');
	assert.equal(await put(marta, other, book('Altro', { isbn })), 'same_isbn');
	assert.equal(await put(marta, id, { authors: [] }), 'bad_request');
	assert.equal(await put(marta, id, book('x', { year: 12 })), 'bad_request');
	assert.deepEqual(await titles(marta), ['io: Il barone rampante', 'io: Altro']);
});

test('un catalogo si apre tutto o in parte, si guarda soltanto, e si richiude', async () => {
	const marta = await signUp('marta');
	const luca = await signUp('luca');
	const giulia = await signUp('giulia');
	const one = await add(marta, 'Uno');
	await add(marta, 'Due');
	const his = await add(luca, 'Di Luca');
	const share = (token: string, person: string, books?: unknown) =>
		ask('PUT', 'shares', { token, body: { person, books } }).then((answer) => answer.status);

	assert.equal(await share(marta, 'luca', [one, his]), 204);
	assert.deepEqual(await titles(luca), ['marta: Uno', 'io: Di Luca']);
	assert.deepEqual((await space(marta)).shares[0].books, [one], 'non si aprono libri di altri');
	assert.deepEqual(await titles(marta), ['io: Uno', 'io: Due'], 'non è reciproco');
	assert.deepEqual(await titles(giulia), []);
	assert.equal((await ask('DELETE', `books/${one}`, { token: luca })).status, 404);

	assert.equal(await share(marta, 'luca'), 400, 'tutto il catalogo si apre solo chiedendolo');
	assert.equal(await share(marta, 'luca', null), 204);
	await add(marta, 'Tre');
	assert.deepEqual(await titles(luca), ['marta: Uno', 'marta: Due', 'io: Di Luca', 'marta: Tre']);
	const [received] = (await space(luca)).shares;
	assert.deepEqual(received, { id: received.id, person: 'marta', given: false, books: null });
	assert.equal('email' in received, false);

	assert.equal(await share(marta, 'luca', []), 204);
	assert.deepEqual(await titles(luca), ['io: Di Luca'], 'zero libri non vuol dire tutti');

	assert.equal((await ask('DELETE', `shares/${received.id}`, { token: giulia })).status, 404);
	assert.equal((await ask('DELETE', `shares/${received.id}`, { token: luca })).status, 204);
	assert.deepEqual((await space(marta)).shares, []);
});

test('si trova solo chi lo vuole; chi si conosce già resta raggiungibile', async () => {
	const marta = await signUp('marta');
	const paolo = await signUp('paolo', { discoverable: false });
	const people = async (starts: string) =>
		(await ask('GET', `people/${starts}`, { token: marta })).body.people;
	const share = (token: string, person: string) =>
		ask('PUT', 'shares', { token, body: { person, books: null } }).then((a) => a.status);
	assert.deepEqual([await people('pao'), await people('mar'), await people('')], [[], [], []]);
	assert.equal(await share(marta, 'paolo'), 404);
	assert.equal(await share(marta, 'marta'), 404);
	assert.equal(await share(marta, 'nessuno'), 404);

	const visible = (discoverable: boolean) =>
		ask('PUT', 'profile', { token: paolo, body: { discoverable } });
	await visible(true);
	assert.deepEqual([await people('pao'), await people('%25'), await people('_')], [['paolo'], [], []]);
	assert.equal(await share(marta, 'paolo'), 204);
	await visible(false);
	assert.equal(await share(marta, 'paolo'), 204);
	assert.equal(await share(paolo, 'marta'), 204);
	assert.equal((await ask('PUT', 'profile', { token: paolo, body: {} })).status, 400);
});

test('chi cancella il profilo non lascia nulla, e il nome torna libero', async () => {
	const marta = await signUp('marta');
	const luca = await signUp('luca');
	await ask('PUT', 'shares', { token: marta, body: { person: 'luca', books: [await add(marta, 'Uno')] } });
	assert.equal((await ask('DELETE', 'profile', { token: marta })).status, 204);
	assert.equal((await ask('GET', 'space', { token: marta })).status, 401);
	assert.deepEqual((await space(luca)).shares, []);
	const { rows } = await db.query(`select (select count(*) from personal.books)::int as books,
		(select count(*) from personal.share_books)::int as share_books, (select count(*) from personal.passkeys)::int as passkeys`);
	assert.deepEqual(rows, [{ books: 0, share_books: 0, passkeys: 1 }]);
	assert.deepEqual((await ask('GET', 'username/marta')).body, { free: true });
});

test('troppe richieste, troppi iscritti o troppi libri si fermano', async () => {
	const token = await signUp('marta');
	await db.exec(
		`insert into personal.books (owner, title, authors) select id, 'x', '{}' from personal.profiles, generate_series(1, 5000)`
	);
	assert.deepEqual(await ask('POST', 'books', { token, body: book('Uno di troppo') }), {
		status: 409,
		body: { error: 'too_many' }
	});

	await db.exec(
		`insert into personal.profiles (id, username) select gen_random_uuid(), 'p' || translate(n::text, '0123456789', 'abcdefghij') from generate_series(100, 298) n`
	);
	const credential = new Phone().register(await challenge({ username: 'tardi' }));
	assert.equal(
		(await ask('POST', 'profile', { body: { credential, username: 'tardi' } })).body.error,
		'too_many'
	);

	let last = 200;
	for (let i = 0; i < 61 && last === 200; i++) last = (await ask('GET', 'username/qualcuno')).status;
	assert.equal(last, 429);
	assert.equal((await ask('GET', 'space', { token })).status, 200, 'chi è già entrato non ne risente');
});

test('le richieste senza senso hanno una risposta, non un guasto', async () => {
	const token = await signUp('marta');
	assert.equal((await ask('GET', 'space', { token: 'x' })).status, 401);
	assert.equal((await ask('GET', 'boh', { token })).status, 404);
	assert.equal((await ask('GET', 'people/%E0%A4%A', { token })).status, 400);
	assert.equal((await ask('POST', 'books', { token, body: 'solo testo' })).status, 400);
	assert.equal((await ask('POST', 'books', { token, body: { title: 'x'.repeat(70_000) } })).status, 413);
});

test('la durata di un prestito la decide il banco, e i rinnovi non finiscono', async () => {
	const { rows } = await db.query<{ id: string }>(`
		with book as (insert into public.books (isbn, title, authors, copies, status) values ('9788800000001', 'Prova', '{Autore}', 2, 'ready') returning id)
		select id::text from book`);
	const book = rows[0]!.id;
	const due = async () =>
		(
			await db.query<{ days: number }>(
				`select due_on - public.library_today() as days from public.loans where book_id = $1 order by id`,
				[book]
			)
		).rows.map((row) => row.days);
	await db.query(`select public.lend_book($1, 'Maria Rossi', '3331234567', 12)`, [book]);
	// Il gestionale già online non manda i giorni.
	await db.query(`select public.lend_book($1, 'Luca Neri', '3331234568')`, [book]);
	assert.deepEqual(await due(), [12, 30]);
	const loan = await db.query<{ id: string }>(`select id::text from public.loans where book_id = $1 order by id`, [book]);
	for (let time = 0; time < 7; time++) await db.query('select public.renew_loan($1, 3)', [loan.rows[0]!.id]);
	assert.deepEqual(await due(), [33, 30]);
	await assert.rejects(db.query('select public.renew_loan(999999, 3)'), /no_loan/);
});

// Il tetto del proxy Go: sta qui perché questo Postgres ha già tutte le migrazioni della biblioteca.
test('il proxy si ferma al tetto della settimana e del mese', async () => {
	const phone = 'ab'.repeat(32);
	const use = async (hash = phone) =>
		(await db.query<{ id: number; allowed: boolean }>('select * from public.proxy_device($1)', [hash])).rows[0];
	const already = (days: number, requests: number) =>
		db.exec(`truncate public.proxy_usage; insert into public.proxy_usage
			values ((now() at time zone 'utc')::date - ${days}, ${requests})`);
	await db.query("insert into public.devices (name, token_hash) values ('Banco', $1)", [phone]);

	assert.equal(await use('cd'.repeat(32)), undefined, 'un telefono sconosciuto non passa');
	assert.equal((await db.query('select 1 from public.proxy_usage')).rows.length, 0, 'e non consuma il tetto');
	assert.equal((await use())!.allowed, true);

	for (const [days, requests, allowed] of [
		[0, 4_999, true],
		[6, 5_000, false],
		[7, 5_000, true],
		[29, 15_000, false],
		[30, 15_000, true]
	] as const) {
		await already(days, requests);
		assert.equal((await use())!.allowed, allowed, `${requests} richieste ${days} giorni fa`);
	}
	await already(0, 4_999);
	assert.deepEqual([(await use())!.allowed, (await use())!.allowed], [true, false], 'l’ultima passa, la successiva no');

	for (const role of ['anon', 'authenticated'])
		await assert.rejects(
			db.transaction(async (tx) => {
				await tx.exec(`set local role ${role}`);
				await tx.query('select public.proxy_allow()');
			}),
			/permission denied/
		);
	await db.transaction(async (tx) => {
		await tx.exec('set local role service_role');
		await tx.query('select * from public.proxy_device($1)', [phone]);
	});
});
