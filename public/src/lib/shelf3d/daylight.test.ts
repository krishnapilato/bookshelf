import { describe, expect, it } from 'vitest';
import { daylightAt, type Daylight } from './daylight.ts';

const at = (month: number, hour: number, minute = 0) =>
	daylightAt(new Date(2026, month - 1, 21, hour, minute));
const warmth = ({ key }: Daylight) => key[0] - key[2];

describe('the light of the hour', () => {
	it('is neutral at noon, cool from the left in the morning, warm from the right in the evening', () => {
		const [morning, noon, evening] = [at(3, 7, 30), at(3, 13), at(3, 18, 30)];
		expect(warmth(noon)).toBe(8);
		expect(morning.from[0]).toBeLessThan(-700);
		expect(warmth(morning)).toBeLessThan(0);
		expect(evening.from[0]).toBeGreaterThan(700);
		expect(warmth(evening)).toBeGreaterThan(100);
		expect(evening.from[1]).toBeLessThan(noon.from[1]);
	});

	it('follows the season: at six in the evening it is night in December and full day in June', () => {
		expect(at(12, 18)).toEqual(at(12, 23));
		expect(at(6, 18).from[0]).toBeLessThan(at(3, 18).from[0]);
	});

	it('never jumps, not even at midnight, and never leaves the spines in the dark', () => {
		for (const month of [3, 6, 9, 12]) {
			for (let minute = 0; minute < 1440; minute += 5) {
				const [now, next] = [at(month, 0, minute), at(month, 0, (minute + 5) % 1440)];
				expect(Math.abs(now.from[0] - next.from[0])).toBeLessThan(160);
				expect(Math.abs(now.power - next.power)).toBeLessThan(0.25);
				expect(now.power + now.skyPower).toBeGreaterThan(3);
			}
		}
	});
});
