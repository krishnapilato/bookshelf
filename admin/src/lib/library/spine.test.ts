import { describe, expect, it } from 'vitest';
import { spineFor } from './spine.ts';

describe('spineFor', () => {
	// Calcolati con `spineFor` del sito: se uno dei due cambia, questo test se ne accorge.
	it('matches the readers’ site', () => {
		const expected = [
			['1', '#cfdde8', 3.3, false, true],
			['2', '#c79a2e', 3.85, false, false],
			['7', '#2a2a2a', 4.12, true, false],
			['42', '#9a3b26', 3.64, false, false],
			['999', '#a8bca1', 4.44, true, false],
			['10000', '#efe8d8', 3.16, false, true]
		] as const;
		for (const [id, cloth, width, band, rule] of expected) {
			expect(spineFor({ id, title: 'Titolo' }), id).toMatchObject({ cloth, width, band, rule });
		}
	});
});
