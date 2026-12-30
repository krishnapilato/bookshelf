import { describe, expect, it } from 'vitest';
import { daylightAt, type Daylight } from './daylight.ts';

/** Italian winter time, wherever the tests run. */
const at = (month: number, hour: number, minute = 0) =>
	daylightAt(new Date(Date.UTC(2026, month - 1, 21, hour - 1, minute)));
const EVENING_POWER = 4;
const warmth = ({ key }: Daylight) => key[0] - key[2];

describe('the light of the hour', () => {
	it('is neutral at noon, cool from the left in the morning, warm from the right in the evening', () => {
		const [morning, noon, evening] = [at(3, 6, 45), at(3, 12, 30), at(3, 18)];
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

	it('gets higher in summer and lower in winter, at the same noon', () => {
		const [winter, spring, summer] = [at(12, 12, 30), at(3, 12, 30), at(6, 12, 30)].map(
			({ from }) => from[1]
		);
		expect(winter).toBeLessThan((spring ?? 0) * 0.6);
		expect(summer).toBeGreaterThan((spring ?? 0) * 1.25);
	});

	it('rises and sets with the almanac of the library', () => {
		// Pavia, winter time: 21 December 8:00 - 16:42, 21 June 4:35 - 20:16. Night begins at the sunset.
		const night = at(12, 23).power;
		const dusk = (month: number, hour: number, minute: number) => {
			const [before, after] = [at(month, hour, minute - 12), at(month, hour, minute + 12)];
			return before.power === EVENING_POWER && after.power < EVENING_POWER && after.power > night;
		};
		expect(dusk(12, 16, 42)).toBe(true);
		expect(dusk(6, 20, 16)).toBe(true);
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
