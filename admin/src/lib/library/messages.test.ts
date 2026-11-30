import { describe, expect, it } from 'vitest';
import { internationalNumber, reminderMessage } from './messages.ts';

describe('messages to readers', () => {
	it('turns any way of writing a number into an international one', () => {
		expect(internationalNumber('333 123 4567')).toBe('+393331234567');
		expect(internationalNumber('+39 333-123-4567')).toBe('+393331234567');
		expect(internationalNumber('0041 79 123 45 67')).toBe('+41791234567');
	});

	it('reminds a late reader of the due date', () => {
		expect(reminderMessage('Luca Neri', 'Dune', '2026-11-05')).toContain('doveva tornare il 5 novembre');
	});
});
