import { describe, expect, it } from 'vitest';
import { isCancelled, passkeyMessage } from './passkey.ts';

describe('passkeyMessage', () => {
	it('says a closed window is not a failure', () => {
		const closed = { name: 'NotAllowedError', message: 'The operation either timed out or was not allowed.' };
		expect(isCancelled(closed)).toBe(true);
		expect(passkeyMessage(closed, 'it')).not.toContain('Codice');
	});

	it('explains what it knows', () => {
		expect(passkeyMessage({ code: 'ERROR_INVALID_RP_ID', message: 'x' }, 'it')).toContain('altro indirizzo');
		expect(passkeyMessage({ message: 'Browser does not support WebAuthn' }, 'it')).toContain('browser');
	});

	it('keeps the code of anything else', () => {
		expect(
			passkeyMessage({ code: 'webauthn_verification_failed', status: 400, message: 'x' }, 'it')
		).toContain('webauthn_verification_failed');
		expect(passkeyMessage({ status: 500, message: 'x' }, 'it')).toContain('500');
	});
});
