/**
 * What books fly from one view to another, and from where they leave: what you read from the page before moving
 * them.
 */
import type { ShelfItem } from '#lib/catalog/shelf.ts';
import { NEARBY_PX } from '#lib/shelf3d/measures.ts';
import type { BookPose } from '#lib/shelf3d/engine.ts';
import type { Path } from './flight-path.ts';
import { reachFrom } from './reach.ts';
import { headings, listOf, shelfEm } from './shelf-dom.ts';

/** A row of the list is high at least so: decide how many there can be. */
const ROW_PX = 60;

export interface Traveller {
	item: ShelfItem;
	/** Where is he now? */
	pose: BookPose;
	home: BookPose;
	/** It was seen in the starting view. */
	visible: boolean;
	/** You could see, or as soon as the books get dirty, you have to go with the others. */
	near: boolean;
	flight: (Path & { start: number; landed: boolean }) | null;
}

export function poseOf(element: HTMLElement, shelfOffset: number): BookPose {
	const rect = element.getBoundingClientRect();
	return {
		x: rect.left + rect.width / 2,
		y: rect.top + rect.height / 2,
		z: listOf(element) ? 0 : shelfOffset * rect.height,
		thickness: rect.width,
		height: rect.height,
		tilt: 0,
		roll: 0,
		yaw: 0
	};
}

function inside({ x, y, thickness, height }: BookPose, margin = 0): boolean {
	return (
		x + thickness / 2 > -margin &&
		x - thickness / 2 < window.innerWidth + margin &&
		y + height / 2 > 0 &&
		y - height / 2 < window.innerHeight
	);
}

/**
 * The center of the book spine is in the part that you see: beyond the edge of the flowing one can no longer
 * see.
 */
function seen(spine: HTMLElement, pose: BookPose): boolean {
	const scroller = spine.closest('.scroller')?.getBoundingClientRect();
	if (!inside(pose) || !scroller) return false;
	return listOf(spine)
		? // The letter covers the top of the list.
			pose.y > scroller.top + (headings()[0]?.offsetHeight ?? 0) && pose.y < scroller.bottom
		: pose.x > scroller.left && pose.x < scroller.right;
}

/**
 * On the shelf also counts who is just over the edges: in 3D protrudes, and the row does not have to end in
 * half.
 */
export function near(spine: HTMLElement, pose: BookPose): boolean {
	return listOf(spine) ? seen(spine, pose) : inside(pose, NEARBY_PX);
}

/** In the list those who do not see wait just beyond the window, whole: no one appears or vanishes in half air. */
function offstage(spine: HTMLElement, pose: BookPose): BookPose {
	if (!listOf(spine)) return pose;
	const gap = pose.height * 1.2;
	return { ...pose, y: pose.y < window.innerHeight / 2 ? -gap : window.innerHeight + gap };
}

/** Those that are seen in one of the two views, or appear: so many enter the window. */
export function travellers(items: readonly ShelfItem[]): Traveller[] {
	const spines = new Map(
		Array.from(document.querySelectorAll<HTMLElement>('[data-spine]'), (el) => [el.dataset['spine'], el])
	);
	const all = items.flatMap((item): Traveller[] => {
		const element = spines.get(item.book.id);
		if (!element) return [];
		const here = poseOf(element, item.spine.shelfOffset);
		const visible = seen(element, here);
		const home = visible ? here : offstage(element, here);
		return [{ item, home, visible, near: near(element, here), pose: home, flight: null }];
	});
	const lead = all.findIndex(({ visible }) => visible);
	if (lead < 0) return [];
	const em = shelfEm();
	const [from, to] = reachFrom(
		all.map(({ item }) => item.spine.width * em),
		lead,
		{ ahead: window.innerWidth + NEARBY_PX, behind: NEARBY_PX, rows: Math.ceil(window.innerHeight / ROW_PX) }
	);
	const first = Math.min(
		from,
		all.findIndex((book) => book.near)
	);
	return all.slice(first, Math.max(to, all.findLastIndex((book) => book.near) + 1));
}
