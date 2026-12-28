/**
 * The opening gestures ease into and out of motion. The duration and swing depend on the weight. Returning a
 * book to the shelf uses the physics model in motion.ts.
 */
import { KG_PER_METRE } from './measures.ts';
import { motionFor, type Motion } from './motion.ts';

type Ease = (t: number) => number;
export const easeInOutSine: Ease = (t) => -(Math.cos(Math.PI * t) - 1) / 2;
export const easeInOutCubic: Ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/** An average book, kg: the times below are yours. */
const TYPICAL = 0.55;

/** The more it weighs, the more it puts us: little, because the gesture remains the same. */
function paceOf(thickness: number): number {
	return ((thickness * KG_PER_METRE) / TYPICAL) ** 0.22;
}

/** `distance` in meters: how much the book stays back and then goes further, turning. Zero if you move just. */
export function gesture(thickness: number, ms: number, ease: Ease, distance = 0): Motion {
	const duration = ms * paceOf(thickness);
	const weight = distance > 0 ? motionFor(thickness, distance, false) : null;
	return {
		duration,
		contact: duration,
		impulse: 0,
		at(now) {
			const t = Math.min(1, Math.max(0, now / duration));
			return { progress: ease(t), swing: weight?.at(t * weight.duration).swing ?? 0, drop: 0 };
		}
	};
}
