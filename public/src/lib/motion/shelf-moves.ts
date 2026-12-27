/** Come si muovono i dorsi quando lo scaffale cambia: la prima volta cadono sul ripiano, una ricerca li sposta. */
import { NEARBY_PX } from '#lib/shelf3d/measures.ts';

import { delayOf, dropFrames, DROP_MS } from './drop.ts';

const SHIFT_MS = 520;
const ENTER_STEP_MS = 22;

/** Un'animazione annullata (un'altra ricerca) conta come finita. */
const ended = (animation: Animation): Promise<unknown> => animation.finished.catch(() => undefined);

/** Dove sta un dorso senza le sue animazioni. */
function near(button: HTMLElement, view: DOMRect): DOMRect | null {
	const rect = button.getBoundingClientRect();
	return rect.left < view.right + NEARBY_PX && rect.right > view.left - NEARBY_PX ? rect : null;
}

/**
 * I libri cadono sul ripiano, uno dopo l'altro, e ognuno si assesta secondo il suo peso. Partono da sopra il bordo dello
 * scaffale, che li taglia: nessuna dissolvenza.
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

/** Dove sono i dorsi adesso, per sapere da dove partono quando l'ordine cambia. */
export function places(entries: Iterable<[string, HTMLElement | undefined]>): Map<string, number> {
	const found = new Map<string, number>();
	for (const [id, button] of entries) {
		if (button?.isConnected) found.set(id, button.getBoundingClientRect().left);
	}
	return found;
}

/** Dove fermare lo scaffale perché il primo libro si veda intero; in fondo, dov'è. */
export function nearestBook(scroller: HTMLElement, entries: [string, HTMLElement | undefined][]): number {
	const { scrollLeft, scrollWidth, clientWidth } = scroller;
	const lefts = entries.map(([, button]) => button?.offsetLeft ?? 0);
	const first = lefts[0] ?? 0;
	if (scrollLeft >= scrollWidth - clientWidth - 1) return scrollLeft;
	return lefts
		.map((left) => left - first)
		.reduce((best, at) => (Math.abs(at - scrollLeft) < Math.abs(best - scrollLeft) ? at : best), 0);
}

/** Una ricerca sposta i libri: chi resta scorre al suo posto nuovo, chi arriva entra dal bordo, in fila. */
export async function rearrange(
	entries: Iterable<[string, HTMLElement | undefined]>,
	before: ReadonlyMap<string, number>,
	view: DOMRect
): Promise<void> {
	// Prima si leggono tutti i posti, poi si muove: alternarli costerebbe un'impaginazione a libro.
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
