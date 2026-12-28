/**
 * Opening and closing of the tab. The tab opens immediately; the book flies in 3D (src/lib/shelf3d/flight.ts)
 * when WebGL is there, otherwise it flies the book spine HTML, flat.
 */

import type { Flight3D } from '#lib/shelf3d/held-book.ts';

interface SheetParts {
	backdrop: HTMLElement;
	shadow: HTMLElement;
}

interface FlightParts {
	/** the book spine on the shelf: starting point and return. */
	source: HTMLElement;
	/** The space in the tab where the book lands, turned 90°. */
	slot: HTMLElement;
	flyer: HTMLElement;
	/** How much the book spine in the card is bigger than the one on the shelf. */
	scale: number;
	/** The book was already bent towards those who look (hover or focus). */
	tilted: boolean;
	flight: Flight3D | null;
}

const LANDED = 'translate(0px, 0px) scale(1) rotate(90deg)';
const LANDING_AT = 1000;

function onShelf({ source, slot, scale }: FlightParts, lift = 0): string {
	const from = source.getBoundingClientRect();
	const to = slot.getBoundingClientRect();
	const dx = from.left + from.width / 2 - (to.left + to.width / 2);
	const dy = from.top + from.height / 2 - (to.top + to.height / 2) - lift;
	return `translate(${dx}px, ${dy}px) scale(${(lift ? 1.05 : 1) / scale}) rotate(0deg)`;
}

function blur(on: boolean): Keyframe {
	// The blur remains constant in the CSS: animating the radius recomputes the background to each frame.
	return { opacity: on ? 1 : 0 };
}

/** The shadow remains hidden: `reveal()`, at takeoff, gives birth to the landing. */
export function openSheet({ backdrop, shadow }: SheetParts): { reveal: () => void } {
	backdrop.animate([blur(false), blur(true)], { duration: 900, easing: 'cubic-bezier(.25,.1,.25,1)' });
	const landing = [
		{ opacity: 0, transform: 'scale(.8, .4)' },
		{ opacity: 1, transform: 'none' }
	];
	const waiting = shadow.animate(landing, {
		duration: 620,
		easing: 'cubic-bezier(.2,.7,.2,1)',
		delay: LANDING_AT,
		fill: 'both'
	});
	waiting.pause();
	return {
		reveal() {
			waiting.play();
		}
	};
}

export async function flyIn(parts: FlightParts): Promise<void> {
	const { source, slot, flyer, tilted, flight } = parts;
	if (flight) {
		await flight.flyIn(source.getBoundingClientRect(), slot, tilted);
		return;
	}
	await flyer.animate(
		[
			{ transform: onShelf(parts), easing: 'cubic-bezier(.33,0,.15,1)' },
			{ offset: 0.24, transform: onShelf(parts, 28), easing: 'cubic-bezier(.5,0,.1,1)' },
			{ transform: LANDED }
		],
		{ duration: 1350 }
	).finished;
}

/** The book returns to its place while another comes out: the card remains. */
export async function giveWay(flight: Flight3D, source: HTMLElement, slot: HTMLElement): Promise<void> {
	source.dispatchEvent(new Event('dorso:make-room', { bubbles: true }));
	await flight.flyBack(source.getBoundingClientRect(), slot);
	flight.dispose();
}

/** The shadow goes with the book before and comes back with the new one. */
export function passShadow(shadow: HTMLElement): void {
	shadow.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'ease-in' });
	shadow.animate(
		[
			{ opacity: 0, transform: 'scale(.8, .4)' },
			{ opacity: 1, transform: 'none' }
		],
		{ duration: 620, delay: LANDING_AT, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' }
	);
}

export async function flyBack(parts: FlightParts & SheetParts): Promise<void> {
	const { source, slot, flyer, backdrop, shadow, flight } = parts;
	// First it closes completely, then it comes back: a book does not resign to open place, and until then the
	// card remains. The neighbors who had leaned already straighten now: when he comes back, his place is there,
	// empty.
	source.dispatchEvent(new Event('dorso:make-room', { bubbles: true }));
	if (flight) await flight.shutFully();
	shadow.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards', easing: 'ease-in' });
	backdrop.animate([blur(true), blur(false)], {
		duration: 900,
		delay: 300,
		easing: 'cubic-bezier(.4,0,.2,1)',
		fill: 'forwards'
	});

	if (flight) {
		await flight.flyBack(source.getBoundingClientRect(), slot);
		return;
	}
	const back = flyer.animate(
		[
			{ transform: LANDED, easing: 'cubic-bezier(.55,0,.25,1)' },
			{ offset: 0.76, transform: onShelf(parts, 20), easing: 'cubic-bezier(.33,0,.2,1)' },
			{ transform: onShelf(parts) }
		],
		{ duration: 1100, delay: 140, fill: 'forwards' }
	);
	await back.finished;
}
