/**
 * What can the book do in hand (flight.ts). No Three.js here: they also read the components that charge
 * immediately.
 */
export interface Flight3D {
	/** `landing` is the place of the book in the tab: once landed, the book follows it. */
	flyIn: (shelf: DOMRect, landing: HTMLElement, tilted: boolean) => Promise<void>;
	flyBack: (shelf: DOMRect, landing: HTMLElement) => Promise<void>;
	/** With the book in hand: drag him, hold him still, let him go, put him back three-quarters. */
	drag: (dx: number, dy: number, ms: number) => void;
	hold: () => void;
	release: () => void;
	/** He's approaching him or leaving him so far, compared to now. */
	zoom: (by: number) => void;
	reset: () => void;
	/** Open to this number of pages turned; null if it is closed. */
	readonly page: number | null;
	open: () => void;
	shut: () => void;
	/** It closes, and alerts when it is completely closed. */
	shutFully: () => Promise<void>;
	/** Forward (1) or back (-1); going back from the first, it closes. */
	turnPage: (by: 1 | -1) => void;
	/** What's under your finger: if it's the cover or a page, it's held. */
	grasp: (x: number, y: number) => Grip;
	/** Under the mouse: the part you can take raises a little. True if there is something to take. */
	hover: (x: number, y: number) => boolean;
	/** The cover is lifted and falls: it can be opened. */
	hint: () => void;
	unhover: () => void;
	/** Bring what you hold under your finger. */
	pull: (x: number) => void;
	letGo: () => void;
	/** Leave the surface: from here onwards he draws the shelf. */
	dispose: () => void;
}

/** What is grasped: a part that opens, the whole book, or nothing. */
export type Grip = 'part' | 'book' | null;

/** What happened to the book, for those who make it feel. */
export type BookEvent = 'lift' | 'land' | 'open' | 'shut' | 'page' | 'riffle' | 'slide' | 'home' | 'thud';

/** Where and how you feel: `x` from -1 (left) to 1, `heavy` from 0 (thin) to 1, `force` as strong. */
export interface Felt {
	x?: number;
	/** Positive above the listener. */
	y?: number;
	/** 0 on the shelf, 1 in hand. */
	near?: number;
	/** Positive when paper travels right to left. */
	sweep?: number;
	heavy?: number;
	force?: number;
}

/** The models: the light one of the shelves, which lights the engine, and the detailed one to hold in hand. */
export interface BookModels {
	shelf: string;
	hand: string;
}
