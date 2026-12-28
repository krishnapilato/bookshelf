/** What is printed on the first pages: only what the library really knows about the book. */
import { cardRows } from '#lib/catalog/pages.ts';
import type { Book } from '#lib/catalog/types.ts';
import { italianText, LIBRARY } from '#lib/text.ts';
import type { Spine } from '#lib/catalog/spine.ts';
import { seeded } from './wear.ts';
import { cssColor, wrapText } from './spine-label.ts';

const FONT = '"Roboto Flex Variable", system-ui, sans-serif';
const WIDTH = 800;
const HEIGHT = 1200;
const INK = '#2b2723';
const FAINT = '#6f675d';

/** The edges of a sheet are just darker: it is from there that the paper ages. */
function edges(ctx: CanvasRenderingContext2D): void {
	const depth = 46;
	for (const [x0, y0, x1, y1] of [
		[0, 0, depth, 0],
		[WIDTH, 0, WIDTH - depth, 0],
		[0, 0, 0, depth],
		[0, HEIGHT, 0, HEIGHT - depth]
	] as const) {
		const shade = ctx.createLinearGradient(x0, y0, x1, y1);
		shade.addColorStop(0, 'rgb(150 120 70 / 20%)');
		shade.addColorStop(0.25, 'rgb(150 120 70 / 7%)');
		shade.addColorStop(1, 'rgb(150 120 70 / 0%)');
		ctx.fillStyle = shade;
		ctx.fillRect(0, 0, WIDTH, HEIGHT);
	}
}

/** Short fibers and density variations of the dough, in a reused sample on each sheet. */
function pulp(): HTMLCanvasElement {
	const tile = document.createElement('canvas');
	tile.width = tile.height = 256;
	const ctx = tile.getContext('2d');
	if (!ctx) return tile;
	const random = seeded('cellulosa');
	for (let i = 0; i < 8500; i++) {
		const x = random() * 256,
			y = random() * 256;
		ctx.strokeStyle = random() < 0.54 ? 'rgb(109 79 42 / 12%)' : 'rgb(255 255 255 / 54%)';
		ctx.lineWidth = 0.4 + random();
		ctx.beginPath();
		ctx.moveTo(x, y);
		ctx.lineTo(x + random() * 5 - 2.5, y + random() * 5 - 2.5);
		ctx.stroke();
	}
	return tile;
}

let fibres: HTMLCanvasElement | undefined;

function sheet(): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
	const canvas = document.createElement('canvas');
	canvas.width = WIDTH;
	canvas.height = HEIGHT;
	const ctx = canvas.getContext('2d');
	if (ctx) {
		ctx.fillStyle = '#fcfaf4';
		ctx.fillRect(0, 0, WIDTH, HEIGHT);
		ctx.fillStyle = ctx.createPattern((fibres ??= pulp()), 'repeat') ?? '#fcfaf4';
		ctx.fillRect(0, 0, WIDTH, HEIGHT);
		edges(ctx);
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
	}
	return [canvas, ctx];
}

function lines(
	ctx: CanvasRenderingContext2D,
	text: string,
	size: number,
	weight: number,
	top: number,
	most: number
): number {
	ctx.font = `${String(weight)} ${String(size)}px ${size >= 34 ? 'Georgia, serif' : FONT}`;
	const rows = wrapText(text, WIDTH * 0.74, most, (part) => ctx.measureText(part).width);
	for (const [index, row] of rows.entries()) ctx.fillText(row, WIDTH / 2, top + index * size * 1.2);
	return top + rows.length * size * 1.2;
}

/**
 * The guard card: a minute pattern from tied, robes and stitches, in the canvas color. Cover the inside of the
 * cover and the first sheet.
 */
export function drawEndpaper(spine: Spine): HTMLCanvasElement {
	const [canvas, ctx] = sheet();
	if (!ctx) return canvas;
	const cloth = cssColor(spine.background);
	ctx.fillStyle = `color-mix(in oklab, ${cloth} 9%, #f1e5cc)`;
	ctx.fillRect(0, 0, WIDTH, HEIGHT);
	const step = 40;
	ctx.strokeStyle = ctx.fillStyle = `color-mix(in oklab, ${cloth} 88%, #f1e5cc)`;
	ctx.lineWidth = 1.5;
	for (let y = 0; y <= HEIGHT / step; y++) {
		for (let x = 0; x <= WIDTH / step; x++) {
			const [cx, cy] = [(x + (y % 2) / 2) * step, y * step];
			ctx.beginPath();
			ctx.moveTo(cx, cy - 9);
			ctx.lineTo(cx + 9, cy);
			ctx.lineTo(cx, cy + 9);
			ctx.lineTo(cx - 9, cy);
			ctx.closePath();
			ctx.stroke();
			ctx.beginPath();
			ctx.arc(cx, cy, 2.2, 0, Math.PI * 2);
			ctx.fill();
		}
	}
	edges(ctx);
	return canvas;
}

export function drawBlank(): HTMLCanvasElement {
	return sheet()[0];
}

/** The eyelet: only the title, small, high. */
export function drawHalfTitle({ title }: Book): HTMLCanvasElement {
	const [canvas, ctx] = sheet();
	if (!ctx) return canvas;
	ctx.fillStyle = INK;
	lines(ctx, title, 34, 500, 360, 4);
	return canvas;
}

export function drawTitlePage({ title, author, genres, year }: Book): HTMLCanvasElement {
	const [canvas, ctx] = sheet();
	if (!ctx) return canvas;
	ctx.fillStyle = FAINT;
	ctx.letterSpacing = '4px';
	lines(ctx, author.toUpperCase(), 28, 500, 190, 3);
	ctx.letterSpacing = '0px';
	ctx.fillStyle = INK;
	const below = lines(ctx, title, 68, 600, 400, 6);
	ctx.fillStyle = FAINT;
	ctx.fillRect(WIDTH / 2 - 40, below + 24, 80, 2);
	if (genres[0]) lines(ctx, genres[0], 28, 400, below + 84, 1);
	lines(
		ctx,
		[LIBRARY, year === null ? '' : String(year)].filter(Boolean).join(' · '),
		24,
		400,
		HEIGHT - 120,
		1
	);
	return canvas;
}

/** The library card, such as the paperboard glued into the books on loan. */
export function drawCard(book: Book): HTMLCanvasElement {
	const [canvas, ctx] = sheet();
	if (!ctx) return canvas;
	const left = WIDTH * 0.16;
	const across = WIDTH * 0.68;
	const rows = cardRows(book);
	const top = 300;
	ctx.strokeStyle = '#b9ae9c';
	ctx.lineWidth = 2;
	ctx.strokeRect(left, top, across, 120 + rows.length * 106);
	ctx.fillStyle = FAINT;
	ctx.letterSpacing = '3px';
	lines(ctx, LIBRARY.toUpperCase(), 20, 500, top + 52, 1);
	ctx.letterSpacing = '0px';
	ctx.textAlign = 'left';
	for (const [index, [name, value]] of rows.entries()) {
		const y = top + 128 + index * 106;
		ctx.fillStyle = FAINT;
		ctx.font = `400 19px ${FONT}`;
		ctx.fillText(name, left + 36, y);
		ctx.fillStyle = INK;
		ctx.font = `500 27px ${FONT}`;
		const [first = ''] = wrapText(value, across - 72, 1, (part) => ctx.measureText(part).width);
		ctx.fillText(first, left + 36, y + 34);
		ctx.fillStyle = '#ddd3c2';
		ctx.fillRect(left + 36, y + 64, across - 72, 1);
	}
	return canvas;
}

export function drawExLibris(): HTMLCanvasElement {
	const [canvas, ctx] = sheet();
	if (!ctx) return canvas;
	ctx.fillStyle = FAINT;
	lines(ctx, italianText.print.exLibris, 26, 400, 520, 1);
	ctx.fillStyle = INK;
	lines(ctx, LIBRARY, 34, 500, 580, 2);
	return canvas;
}
