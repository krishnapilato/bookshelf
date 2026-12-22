import { describe, expect, it } from 'vitest';
import { frameOf, GAP, pileDepth, placeInPile, ROW, toSeat, visibleRows } from './pile.ts';

const STEP = ROW + GAP;

const TOP = 200;
const BOTTOM = 760;
const FRAME = { top: TOP, bottom: BOTTOM, row: ROW };

describe('the pile', () => {
	it('leaves the rows between the two lines alone', () => {
		for (const y of [TOP, 400, BOTTOM - ROW]) {
			const depth = pileDepth(y, FRAME);
			expect(depth).toBe(0);
			expect(placeInPile(y, depth, FRAME)).toMatchObject({ shift: 0, scale: 1, opacity: 1 });
		}
	});

	it('tucks a row gone by behind the first and the next ones under the last, a little further each', () => {
		const shown = (y: number) => y + placeInPile(y, pileDepth(y, FRAME), FRAME).shift;
		const passed = [1, 2, 3].map((n) => shown(TOP - n * STEP));
		expect(passed).toStrictEqual(passed.toSorted((a, b) => b - a));
		for (const y of passed) expect(y).toBeLessThan(TOP);
		const next = [1, 2, 3].map((n) => shown(BOTTOM - ROW + n * STEP));
		expect(next).toStrictEqual(next.toSorted((a, b) => a - b));
		for (const y of next) expect(y).toBeGreaterThan(BOTTOM - ROW);
	});

	it('gives a shadow only to a card with another one under it', () => {
		const lift = (y: number) => placeInPile(y, pileDepth(y, FRAME), FRAME).lift;
		expect([TOP, TOP - STEP, BOTTOM - ROW].map(lift)).toStrictEqual([1, 1, 1]);
		expect(lift(TOP + 2 * STEP)).toBe(0);
	});

	it('comes to rest with a whole row in the first place', () => {
		expect(toSeat(TOP + 50, FRAME)).toBe(0);
		expect(toSeat(TOP - STEP - 10, FRAME)).toBe(-10);
		expect(toSeat(TOP - STEP + 10, FRAME)).toBe(10);
	});

	it('fills any window with whole rows, a little taller or shorter', () => {
		for (let height = 620; height < 1500; height += 7) {
			const { top, bottom, row } = frameOf(204, height);
			expect((bottom - top + GAP) % (row + GAP)).toBe(0);
			expect(Math.abs(row - ROW)).toBeLessThan(16);
			// Sotto la pila non avanza spazio.
			expect(height - bottom).toBeLessThan(60);
		}
		expect(frameOf(204, 400).row).toBe(ROW);
		const calm = frameOf(204, 800);
		expect(frameOf(204 + 50, 800, 50)).toStrictEqual({ ...calm, top: calm.top + 50 });
	});

	it('hides the deepest rows and makes no piles where two rows do not fit', () => {
		expect(placeInPile(-900, pileDepth(-900, FRAME), FRAME).opacity).toBe(0);
		expect(pileDepth(0, { top: 200, bottom: 300, row: ROW })).toBe(0);
	});
});

describe('visibleRows', () => {
	it('draws a screenful out of ten thousand, wherever the list is', () => {
		for (const start of [180, -40_000, -10_000 * STEP]) {
			const { first, last } = visibleRows(start, 800, 10_000, STEP);
			expect(first).toBeGreaterThanOrEqual(0);
			expect(last).toBeLessThan(10_000);
			expect(last - first).toBeLessThan(25);
		}
		expect(visibleRows(180, 800, 3, STEP)).toStrictEqual({ first: 0, last: 2 });
		expect(visibleRows(180, 800, 0, STEP).last).toBe(-1);
	});
});
