import type { RequestEvent } from '@sveltejs/kit';
import { describe, expect, it, vi } from 'vitest';
import { createHandle } from './security.ts';

function call(locked: boolean, method: string, path: string, headers: Record<string, string> = {}) {
	const url = new URL(path, 'https://gestionale.example');
	const event = { request: new Request(url, { method, headers }), url } as RequestEvent;
	const resolve = vi.fn(() => Promise.resolve(new Response('ok')));
	return { response: createHandle({ locked })({ event, resolve }), resolve };
}

describe('createHandle', () => {
	it('refuses every request while the login is not in place, without running the app', async () => {
		for (const method of ['GET', 'POST']) {
			const { response, resolve } = call(true, method, '/');
			const answer = await response;
			expect(answer.status, method).toBe(503);
			expect(answer.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
			expect(resolve).not.toHaveBeenCalled();
		}
	});

	it('keeps the admin out of search engines and shared caches', async () => {
		const response = await call(false, 'GET', '/').response;
		expect(response.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
		expect(response.headers.get('Cache-Control')).toBe('no-store');
		expect(response.headers.get('Referrer-Policy')).toBe('no-referrer');
		expect(response.headers.get('X-Frame-Options')).toBe('DENY');
	});

	it('refuses methods the admin never uses, oversized URLs and bodies', async () => {
		for (const method of ['PUT', 'DELETE', 'PATCH']) {
			const { response, resolve } = call(false, method, '/');
			expect((await response).status, method).toBe(405);
			expect(resolve).not.toHaveBeenCalled();
		}
		expect((await call(false, 'GET', `/?q=${'a'.repeat(2100)}`).response).status).toBe(414);
		expect((await call(false, 'POST', '/', { 'content-length': String(64 * 1024) }).response).status).toBe(
			413
		);
	});
});
