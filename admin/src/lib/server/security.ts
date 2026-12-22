import type { Handle } from '@sveltejs/kit/hooks';

const MAX_URL_LENGTH = 2048;
const MAX_BODY_BYTES = 16 * 1024;
const ALLOWED_METHODS = new Set(['GET', 'HEAD', 'POST']);

const SECURITY_HEADERS = {
	'X-Content-Type-Options': 'nosniff',
	'X-Frame-Options': 'DENY',
	/* Non `no-referrer`: un modulo inviato prima che la pagina sia pronta avrebbe Origin nullo e verrebbe rifiutato. */
	'Referrer-Policy': 'same-origin',
	'Permissions-Policy':
		'camera=(), microphone=(), geolocation=(), payment=(), usb=(), publickey-credentials-create=(self), publickey-credentials-get=(self)',
	'Cross-Origin-Opener-Policy': 'same-origin',
	'Cross-Origin-Resource-Policy': 'same-origin',
	'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
	/* Un gestionale non deve finire nei motori di ricerca né nelle cache condivise. */
	'X-Robots-Tag': 'noindex, nofollow',
	'Cache-Control': 'no-store'
};

const LOCKED_MESSAGE = 'Gestionale non disponibile: l’accesso protetto non è ancora attivo.';

/**
 * `locked`: finché non c'è il login con passkey il gestionale risponde solo in sviluppo
 * (o nei test, con una variabile esplicita), così non può finire online senza protezione.
 */
export function createHandle({ locked }: { locked: boolean }): Handle {
	return async ({ event, resolve }) => {
		const { request, url } = event;

		if (locked) return new Response(LOCKED_MESSAGE, { status: 503, headers: SECURITY_HEADERS });
		if (!ALLOWED_METHODS.has(request.method)) {
			return new Response(null, { status: 405, headers: { Allow: [...ALLOWED_METHODS].join(', ') } });
		}
		if (url.href.length > MAX_URL_LENGTH) return new Response(null, { status: 414 });
		if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) {
			return new Response(null, { status: 413 });
		}

		const response = await resolve(event);
		for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.headers.set(name, value);
		return response;
	};
}
