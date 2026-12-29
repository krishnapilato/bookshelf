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

/** A stretch of the list under the same letter. */
export interface Section<T> {
	letter: string;
	/** Place of its first book in the whole list. */
	start: number;
	items: T[];
}

/** Consecutive books by letter of the author: the list is already in that order, and here it is only divided. */
export function sectionsOf<T extends { book: Book }>(items: readonly T[]): Section<T>[] {
	const sections: Section<T>[] = [];
	for (const [start, item] of items.entries()) {
		const letter = authorLetter(item.book);
		const last = sections.at(-1);
		if (last?.letter === letter) last.items.push(item);
		else sections.push({ letter, start, items: [item] });
	}
	return sections;
}
