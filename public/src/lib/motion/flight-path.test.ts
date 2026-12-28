import { describe, expect, it } from 'vitest';
import { motionFor } from '#lib/shelf3d/motion.ts';
import {
	contactOf,
	durationOf,
	poseAt,
	shelfDelays,
	listDelays,
	outside,
	PULL_MS,
	type Path
} from './flight-path.ts';

const pose = (x: number, y: number, height: number) => ({
	x,
	y,
	z: 0,
	thickness: height / 8,
	height,
	tilt: 0,
	roll: 0,
	yaw: 0
});
const path = (dropped: boolean): Path => ({
	shelf: dropped,
	from: pose(100, 400, 390),
	to: pose(300, 120, 60),
	motion: motionFor(0.03, 0.4, dropped)
});

describe('the path of a book', () => {
	it('lands in shelf order even when a thick book travels farther than its neighbour', () => {
		const delays = shelfDelays([-40, 20, 70, 116, 175], 150);
		expect(delays).toEqual([0, 0, 420, 840, 840]);
		const contact = (width: number, distance: number) =>
			contactOf({ ...path(true), shelf: true, motion: motionFor(width, distance, true) });
		expect(contact(0.04, 0.8)).toBeCloseTo(contact(0.02, 0.2));
		expect(
			shelfDelays(
				Array.from({ length: 60 }, (_, i) => i * 30),
				1800
			).at(-1)
		).toBeCloseTo(1700);
	});

	it('pulls each book out before travelling and opens rows in arrival order', () => {
		const delays = listDelays([false, true, true, true, false]);
		expect(delays).toEqual([0, 0, 260, 520, 630]);
		const book = path(false);
		const lifted = poseAt(book, PULL_MS / 2, 1800);
		expect(lifted.x).toBe(book.from.x);
		expect(lifted.z).toBeGreaterThan(0);
		expect(lifted.y).toBeLessThan(book.from.y);
		const longer = { ...book, motion: motionFor(0.04, 0.8, false) };
		expect(contactOf(longer)).toBeCloseTo(contactOf(book));
		expect(poseAt(book, PULL_MS, 1800).tilt).toBeCloseTo(0.46);
	});
	it('carries a book without a visible row whole, from beyond the window and back', () => {
		const place = pose(900, 400, 390);
		for (const above of [true, false]) {
			const away = outside(place, above, 1280, 800);
			expect(away.height).toBe(place.height);
			expect(above ? away.y + away.height / 2 : 800 - (away.y - away.height / 2)).toBeLessThan(0);
			for (let ms = 0; ms < 3000; ms += 100) {
				const way = { ...path(true), from: away, to: place };
				expect(poseAt(way, ms, 1800).height).toBeCloseTo(390);
			}
		}
	});

	it('takes a little over four seconds, with a shelf full of books or a few', () => {
		const lasts = (delays: number[], shelf: boolean) => (delays.at(-1) ?? 0) + durationOf(path(shelf));
		const visible = (rows: number, all: number) => Array.from({ length: all }, (_, i) => i < rows);
		for (const [rows, all] of [
			[8, 25],
			[9, 12]
		] as const)
			expect(lasts(listDelays(visible(rows, all)), false)).toBeGreaterThan(3500);
		for (const books of [5, 25])
			expect(
				lasts(
					shelfDelays(
						Array.from({ length: books }, (_, i) => i * 50),
						1250
					),
					true
				)
			).toBeGreaterThan(3400);
	});

	it('starts and ends exactly where it must', () => {
		for (const dropped of [true, false]) {
			const way = path(dropped);
			const end = poseAt(way, durationOf(way), 1800);
			expect(end.x).toBeCloseTo(300);
			expect(end.y).toBeCloseTo(120);
			expect(end.height).toBeCloseTo(60);
			expect(end.roll).toBeCloseTo(0);
		}
		expect(poseAt(path(false), 0, 1800)).toMatchObject({ x: 100, y: 400, height: 390 });
	});

	it('comes towards the viewer on the way, and touches down before it is still', () => {
		const way = path(false);
		expect(poseAt(way, durationOf(way) * 0.3, 1800).z).toBeGreaterThan(20);
		expect(contactOf(way)).toBeLessThan(durationOf(way));
	});
});
