import { describe, expect, it } from 'vitest';
import { chooseLang, readTheme } from './preferences.ts';

describe('preferences', () => {
	it('follows the computer until someone chooses, and ignores cookies it never wrote', () => {
		expect(readTheme(undefined)).toBe('system');
		expect(readTheme('"><script>')).toBe('system');
		expect(readTheme('dark')).toBe('dark');
		expect(chooseLang('fr', null)).toBe('it');
	});

	it('takes the first browser language it knows, Italian when it knows none', () => {
		expect(chooseLang(undefined, 'it-IT,it;q=0.9,en;q=0.8')).toBe('it');
		expect(chooseLang(undefined, 'fr-FR, en-US;q=0.8, it;q=0.5')).toBe('en');
		expect(chooseLang(undefined, 'de-DE')).toBe('it');
		expect(chooseLang(undefined, null)).toBe('it');
		expect(chooseLang('it', 'en-US')).toBe('it');
	});
});
