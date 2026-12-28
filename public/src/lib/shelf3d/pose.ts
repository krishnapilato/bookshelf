/** The poses of the book extracted: on the shelf, outside, in closed hand and in open hand. */
import { matchingEyeHeight, VIEW_HEIGHT } from './book-model.ts';
import { BOOK_HEIGHT_M, MODEL_DEPTH } from './measures.ts';
import type { Motion } from './motion.ts';
import { shortest, type Turn } from './spin.ts';

/** A pose stores the center and dimensions in window pixels, tilt from 0 to 1, and angles in radians. */
export interface Pose {
	x: number;
	y: number;
	z: number;
	thickness: number;
	height: number;
	tilt: number;
	yaw: number;
	pitch: number;
	/** 0 turns on the book spine, as on the shelf; 1 turns on the center of the book, as in hand. */
	held: number;
	/** What's left behind for his weight, in radians. */
	swing: number;
	eyeHeight: number;
}

/** A part of the journey: from one pose to another, with the times of physics. */
export interface Leg {
	from: Pose;
	to: Pose;
	motion: Motion;
}

/** In the tab the look is at the height of the center of the book. */
const EYE_HEIGHT = 0;
/** Open, you look almost in front, just from the top: you read the two pages. */
const READING: Turn = { yaw: -1.5, pitch: 0.3 };
/** Two pages flanked, compared to the height of the book; with a little air around. */
const SPREAD = 1.5;
/** As high as its open place: the perspective approaches it, so a little less. */
const READING_HEIGHT = 0.94;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function standing(rect: DOMRect, tilt: number, shelfOffset: number): Pose {
	const shelfView = document.querySelector('[data-part="layer"]')?.getBoundingClientRect();
	// The two scenes have different vertical origins. Only the local height of the room leaves a leap of
	// perspective on the points outside the book spine floor.
	const eyeHeight = shelfView
		? matchingEyeHeight(shelfView, { top: 0, height: window.innerHeight })
		: VIEW_HEIGHT;
	return {
		x: rect.left + rect.width / 2,
		y: rect.top + rect.height / 2,
		z: shelfView ? shelfOffset * rect.height : 0,
		thickness: rect.width,
		height: rect.height,
		tilt,
		yaw: 0,
		pitch: 0,
		held: 0,
		swing: 0,
		eyeHeight
	};
}

/** Outside the shelf, towards those who look: more up, closer, still bent. */
export function lifted(pose: Pose): Pose {
	return {
		...pose,
		y: pose.y - 40,
		z: pose.z + 160,
		thickness: pose.thickness * 1.08,
		height: pose.height * 1.08
	};
}

/** How tall is the book opened in its place: two pages have to stay in the window. */
function readingHeight(height: number): number {
	return Math.min(height * READING_HEIGHT, (window.innerWidth * 0.97) / SPREAD);
}

/**
 * In the hand of those who look, turned as you want. Opening (`open` from 0 to 1) puts in front and moves, so
 * the fold between the two pages remains at the center; and tightens, if two pages are not there.
 */
export function inHand(rect: DOMRect, proportion: number, turn: Turn, open = 0): Pose {
	// It tightens before moving: on a phone the cover does not go side by side.
	const height = mix(rect.height, readingHeight(rect.height), 1 - (1 - open) ** 2);
	const yaw = mix(open > 0 ? shortest(turn.yaw) : turn.yaw, READING.yaw, open);
	return {
		x: rect.left + rect.width / 2 + (open * MODEL_DEPTH * height) / 2,
		y: rect.top + rect.height / 2,
		z: 0,
		thickness: height * proportion,
		height,
		tilt: 0,
		yaw,
		pitch: mix(turn.pitch, READING.pitch, open),
		held: 1,
		swing: 0,
		eyeHeight: EYE_HEIGHT
	};
}

/** Where the seam is on the screen: the pages turn around it. */
export function seamX({ x, yaw, height }: Pose): number {
	return x + (Math.sin(yaw) * MODEL_DEPTH * height) / 2;
}

export function poseAt({ from, to, motion }: Leg, ms: number): Pose {
	const { progress, swing, drop } = motion.at(ms);
	const way = Math.min(1, Math.max(0, progress));
	const blend = (key: keyof Pose, t = way) => mix(from[key], to[key], t);
	return {
		x: blend('x', progress),
		y: blend('y', progress) - drop * (to.height / BOOK_HEIGHT_M),
		z: blend('z', progress),
		thickness: blend('thickness'),
		height: blend('height'),
		tilt: blend('tilt'),
		// Turning around, the weight brings the book a little further and then back.
		yaw: blend('yaw', progress),
		pitch: blend('pitch'),
		held: blend('held'),
		swing: swing * Math.sign(to.x - from.x || 1),
		eyeHeight: blend('eyeHeight')
	};
}

/** Between two poses, the size of the book on the shelf. */
export function metres(a: Pose, b: Pose): number {
	return (Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) / Math.min(a.height, b.height)) * BOOK_HEIGHT_M;
}
