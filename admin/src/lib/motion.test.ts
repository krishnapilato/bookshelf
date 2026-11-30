import { describe, expect, it } from 'vitest';
import { container, effects, morphFrom, spatial } from './motion.ts';

const samples = (easing: (t: number) => number) => Array.from({ length: 1001 }, (_, i) => easing(i / 1000));

describe.each([
	['spatial', spatial, 0.9],
	['container', container, 0.85]
])('%s spring', (_, easing, halfway) => {
	it('starts still and lands exactly on the target', () => {
		expect(easing(0)).toBe(0);
		expect(easing(1)).toBe(1);
		expect(easing(-1)).toBe(0);
		expect(easing(2)).toBe(1);
	});

	it('overshoots by a hint at most, never visibly bouncing', () => {
		expect(Math.max(...samples(easing))).toBeLessThan(1.02);
	});

	it('has covered most of the way by mid-time, so it reads as a response, not a delay', () => {
		expect(easing(0.5)).toBeGreaterThan(halfway);
	});

	it('does not jump at the end: the last step is imperceptible', () => {
		expect(Math.abs(1 - easing(0.999))).toBeLessThan(0.01);
	});
});

it('the container spring is calmer than the spatial one', () => {
	expect(Math.max(...samples(container))).toBeLessThanOrEqual(Math.max(...samples(spatial)));
});

describe('effects curve', () => {
	it('never leaves 0..1 and never goes back, so a closing height is never negative', () => {
		const values = samples(effects);
		for (const [i, value] of values.entries()) {
			expect(value).toBeGreaterThanOrEqual(0);
			expect(value).toBeLessThanOrEqual(1);
			if (i > 0) expect(value).toBeGreaterThanOrEqual(values[i - 1] ?? 0);
		}
		expect(effects(0)).toBe(0);
		expect(effects(1)).toBe(1);
	});
});

describe('morphFrom', () => {
	const rect = (left: number, top: number, width: number, height: number) =>
		({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRect;
	const node = { getBoundingClientRect: () => rect(100, 200, 800, 60) } as unknown as Element;
	const button = rect(700, 90, 200, 44);

	it('starts exactly on the pressed button, with its colour and no content yet', () => {
		const css = morphFrom(node, { from: button }).css?.(0, 1) ?? '';
		expect(css).toContain('translate(600.0px, -110.0px)');
		expect(css).toContain('scale(0.2500, 0.7333)');
		expect(css).toContain('var(--md-primary) 100.0%');
		expect(css).toContain('--morph-content: 0.000');
	});

	it('ends exactly in place, in its own colour, with the content fully shown', () => {
		const css = morphFrom(node, { from: button }).css?.(1, 0) ?? '';
		expect(css).toContain('translate(0.0px, 0.0px)');
		expect(css).toContain('scale(1.0000, 1.0000)');
		expect(css).toContain('var(--md-primary) 0.0%');
		expect(css).toContain('--morph-content: 1.000');
	});

	it('keeps the content hidden for most of the way, so it is never seen squashed', () => {
		const css = morphFrom(node, { from: button }).css?.(0.5, 0.5) ?? '';
		expect(css).toContain('--morph-content: 0.000');
	});

	it('simply fades in when there is no button to grow from, as from a shared link', () => {
		expect(morphFrom(node, { from: null }).css?.(0.5, 0.5)).toBe('opacity: 0.5');
	});
});
