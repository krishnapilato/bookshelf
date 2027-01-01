import { seeded } from './seeded.ts';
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

// Original pigments, grouped by the ink they can carry. Mixing within a group
// preserves legibility even at the lightest and darkest ends of the range.
const DARK = [0x164b79, 0x14604f, 0x8e2643, 0xac4426, 0x435985, 0x352e40];
const LIGHT = [0xe1a63e, 0xacbf8e, 0x9dced2, 0xefe1be];
export const FOIL = '#deb469';

function dye(index: number, random: () => number) {
	const dark = index < DARK.length;
	const pigments = dark ? DARK : LIGHT;
	const base = dark ? index : index - DARK.length;
	const second = (base + 1 + Math.floor(random() * (pigments.length - 1))) % pigments.length;
	const weight = random() * 0.45;
	const depth = dark ? 1 - random() * 0.13 : 1 + random() * 0.06;
	const channel = (shift: number) => {
		const a = ((pigments[base] ?? 0) >> shift) & 255;
		const b = ((pigments[second] ?? 0) >> shift) & 255;
		return Math.min(255, Math.round((a + (b - a) * weight) * depth))
			.toString(16)
			.padStart(2, '0');
	};
	return {
		background: '#' + channel(16) + channel(8) + channel(0),
		foreground: dark ? '#f3eee2' : '#1f1f1f',
		accent: dark ? (random() < 0.62 ? FOIL : '#efe1be') : random() < 0.5 ? '#164b79' : '#352e40',
		ribbon: index === 2 || index === 3 ? FOIL : '#ac4426'
	};
}

/** Height of each back, em: the size of the shelf. */
export const SPINE_HEIGHT = 30;
const MIN_TITLE_SIZE = 0.9;
const MAX_TITLE_SIZE = 1.55;
const TITLE_CHAR_WIDTH = 0.644;

const round2 = (n: number) => Math.round(n * 100) / 100;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** The appearance depends only on the book: add or remove other books does not change it. */
export function spineFor({ id, title, author }: Pick<Book, 'id' | 'title' | 'author'>): Spine {
	const random = seeded(id);
	const pigment = Math.floor(random() * (DARK.length + LIGHT.length));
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
		...dye(pigment, random),
		bandWidth: hasBand ? round2(0.55 + random() * 2.05) : 0,
		showRule: variant === 2,
		author: printed
	};
}
