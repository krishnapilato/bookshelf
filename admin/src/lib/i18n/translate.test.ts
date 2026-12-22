import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EN } from './en.ts';
import { formatNumber, translate, translateAny } from './translate.ts';

/** Dove stanno i messaggi che il compilatore non controlla, perché arrivano come testo qualsiasi. */
const SERVER_FILES = [
	'../library/forms.ts',
	'../library/genre-requests.ts',
	'../server/loan-actions.ts',
	'../server/genre-actions.ts',
	'../server/device-actions.ts',
	'../../routes/+page.server.ts',
	'../../routes/accesso/+page.server.ts'
];

describe('translate', () => {
	it('fills the holes in both languages', () => {
		expect(translate('it', 'torna il {day}', { day: '3 maggio' })).toBe('torna il 3 maggio');
		expect(translate('en', 'torna il {day}', { day: '3 May' })).toBe('due back on 3 May');
		expect(formatNumber('it', 10_000)).toBe('10.000');
		expect(formatNumber('en', 10_000)).toBe('10,000');
	});

	it('leaves alone what is not in the list, like the name of a genre', () => {
		expect(translateAny('en', 'Narrativa')).toBe('Narrativa');
	});

	it('keeps the same holes in the English text', () => {
		const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).toSorted();
		for (const [italian, english] of Object.entries(EN))
			expect(holes(english), italian).toEqual(holes(italian));
	});

	it('knows every message the server can answer with', () => {
		for (const file of SERVER_FILES) {
			const source = readFileSync(new URL(file, import.meta.url), 'utf8').replace(
				/\/\*[\s\S]*?\*\/|\/\/.*/g,
				''
			);
			// Una frase: maiuscola all'inizio, punto alla fine.
			for (const [, message] of source.matchAll(/'(\p{Lu}[^'\n]*\.)'/gu))
				expect(Object.keys(EN)).toContain(message);
		}
	});
});
