/** Animate the CSS shelf on entry and when search results change. */
import { NEARBY_PX } from '#lib/shelf3d/measures.ts';

import { delayOf, dropFrames, DROP_MS } from './drop.ts';

const SHIFT_MS = 520;
const ENTER_STEP_MS = 22;

/** An undone animation (another search) counts as it is over. */
const ended = (animation: Animation): Promise<unknown> => animation.finished.catch(() => undefined);

/** Where's a back without his animations. */
function near(button: HTMLElement, view: DOMRect): DOMRect | null {
	const rect = button.getBoundingClientRect();
	return rect.left < view.right + NEARBY_PX && rect.right > view.left - NEARBY_PX ? rect : null;
}

/**
 * The books fall on the shelf, one after the other, and each settles according to his weight. They depart from
 * above the edge of the shelf, which cuts them: no fade.
 */
export async function dropIn(buttons: readonly HTMLElement[], view: DOMRect): Promise<void> {
	const falling = buttons.flatMap((button) => {
		const rect = near(button, view);
		return rect ? [{ button, rect }] : [];
	});
	await Promise.all(
		falling.map(({ button, rect }, index) => {
			return ended(
				button.animate(dropFrames(rect, view.height + 40), {
					duration: DROP_MS,
					delay: delayOf(index, falling.length),
					fill: 'backwards'
				})
			);
		})
	);
}

/** Where are the doses now, to know where they leave when the order changes. */
export function places(entries: Iterable<[string, HTMLElement | undefined]>): Map<string, number> {
	const found = new Map<string, number>();
	for (const [id, button] of entries) {
		if (button?.isConnected) found.set(id, button.getBoundingClientRect().left);
	}
	return found;
}

/** Where to stop the shelf because the first book sees itself whole; at the bottom, where it is. */
export function nearestBook(scroller: HTMLElement, entries: [string, HTMLElement | undefined][]): number {
	const { scrollLeft, scrollWidth, clientWidth } = scroller;
	const lefts = entries.map(([, button]) => button?.offsetLeft ?? 0);
	const first = lefts[0] ?? 0;
	if (scrollLeft >= scrollWidth - clientWidth - 1) return scrollLeft;
	return lefts
		.map((left) => left - first)
		.reduce((best, at) => (Math.abs(at - scrollLeft) < Math.abs(best - scrollLeft) ? at : best), 0);
}

/** A search moves the books: who remains flows to his new place, who arrives enters the edge, in line. */
export async function rearrange(
	entries: Iterable<[string, HTMLElement | undefined]>,
	before: ReadonlyMap<string, number>,
	view: DOMRect
): Promise<void> {
	// First we read all the places, then we move: alternating them would cost a book layout.
	const moves = [...entries].flatMap(([id, button]) => {
		const rect = button && near(button, view);
		if (!button || !rect) return [];
		const was = before.get(id);
		return [{ button, to: rect.left, was }];
	});
	let entering = 0;
	const moving: Promise<unknown>[] = [];
	for (const { button, to, was } of moves) {
		const from = was ?? Math.max(view.right, to) + 60;
		const delay = was === undefined ? 120 + entering++ * ENTER_STEP_MS : 0;
		if (Math.abs(from - to) < 1) continue;
		const animation = button.animate(
			[{ transform: `translateX(${String(from - to)}px)` }, { transform: 'none' }],
			{ duration: SHIFT_MS, delay, easing: 'cubic-bezier(.3,.05,.15,1)', fill: 'backwards' }
		);
		moving.push(ended(animation));
	}
	await Promise.all(moving);
}
