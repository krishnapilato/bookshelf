import { seeded } from '#lib/catalog/seeded.ts';
import { AUTHOR_SPACE } from '#lib/catalog/spine-author.ts';
import { FOIL, type Spine } from '#lib/catalog/spine.ts';
import type { Book } from '#lib/catalog/types.ts';
import { LIBRARY } from '#lib/text.ts';
import { age } from './wear.ts';
import atlasUrl from './binding.webp';

/** Texture resolution: pixels per em of design (a back is 30em high). */
const PX_PER_EM = 36;
export const SHELF_PX_PER_EM = 30;
const FONT = '"Roboto Flex Variable", system-ui, sans-serif';

type Measure = (text: string) => number;

/**
 * The print you see, or its relief: in the red how high the surface is, in the green as it is opaque, in the
 * blue as it is metal.
 */
export type Look = 'print' | 'relief';

interface Inks {
	ink: string;
	accent: string | CanvasGradient;
}

/** The plasticized paper is just irregular; the ink sinks us with a breath, the foil more, and shines. */
const PRESSED = 'rgb(100 142 0)';
const PRESSED_FOIL = 'rgb(84 82 150)';
const isGold = (accent: string): boolean => accent === FOIL;

let atlas: HTMLImageElement | undefined;

/** A failed texture download should never prevent reading a book. */
export async function loadBinding(): Promise<void> {
	if (atlas) return;
	const image = new Image();
	image.src = atlasUrl;
	try {
		await image.decode();
		atlas = image;
	} catch {
		// The ink and base stock can still be drawn without surface wear.
	}
}

/** See blender/binding.py for the matched print and relief samples. */
function binding(ctx: CanvasRenderingContext2D, book: Book, look: Look, boards = false): void {
	const { width, height } = ctx.canvas;
	if (look === 'relief') {
		ctx.fillStyle = 'rgb(128 174 0)';
		ctx.fillRect(0, 0, width, height);
	}
	if (!atlas) return;
	const random = seeded(book.id + '-binding');
	const wear = 0.34 + 0.38 * random() + 0.28 * age(book.year);
	ctx.save();
	ctx.globalAlpha = look === 'print' ? wear * 0.72 : wear;
	if (look === 'print') ctx.globalCompositeOperation = 'hard-light';
	const sample = boards ? 832 : 96;
	const left = boards ? 768 : 0;
	// Blend two independently oriented samples. Keep their edges aligned with
	// the binding and vary the grain scale along the spine without stretching the ends.
	const strength = ctx.globalAlpha;
	const mix = 0.18 + 0.32 * random();
	const row = look === 'print' ? 0 : 640;
	for (const weight of [1 - mix, mix]) {
		ctx.globalAlpha = strength * weight;
		const index = Math.floor(random() * (boards ? 2 : 8));
		ctx.save();
		if (random() < 0.5) {
			ctx.translate(width, 0);
			ctx.scale(-1, 1);
		}
		const x = left + index * sample;
		const split = Math.round(height * (0.35 + 0.3 * random()));
		ctx.drawImage(atlas, x, row, sample, 320, 0, 0, width, split);
		ctx.drawImage(atlas, x, row + 320, sample, 320, 0, split, width, height - split);
		ctx.restore();
	}
	ctx.restore();
}

/** It truncates with "..." until the text is in `maxWidth`. */
export function fitText(text: string, maxWidth: number, measure: Measure): string {
	if (measure(text) <= maxWidth) return text;
	let cut = text;
	while (cut && measure(`${cut}…`) > maxWidth) cut = cut.slice(0, -1).trimEnd();
	return `${cut}…`;
}

/** Goes to the end of the words; what is not in the available lines ends in the dots of the last. */
export function wrapText(text: string, maxWidth: number, maxLines: number, measure: Measure): string[] {
	const lines: string[] = [];
	for (const word of text.split(/\s+/).filter(Boolean)) {
		const last = lines.at(-1);
		if (last !== undefined && measure(`${last} ${word}`) <= maxWidth)
			lines[lines.length - 1] = `${last} ${word}`;
		else lines.push(word);
	}
	const visible = lines.slice(0, maxLines);
	const overflow = lines.slice(maxLines).join(' ');
	if (overflow) visible[maxLines - 1] = `${visible[maxLines - 1] ?? ''} ${overflow}`;
	return visible.map((line) => fitText(line, maxWidth, measure));
}

/**
 * Draw the book spine face with the same layout as Book.svelte: band, title (1–2 lines), capital author and
 * thread, all rotated along the book spine.
 */
export function drawSpineLabel(
	book: Book,
	spine: Spine,
	em = PX_PER_EM,
	look: Look = 'print'
): HTMLCanvasElement {
	const across = Math.round(spine.width * em);
	const along = Math.round(spine.height * em);
	const canvas = document.createElement('canvas');
	canvas.width = across;
	canvas.height = along;
	const ctx = canvas.getContext('2d');
	if (!ctx) return canvas;

	if (look === 'relief') binding(ctx, book, look);
	else drawCloth(ctx, across, along, spine);

	// From here the x axis runs along the book spine from below up, the y axis crosses it.
	ctx.translate(0, along);
	ctx.rotate(-Math.PI / 2);
	const middle = across / 2;
	const gap = 0.9 * em;
	const { ink, accent } = inksFor(spine, look, () => goldFoil(ctx, across));

	const ruleWidth = 0.18 * em;
	const ruleX = along - 1.2 * em - ruleWidth;
	if (spine.showRule) {
		ctx.fillStyle = accent;
		ctx.fillRect(ruleX, 0.8 * em, ruleWidth, across - 1.6 * em);
	}

	const bandWidth = spine.bandWidth * em;
	ctx.fillStyle = accent;
	ctx.fillRect(0, 0, bandWidth, across);

	ctx.fillStyle = ink;
	ctx.textBaseline = 'middle';
	const measure: Measure = (text) => ctx.measureText(text).width;
	const setFont = (weight: number, size: number, spacing: number) => {
		ctx.font = `${String(weight)} ${String(size)}px ${FONT}`;
		ctx.letterSpacing = `${String(spacing * size)}px`;
	};

	// The author is always full: if the true character is wider than expected, it tightens again.
	const { lines: authorLines } = spine.author;
	let authorSize = spine.author.size * em;
	setFont(500, authorSize, 0.07);
	const widest = Math.max(1, ...authorLines.map(measure));
	authorSize *= Math.min(1, (AUTHOR_SPACE * em) / widest);
	setFont(500, authorSize, 0.07);
	const authorX = ruleX - gap - Math.max(0, ...authorLines.map(measure));
	drawLines(ctx, authorLines, authorX, middle, 1.12 * authorSize);

	const titleX = bandWidth + gap + spine.titleIndent * em;
	const title = fitTitle(book.title, spine, authorX - gap - titleX, across, em, (size) => {
		setFont(600, size, -0.01);
		return measure;
	});
	setFont(600, title.size, -0.01);
	drawLines(ctx, title.lines, titleX, middle, 1.04 * title.size);
	ctx.setTransform(1, 0, 0, 1, 0, 0);
	if (look === 'print') binding(ctx, book, look);
	return canvas;
}

function drawCloth(ctx: CanvasRenderingContext2D, across: number, along: number, spine: Spine): void {
	ctx.fillStyle = spine.background;
	ctx.fillRect(0, 0, across, along);
	const cloth = ctx.createLinearGradient(0, 0, across, 0);
	cloth.addColorStop(0, 'rgb(0 0 0 / 12%)');
	cloth.addColorStop(0.12, 'rgb(255 255 255 / 9%)');
	cloth.addColorStop(0.38, 'rgb(255 255 255 / 0%)');
	cloth.addColorStop(1, 'rgb(0 0 0 / 12%)');
	ctx.fillStyle = cloth;
	ctx.fillRect(0, 0, across, along);
}

function inksFor(spine: Spine, look: Look, foil: () => CanvasGradient): Inks {
	if (look === 'relief') return { ink: PRESSED, accent: isGold(spine.accent) ? PRESSED_FOIL : PRESSED };
	return {
		ink: spine.foreground,
		accent: isGold(spine.accent) ? foil() : spine.accent
	};
}

/** Text rows centered between them through the book spine. */
function drawLines(
	ctx: CanvasRenderingContext2D,
	lines: string[],
	x: number,
	middle: number,
	lineHeight: number
): void {
	for (const [index, line] of lines.entries()) {
		ctx.fillText(line, x, middle + (index - (lines.length - 1) / 2) * lineHeight);
	}
}

/** Under this magnitude (in em) a title is no longer read: only then dots are accepted. */
const MIN_TITLE = 0.6;

/** The whole title, if there is a way: the smaller leaves place to an extra line, as long as there is everything. */
function fitTitle(
	text: string,
	spine: Spine,
	space: number,
	across: number,
	em: number,
	measureAt: (size: number) => Measure
): { lines: string[]; size: number } {
	let size = spine.titleSize * em;
	let lines = wrapText(text, space, spine.titleLines, measureAt(size));
	while (lines.some((line) => line.endsWith('…')) && size > MIN_TITLE * em) {
		size *= 0.95;
		const rows = Math.max(1, Math.floor((across - 0.5 * em) / (1.04 * size)));
		lines = wrapText(text, space, rows, measureAt(size));
	}
	return { lines, size };
}

/** Gold striped and threaded foil: a gradient that light makes look metal. */
function goldFoil(ctx: CanvasRenderingContext2D, across: number): CanvasGradient {
	const foil = ctx.createLinearGradient(0, 0, 0, across);
	foil.addColorStop(0, '#a88443');
	foil.addColorStop(0.45, FOIL);
	foil.addColorStop(0.55, '#e3c98d');
	foil.addColorStop(1, '#a88443');
	return foil;
}

/** The cut of the pages: each sheet its line, the files a shadow just darker. */
export function drawPageEdges(): HTMLCanvasElement {
	const canvas = document.createElement('canvas');
	canvas.width = 1024;
	canvas.height = 64;
	const ctx = canvas.getContext('2d');
	if (!ctx) return canvas;
	const random = seeded('page edges');
	for (let x = 0; x < canvas.width; x++) {
		const signature = Math.abs(((x / canvas.width) * 12) % 1);
		const gap = x % 5 === 0 ? 13 : 0;
		const seam = Math.min(signature, 1 - signature) < 0.045 ? 12 : 0;
		const shade = 94 - gap - seam - random() * 9;
		ctx.fillStyle = `oklch(${String(shade)}% 0.028 84deg)`;
		ctx.fillRect(x, 0, 1, canvas.height);
		// A sheet is never a perfect line: some lighter or darker stretches along the cut.
		for (let i = 0; i < 2; i++) {
			ctx.fillStyle = random() < 0.5 ? 'rgb(255 255 255 / 10%)' : 'rgb(70 55 30 / 7%)';
			ctx.fillRect(x, random() * 64, 1, 4 + random() * 22);
		}
	}
	// Dust accumulates near the binding and between signatures.
	for (let i = 0; i < 1200; i++) {
		ctx.fillStyle = i % 3 ? 'rgb(82 52 24 / 25%)' : 'rgb(247 229 194 / 43%)';
		ctx.fillRect(random() * canvas.width, random() ** 1.7 * canvas.height, 0.6 + random() * 2, random() * 2);
	}
	return canvas;
}

/** Two plates in an atlas: the back on the left, the cover on the right (with the back on its left, as you read). */
export function drawCoverPrint(book: Book, spine: Spine, scale = 4, look: Look = 'print'): HTMLCanvasElement {
	const canvas = document.createElement('canvas');
	canvas.width = 512 * scale;
	canvas.height = 384 * scale;
	const ctx = canvas.getContext('2d');
	if (!ctx) return canvas;
	if (look === 'relief') binding(ctx, book, look, true);
	else {
		ctx.fillStyle = spine.background;
		ctx.fillRect(0, 0, canvas.width, canvas.height);
	}
	// It draws to a quarter of the size and enlarges: the characters remain sharp even close.
	ctx.scale(scale, scale);
	const { ink, accent } = inksFor(spine, look, () => goldFoil(ctx, 256));
	for (const offset of [0, 256]) {
		ctx.strokeStyle = accent;
		ctx.globalAlpha = 1;
		ctx.lineWidth = 0.8;
		ctx.strokeRect(offset + 21, 24, 214, 336);
		ctx.strokeRect(offset + 25, 28, 206, 328);
	}
	ctx.globalAlpha = 1;
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.fillStyle = ink;
	ctx.font = `500 12px ${FONT}`;
	const measure: Measure = (text) => ctx.measureText(text).width;
	const authorLines = wrapText(book.author.toUpperCase(), 188, 3, measure);
	for (const [index, line] of authorLines.entries()) ctx.fillText(line, 384, 70 + index * 15);
	ctx.font = `bold 24px Georgia, serif`;
	const lines = wrapText(book.title, 186, 5, measure);
	for (const [index, line] of lines.entries()) ctx.fillText(line, 384, 145 + index * 29);
	ctx.fillStyle = accent;
	ctx.fillRect(352, 306, 25, 0.8);
	ctx.fillRect(391, 306, 25, 0.8);
	ctx.save();
	ctx.translate(384, 306);
	ctx.rotate(Math.PI / 4);
	ctx.fillRect(-3, -3, 6, 6);
	ctx.restore();
	ctx.font = `500 10px ${FONT}`;
	if (book.genres[0]) ctx.fillText(book.genres[0].toUpperCase(), 384, 329);
	// The back remains sober: no synopses or invented publishing house.
	ctx.font = `500 13px ${FONT}`;
	ctx.fillStyle = ink;
	const library = wrapText(LIBRARY.toUpperCase(), 150, 2, measure);
	for (const [index, line] of library.entries()) ctx.fillText(line, 128, 168 + index * 20);
	ctx.fillStyle = accent;
	ctx.fillRect(114, 213, 28, 1);
	if (book.year !== null) ctx.fillText(String(book.year), 128, 324);
	ctx.resetTransform();
	if (look === 'print') binding(ctx, book, look, true);
	return canvas;
}

/** Coated cardboard grain, shared by all covers: fine and irregular, without texture. */
export function drawBoardGrain(): HTMLCanvasElement {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 256;
	const ctx = canvas.getContext('2d');
	if (!ctx) return canvas;
	const random = seeded('grana');
	ctx.fillStyle = 'rgb(128 128 128)';
	ctx.fillRect(0, 0, 256, 256);
	for (let i = 0; i < 9000; i++) {
		const shade = Math.round(108 + random() * 40);
		ctx.fillStyle = `rgb(${String(shade)} ${String(shade)} ${String(shade)} / 60%)`;
		const size = 1 + random() * 2.4;
		ctx.fillRect(random() * 256, random() * 256, size, size * (0.6 + random()));
	}
	return canvas;
}
