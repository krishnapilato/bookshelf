/**
 * The soft scrolling of the two views: Lenis gathers the shots of the wheel in a single stroke, which arrives slowing
 * down. Fingers keep the scrolling of the phone, and with less movement you arrive immediately.
 */
import { prefersReducedMotion } from 'svelte/motion';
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

/** The pause of the wheel after which the scrolling is over. */
const PAUSE_MS = 140;

/**
 * The list stops only on whole rows: none stays half hidden under the strip of its letter. It goes on in the direction
 * of the reader, so even a short stroke moves by a row.
 */
export function restOnRows(glide: Lenis, scroller: HTMLElement): () => void {
	let rest = scroller.scrollTop;
	let timer: ReturnType<typeof setTimeout> | undefined;
	const settle = () => {
		const at = glide.targetScroll;
		const down = at >= rest;
		rest = at;
		// At the end the last book counts, with its air below.
		if (at >= glide.limit - 1) return;
		const strip = scroller.querySelector('h2')?.offsetHeight ?? 0;
		const origin = scroller.getBoundingClientRect().top + strip - scroller.scrollTop;
		for (const row of scroller.querySelectorAll('li')) {
			const { top, bottom } = row.getBoundingClientRect();
			if (bottom - origin <= at + 1) continue;
			if (top - origin < at - 1) {
				rest = (down ? bottom : top) - origin;
				// Lenis would swallow the next key or touch while it glides: only the wheel is its own.
				if (glide.isScrolling === 'smooth') glide.scrollTo(rest);
				else scroller.scrollTo({ top: rest, behavior: prefersReducedMotion.current ? 'auto' : 'smooth' });
			}
			return;
		}
	};
	const pause = () => {
		clearTimeout(timer);
		timer = setTimeout(settle, PAUSE_MS);
	};
	// Fingers, keys and the bar: the browser says when they are done.
	const ended = () => {
		if (glide.isScrolling !== 'smooth') pause();
	};
	scroller.addEventListener('wheel', pause, { passive: true });
	scroller.addEventListener('scrollend', ended);
	return () => {
		clearTimeout(timer);
		scroller.removeEventListener('wheel', pause);
		scroller.removeEventListener('scrollend', ended);
	};
}
