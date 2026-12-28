/**
 * The HTML buttons remain the source of truth (position, search, filters, keyboard, screen reader): at each
 * frame the scene reads their rectangles and states and puts each 3D book exactly over its button.
 */
import type { ShelfItem } from '#lib/catalog/shelf.ts';
import { getEngine, type Placement } from './engine.ts';
import type { BookEvent, Felt } from './held-book.ts';
import { NEARBY_PX, PLANK_OVERLAP } from './measures.ts';
import { heaviness } from './motion.ts';
import { leanWithin, onPlank } from './on-plank.ts';
import { Rearranging } from './rearranging.ts';
import { lean, leanGoal, pushed, Sway, tipped, type Wobble } from './shelf-physics.ts';

export interface SceneBook {
	item: ShelfItem;
	el: HTMLElement;
}

export interface ShelfScene {
	setBooks: (books: SceneBook[]) => void;
	dispose: () => void;
}

/** Forward tilt and visibility in the previous frame. */
interface Lean {
	tilt: number;
	visible: boolean;
	/** Off the shelf, in the reader's hand. */
	out?: boolean;
	/** Sideways lean into the gap left by a neighboring book. */
	side: Wobble;
}

/** Callbacks for rendering, sound and scroll feedback. */
export interface SceneEvents {
	onrendered: () => void;
	/** The books are still waiting to fall on the shelf. */
	waiting: () => boolean;
	onevent: (what: BookEvent, felt: Felt) => void;
	/** Horizontal scroll speed in pixels per second. */
	onrolling: (pace: number) => void;
}

/** How hard a book put back pushes its neighbors, compared to one that falls. */
const HOME_PUSH = 3;
/** Faster than this (pixel per second) the books pass under the pointer without bending. */
const PASSING = 260;
/** How many books prepare before showing. */
const FIRST_BOOKS = 24;

/** Eases toward the target tilt (1 forward, 0 upright). Returns true while it is moving. */
function easeTilt(lean: Lean, target: number, ease: number): boolean {
	lean.tilt += (target - lean.tilt) * ease;
	if (Math.abs(target - lean.tilt) >= 0.001) return true;
	lean.tilt = target;
	return false;
}

interface Synced {
	ease: number;
	seconds: number;
	moving: boolean;
	floor: number;
	state: string;
	placements: Placement[];
	/** All the books nearby, even the one coming out, in the order of the shelf. */
	row: { placement: Placement; lean: Lean; away: boolean }[];
}

export async function createShelfScene(
	canvas: HTMLCanvasElement,
	modelUrl: string,
	events: SceneEvents
): Promise<ShelfScene> {
	const engine = await getEngine(modelUrl);

	const leans = new Map<string, Lean>();
	let books: SceneBook[] = [];
	let lastState = '';
	let lastFrame = performance.now();
	let frameId = 0;
	let animateUntil = 0;
	let disposed = false;
	let rendered = false;
	let wasMoving = false;
	let rolled = false;
	/** The returning book. Its neighbors leave room for it. */
	let returning: string | null = null;
	/** Shaders and the first spine textures are ready. */
	let warmed = false;
	const sway = new Sway();
	const shuffle = new Rearranging();
	const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
	const container = canvas.parentElement;
	const scroller = container?.querySelector('.scroller');
	const plank = container?.querySelector('[data-part="plank"]');

	function invalidate(): void {
		if (!disposed && warmed && !document.hidden && !frameId) frameId = requestAnimationFrame(frame);
	}

	function restoreBeforePaint(): void {
		if (disposed || !warmed) return;
		cancelAnimationFrame(frameId);
		lastState = '';
		frame(performance.now());
	}

	/** Keep rendering while the HTML spines are moving. */
	function followMoving(): void {
		animateUntil = performance.now() + 2600;
		invalidate();
	}

	function makeRoom(event: Event): void {
		returning = (event.target as HTMLElement).dataset['spine'] ?? null;
		invalidate();
	}

	/** Books lean into nearby gaps and sway during horizontal scrolling. */
	function tipBooks({ row, seconds, placements }: Synced, swaying: number, width: number): boolean {
		// With two books out, lean into the gap left by the book that is staying out.
		const gapAt = row.findIndex(({ away, placement }) => away && placement.item.book.id !== returning);
		const gap = row[gapAt]?.placement;
		let moving = false;
		for (const [index, { placement, lean: own, away }] of row.entries()) {
			const open = gap !== undefined && !calm.matches;
			const goal = open ? leanGoal(index - gapAt, gap.pose.thickness, placement.pose.height) : 0;
			moving = lean(own.side, goal, !open, seconds) || moving;
			if (away) continue;
			const pose = onPlank(shuffle.pose(placement), width);
			if (!pose) continue;
			const angle = leanWithin(pose, width, own.side.angle + swaying);
			placements.push({ ...placement, pose: tipped(pose, angle) });
		}
		if (!row.some(({ away }) => away)) returning = null;
		return moving;
	}

	/** Keep only books that fit on the shelf. */
	function whole(placements: Placement[], width: number): Placement[] {
		return placements.flatMap((placement) => {
			const pose = onPlank(placement.pose, width);
			return pose ? [{ ...placement, pose }] : [];
		});
	}

	/** Advance the motion and return true while any book is moving. */
	function moveBooks(now: number, width: number, synced: Synced): boolean {
		const swaying = !calm.matches && sway.step(scroller?.scrollLeft ?? 0, synced.seconds);
		if (swaying || rolled) events.onrolling(swaying ? sway.speed : 0);
		rolled = swaying;
		const shown = synced.row.flatMap(({ placement, away }) => (away ? [] : [placement]));
		const shuffling = shuffle.step(now, shown, width);
		for (const { placement, hit } of shuffle.hits) land(synced, placement, hit, width);
		welcome(synced);
		const tipping = tipBooks(synced, calm.matches ? 0 : sway.angle, width);
		synced.placements.push(...whole(shuffle.leaving, width));
		return shuffling || swaying || tipping;
	}

	/** Play the impact sound and transfer some motion to neighboring books. */
	function land(synced: Synced, placement: Placement, hit: number, width: number): void {
		const { item, pose } = placement;
		events.onevent('thud', { x: (pose.x / width) * 2 - 1, heavy: heaviness(item.spine), force: hit });
		push(synced, placement, hit);
	}

	function push({ row }: Synced, hitting: Placement, force: number): void {
		const at = row.findIndex(({ placement }) => placement.item === hitting.item);
		for (const [index, { placement, lean: own }] of row.entries())
			own.side.speed += pushed(index - at, force, heaviness(placement.item.spine));
	}

	/** A book put back makes its own room. */
	function welcome(synced: Synced): void {
		for (const { placement, lean: own, away } of synced.row) {
			if (own.out && !away && !calm.matches)
				push(synced, placement, HOME_PUSH * (0.5 + heaviness(placement.item.spine)));
			own.out = away;
		}
	}

	/** Cache the resting bounds of the book spines until the layout changes. */
	let layout: { left: number; right: number }[] = [];

	function measure(): void {
		const row = books[0]?.el.offsetParent;
		const base = row instanceof HTMLElement ? row.offsetLeft : 0;
		layout = books.map(({ el }) => {
			const left = base + el.offsetLeft;
			return { left, right: left + el.offsetWidth };
		});
	}

	/** Skip books far outside the viewport. */
	function nearby(now: number, width: number): SceneBook[] {
		if (now < animateUntil || !(scroller instanceof HTMLElement)) return books;
		if (layout.length !== books.length) measure();
		const from = scroller.scrollLeft - NEARBY_PX;
		const to = scroller.scrollLeft + width + NEARBY_PX;
		return books.filter((_, i) => {
			const place = layout[i];
			return place !== undefined && place.right >= from && place.left <= to;
		});
	}

	const pointedAt = (el: HTMLElement, id: string): boolean =>
		!shuffle.moves(id) &&
		Math.abs(sway.speed) < PASSING &&
		el.matches(':is(:hover, :focus-visible):not([data-returning])');

	/** Use the button bounds to position and size visible books. */
	function syncBook({ item, el }: SceneBook, view: DOMRect, into: Synced): void {
		const rect = el.getBoundingClientRect();
		if (rect.right < view.left - NEARBY_PX || rect.left > view.right + NEARBY_PX) {
			leans.delete(item.book.id);
			return;
		}
		const lean = leans.get(item.book.id) ?? { tilt: 0, visible: false, side: { angle: 0, speed: 0 } };
		leans.set(item.book.id, lean);
		const style = getComputedStyle(el);
		// Treat visibility as binary so the shader stays the same during motion.
		const visible = style.visibility !== 'hidden' && rect.width > 0 && Number(style.opacity) > 0.5;
		// The flight arrives at the resting pose, so switching render surfaces does not cause a jump.
		if (visible && !lean.visible) lean.tilt = 0;
		lean.visible = visible;
		into.moving = easeTilt(lean, pointedAt(el, item.book.id) ? 1 : 0, into.ease) || into.moving;
		into.state += `|${item.book.id},${String(rect.left)},${String(rect.bottom)},${String(lean.tilt)},${String(visible)}`;
		const away = el.classList.contains('away');
		if (!visible && !away) return;
		const placement: Placement = {
			item,
			pose: {
				x: rect.left + rect.width / 2 - view.left,
				y: rect.top + rect.height / 2 - view.top,
				z: item.spine.shelfOffset * rect.height,
				thickness: rect.width,
				height: rect.height,
				tilt: lean.tilt,
				roll: 0,
				yaw: 0
			}
		};
		into.row.push({ placement, lean, away });
	}

	function frame(now: number): void {
		frameId = 0;
		if (disposed || document.hidden) return;
		// After a break you start from a normal step: a long one would take the books that straighten up.
		const since = now - lastFrame;
		const ms = since > 80 || since < 0 ? 1000 / 60 : since;
		lastFrame = now;
		const view = canvas.getBoundingClientRect();
		if (view.width * view.height === 0) return;
		const floor = (plank?.getBoundingClientRect().top ?? view.bottom) + PLANK_OVERLAP - view.top;
		const synced: Synced = {
			ease: 1 - Math.exp(-ms / 90),
			seconds: ms / 1000,
			row: [],
			moving: false,
			floor,
			state: `${String(view.width)}x${String(view.height)}`,
			placements: []
		};
		for (const book of nearby(now, view.width)) syncBook(book, view, synced);
		synced.moving = moveBooks(now, view.width, synced) || synced.moving;
		if (synced.moving || now < animateUntil) invalidate();
		draw(synced);
	}

	function draw({ state, placements, floor, moving }: Synced): void {
		// Even the first still frame: the first one still had the books in motion.
		const same = state === lastState && !moving && !wasMoving;
		wasMoving = moving;
		if (same) return;
		lastState = state;
		// Request another frame while spine textures are still being generated.
		if (engine.drawBooks(canvas, placements, { floor, ground: 1, plank: 1 })) {
			wasMoving = true;
			invalidate();
		}
		if (rendered) return;
		rendered = true;
		events.onrendered();
	}

	/** Prepare shaders and spine textures before the first book moves. */
	async function warm(): Promise<void> {
		await engine.warm(books.slice(0, FIRST_BOOKS).map(({ item }) => item));
		if (warmed) return;
		warmed = true;
		shuffle.change(new Set(books.map(({ item }) => item.book.id)), events.waiting() && !calm.matches);
		invalidate();
	}

	// While the shelf is idle, skip animation frames and layout reads.
	const resize = new ResizeObserver(() => {
		layout = [];
		invalidate();
	});
	resize.observe(canvas);
	const mutations = new MutationObserver(invalidate);
	if (container)
		mutations.observe(container, {
			subtree: true,
			attributes: true,
			attributeFilter: ['class', 'data-returning', 'style']
		});
	const pointing = ['pointerover', 'pointerout', 'focusin', 'focusout'] as const;
	for (const event of pointing) container?.addEventListener(event, invalidate, { passive: true });
	scroller?.addEventListener('scroll', invalidate, { passive: true });
	container?.addEventListener('dorso:book-return', restoreBeforePaint);
	container?.addEventListener('dorso:moving', followMoving);
	container?.addEventListener('dorso:make-room', makeRoom);
	document.addEventListener('visibilitychange', invalidate);

	return {
		setBooks(next) {
			const appended =
				books.length > 0 && books.every(({ item }, i) => next[i]?.item.book.id === item.book.id);
			const wanted = new Set(next.map(({ item }) => item.book.id));
			books = next;
			layout = [];
			for (const id of leans.keys()) if (!wanted.has(id)) leans.delete(id);
			lastState = '';
			if (warmed) shuffle.change(wanted, !appended && !calm.matches);
			else void warm();
			invalidate();
		},
		dispose() {
			disposed = true;
			cancelAnimationFrame(frameId);
			resize.disconnect();
			mutations.disconnect();
			events.onrolling(0);
			for (const event of pointing) container?.removeEventListener(event, invalidate);
			scroller?.removeEventListener('scroll', invalidate);
			container?.removeEventListener('dorso:book-return', restoreBeforePaint);
			container?.removeEventListener('dorso:moving', followMoving);
			container?.removeEventListener('dorso:make-room', makeRoom);
			document.removeEventListener('visibilitychange', invalidate);
		}
	};
}
