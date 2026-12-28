/**
 * Calculate book poses during view transitions independently of the DOM and renderer.
 */
import type { Motion } from '#lib/shelf3d/motion.ts';
import type { BookPose } from '#lib/shelf3d/engine.ts';

export interface Path {
	from: BookPose;
	to: BookPose;
	motion: Motion;
	shelf: boolean;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const easeInOut = (t: number): number => -(Math.cos(Math.PI * clamp(t, 0, 1)) - 1) / 2;

/** Time the landing while preserving each book's bounce. */
const SHELF_CONTACT_MS = 1450;
const LIST_CONTACT_MS = 1100;
export const PULL_MS = 450;
/** The whole passage lasts a little over four seconds, with few books or many. */
const STEP_MS = 420;
const MAX_SPREAD_MS = 1700;

/** The books beyond the edge accompany the first or last visible without extending the sequence. */
export function shelfDelays(centres: number[], width: number): number[] {
	const first = centres.findIndex((x) => x >= 0);
	const last = centres.findLastIndex((x) => x <= width);
	const gaps = last - first;
	if (first < 0 || gaps <= 0) return centres.map(() => 0);
	const step = Math.min(STEP_MS, MAX_SPREAD_MS / gaps);
	return centres.map((_, i) => clamp(i - first, 0, gaps) * step);
}

/** Stagger visible rows and group the remaining books into a short tail. */
export function listDelays(visible: boolean[]): number[] {
	const first = visible.indexOf(true);
	const last = visible.lastIndexOf(true);
	const step = Math.min(260, 1300 / Math.max(1, last - first));
	const tail = Math.min(110, 900 / Math.max(1, visible.length - last - 1));
	return visible.map((_, i) => clamp(i - first, 0, last - first) * step + Math.max(0, i - last) * tail);
}

const pullTime = (path: Path) => (!path.shelf ? PULL_MS : 0);
const travelTime = ({ motion, shelf }: Path) =>
	motion.contact > 0
		? ((shelf ? SHELF_CONTACT_MS : LIST_CONTACT_MS) * motion.duration) / motion.contact
		: motion.duration;
export const durationOf = (path: Path): number => pullTime(path) + travelTime(path);
export const contactOf = (path: Path): number =>
	pullTime(path) + (travelTime(path) * path.motion.contact) / path.motion.duration;

function pulled(from: BookPose, ms: number): BookPose {
	const t = easeInOut(ms / PULL_MS);
	return { ...from, y: from.y - from.height * 0.08 * t, z: from.z + 56 * t, tilt: 0.46 * t };
}

/**
 * A book the list does not show waits just outside the window, above or below: it goes there and comes back
 * whole, at its shelf size, slightly drawn towards the middle.
 */
export function outside(shelf: BookPose, above: boolean, width: number, height: number): BookPose {
	// Seen from above, a book also shows its top: it needs more room to be out of sight.
	const gap = shelf.height * 0.95;
	return { ...shelf, x: mix(shelf.x, width / 2, 0.12), y: above ? -gap : height + gap, z: 0, tilt: 0 };
}

/**
 * Sample the motion at `ms`, convert meters to pixels with `scale`, and ease the book along an arc.
 */
export function poseAt(path: Path, ms: number, scale: number): BookPose {
	const { to, motion } = path;
	const elapsed = ms - pullTime(path);
	const from = !path.shelf ? pulled(path.from, ms) : path.from;
	if (elapsed < 0) return from;
	const { progress, swing, drop } = motion.at((elapsed * motion.duration) / travelTime(path));
	const way = clamp(progress, 0, 1);
	const dx = to.x - from.x;
	const dy = to.y - from.y;
	const distance = Math.hypot(dx, dy) || 1;
	const bow = Math.sin(Math.PI * way);
	const size = (a: number, b: number) => a * (b / a) ** way;
	return {
		x: mix(from.x, to.x, progress),
		y: mix(from.y, to.y, progress) - bow * Math.min(54, distance * 0.11) - drop * scale * way,
		z: mix(from.z, to.z, way) + bow * Math.min(104, 28 + distance * 0.1),
		thickness: size(from.thickness, to.thickness),
		height: size(from.height, to.height),
		tilt: from.tilt * (1 - way) + swing * 1.6 * (dy / distance),
		roll: -swing * (dx / distance),
		yaw: bow * (0.25 + Math.abs(from.z - to.z) / 500) * (dx / distance)
	};
}
