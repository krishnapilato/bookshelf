/**
 * The books are on the table and never exceeds it: who flows beyond the edge gets thinned to disappear, always
 * whole, and who is near the edge does not bend out. Only accounts, tried in on-plank.test.ts.
 */
import type { BookPose } from './engine.ts';
import { plankSide } from './measures.ts';

/** Under this part of the book left on the table, there is no more. */
const GONE = 0.3;
/** How much space on the side is needed because a book bends almost entirely, in pixels. */
const ROOM = 240;

/** The book that is there, subtler if it's coming out; `null` if it's out. */
export function onPlank(pose: BookPose, view: number): BookPose | null {
	const side = plankSide(view);
	const [left, right] = [pose.x - pose.thickness / 2, pose.x + pose.thickness / 2];
	const shown = Math.min(right, view - side) - Math.max(left, side);
	if (shown >= pose.thickness) return pose;
	const part = (shown / pose.thickness - GONE) / (1 - GONE);
	if (part <= 0.03) return null;
	const thickness = pose.thickness * part;
	// Stay close to the neighbor, on the side that stands on the table.
	return { ...pose, thickness, x: left < side ? right - thickness / 2 : left + thickness / 2 };
}

/** The corner a book can be allowed: near the edge to which it hangs, less and less. */
export function leanWithin({ x, thickness }: BookPose, view: number, angle: number): number {
	const side = plankSide(view);
	const room = Math.max(0, angle > 0 ? x - thickness / 2 - side : view - side - x - thickness / 2);
	return (angle * room) / (room + ROOM);
}
