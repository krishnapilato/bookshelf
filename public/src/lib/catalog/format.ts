import type { Book } from './types.ts';

/** Minuscolo and without accents, to compare the texts in the search. */
export function normalize(text: string): string {
	return text
		.toLowerCase()
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '');
}

/** As on the real shelves: the initial of the surname, that is the last word of the author. */
export function authorLetter(book: Book): string {
	const surname = book.author.trim().split(/\s+/).at(-1) ?? '';
	return normalize(surname).charAt(0).toUpperCase();
}
