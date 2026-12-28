import { spineAuthor, type SpineAuthor } from './spine-author.ts';
import type { Book } from './types.ts';

/** Appearance of a back. The measurements are in `em` of the font-size of the shelf. */
export interface Spine {
	width: number;
	height: number;
	/** Waste of the book spine on the shelf, in height fractions. Positive to those who look. */
	shelfOffset: number;
	titleLines: 1 | 2;
	titleSize: number;
	titleIndent: number;
	background: string;
	foreground: string;
	accent: string;
	ribbon: string;
	bandWidth: number;
	showRule: boolean;
	author: SpineAuthor;
}

/**
 * Ten canvases, like on the real shelves: [label, title, filet, bookmark]. Ivory titles on the dark canvases and
 * ink on the clear ones; gold threads, or blue night and brick on the light canvases.
 */
const PALETTES = [
	['--spine-navy', '--spine-light-ink', '--spine-gold', '--spine-brick'],
	['--spine-bottle', '--spine-light-ink', '--spine-gold', '--spine-gold'],
	['--spine-burgundy', '--spine-light-ink', '--spine-gold', '--spine-gold'],
	['--spine-brick', '--spine-light-ink', '--spine-ivory', '--spine-navy'],
	['--spine-slate', '--spine-light-ink', '--spine-ivory', '--spine-brick'],
	['--spine-charcoal', '--spine-light-ink', '--spine-gold', '--spine-brick'],
	['--spine-mustard', '--spine-ink', '--spine-navy', '--spine-navy'],
	['--spine-sage', '--spine-ink', '--spine-bottle', '--spine-brick'],
	['--spine-paper', '--spine-ink', '--spine-navy', '--spine-brick'],
	['--spine-ivory', '--spine-ink', '--spine-brick', '--spine-navy']
] as const;

/** Height of each back, em: the size of the shelf. */
export const SPINE_HEIGHT = 30;
const MIN_TITLE_SIZE = 0.9;
const MAX_TITLE_SIZE = 1.55;
const TITLE_CHAR_WIDTH = 0.644;

const round2 = (n: number) => Math.round(n * 100) / 100;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const cssVar = (name: string) => `var(${name})`;

/** FNV-1a: transforms the book id into a stable seed. */
function hash(text: string): number {
	let h = 0x811c9dc5;
	for (const char of text) {
		h = Math.imul(h ^ char.charCodeAt(0), 0x01000193);
	}
	return h >>> 0;
}

/** mulberry32: generatore pseudo-casuale piccolo e deterministico. */
function seededRandom(seed: number): () => number {
	let state = seed;
	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let t = Math.imul(state ^ (state >>> 15), 1 | state);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** The appearance depends only on the book: add or remove other books does not change it. */
export function spineFor({ id, title, author }: Pick<Book, 'id' | 'title' | 'author'>): Spine {
	const random = seededRandom(hash(id));
	const [background, foreground, accent, ribbon] =
		PALETTES[Math.floor(random() * PALETTES.length)] ?? PALETTES[0];
	const width = round2(2.9 + random() * 1.4 + (Math.min(title.length, 34) / 34) * 1.3);
	const variant = Math.floor(random() * 3);
	const hasBand = variant === 1;
	const titleLines = width >= 3.2 && title.length > 12 ? 2 : 1;

	const height = round2(SPINE_HEIGHT * (1 - 0.09 * random() ** 1.6));
	const printed = spineAuthor(author, width);
	const authorSpace = Math.max(0, ...printed.lines.map((line) => line.length)) * printed.size * 0.66;
	const spaceForTitle = height - 3.6 - (hasBand ? 3.5 : 1.3) - authorSpace;
	const sizeByWidth = titleLines === 2 ? (width - 0.8) / 2.2 : width * 0.31;
	const sizeByLength = (spaceForTitle * titleLines) / (title.length * TITLE_CHAR_WIDTH * 1.25);
	const titleSize = round2(clamp(Math.min(sizeByWidth, sizeByLength), MIN_TITLE_SIZE, MAX_TITLE_SIZE));

	return {
		width,
		height,
		shelfOffset: (random() - 0.5) * 0.064,
		titleLines,
		titleSize,
		titleIndent: hasBand ? 0 : 1.3,
		background: cssVar(background),
		foreground: cssVar(foreground),
		accent: cssVar(accent),
		ribbon: cssVar(ribbon),
		bandWidth: hasBand ? 2.6 : 0,
		showRule: variant === 2,
		author: printed
	};
}
