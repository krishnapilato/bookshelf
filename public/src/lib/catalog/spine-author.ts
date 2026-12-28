/**
 * The author's name on the book spine, always whole: first it tightens a little, then it goes on two lines, then
 * it abbreviates as the typographers do (the other authors, the initials of the names). Never with the dots: a
 * cut name is not recognized.
 */
import { readText } from '#lib/text.ts';

export interface SpineAuthor {
	lines: string[];
	/** In em of the shelf. */
	size: number;
}

/** The space reserved to the author along the book spine, in em. */
export const AUTHOR_SPACE = 12;
const MAX_SIZE = 0.9;
/** Under this magnitude you prefer to shorten. */
const MIN_SIZE = 0.64;
/** A capital with its spacing, in em of character: wide, so it never fades. */
const CAPITAL_WIDTH = 0.72;
const LINE_HEIGHT = 1.12;

const round2 = (n: number) => Math.floor(n * 100) / 100;

/** In two lines, at the point between the words that makes them more similar. */
function balanced(text: string): string[] {
	const words = text.split(' ');
	if (words.length < 2) return [text];
	const splits = words
		.slice(1)
		.map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]);
	const longest = (lines: string[]) => Math.max(...lines.map((line) => line.length));
	return splits.reduce((best, next) => (longest(next) < longest(best) ? next : best));
}

function sizeFor(lines: string[], width: number): number {
	const longest = Math.max(1, ...lines.map((line) => line.length));
	const byLength = AUTHOR_SPACE / (longest * CAPITAL_WIDTH);
	const byWidth = (width - 0.8) / (lines.length * LINE_HEIGHT);
	return round2(Math.min(MAX_SIZE, byLength, byWidth));
}

/** «Italo Calvino» → «I. Calvino». The particles (de, van, di...) remain with the surname. */
function initials(name: string): string {
	const words = name.split(' ');
	const surname = words.findIndex((word, i) => i > 0 && (i === words.length - 1 || /^\p{Ll}/u.test(word)));
	if (surname < 1) return name;
	return [...words.slice(0, surname).map((word) => `${word.charAt(0)}.`), ...words.slice(surname)].join(' ');
}

export function spineAuthor(author: string, width: number): SpineAuthor {
	const full = author.trim().replace(/\s+/g, ' ');
	const people = full.split(', ');
	const first = people[0] ?? full;
	const others = people.length > 1 ? readText().book.others : '';
	const candidates = [full, first + others, initials(first) + others].map((text) => text.toUpperCase());
	let best: SpineAuthor = { lines: [], size: 0 };
	for (const text of candidates) {
		for (const lines of [[text], balanced(text)]) {
			const size = sizeFor(lines, width);
			if (size >= MIN_SIZE) return { lines, size };
			if (size > best.size) best = { lines, size };
		}
	}
	return best;
}
