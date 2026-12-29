/**
 * The soft scrolling of the two views: Lenis gathers the shots of the wheel in a single stroke, which arrives slowing
 * down. Fingers keep the scrolling of the phone, and with less movement you arrive immediately.
 */
import Lenis, { type LenisOptions } from 'lenis';

/** Lower is softer: at 0.08 the shelf still answers at once, and takes about a second to settle. */
const SOFTNESS = 0.08;
/** Lenis counts 17 px for a line; Firefox, which counts in lines, would be slower than the others. */
const LINE_BOOST = 2;

export function smoothScroll(
	wrapper: HTMLElement,
	content: HTMLElement,
	{ enabled = () => true, ...options }: LenisOptions & { enabled?: () => boolean } = {}
): Lenis {
	return new Lenis({
		wrapper,
		content,
		lerp: SOFTNESS,
		// Only while something moves: standing still costs nothing.
		autoRaf: true,
		virtualScroll: (data) => {
			if (!enabled()) return false;
			if (data.event instanceof WheelEvent && data.event.deltaMode === WheelEvent.DOM_DELTA_LINE) {
				data.deltaX *= LINE_BOOST;
				data.deltaY *= LINE_BOOST;
			}
			return true;
		},
		...options
	});
}
