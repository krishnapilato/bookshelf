/**
 * From the shelf to the list and return: each book comes out of its place, flies with its weight and arrives in
 * the other.
 *
 * 1. check — the rows close to the back (or the books get dirty), one after another; 2. change — the page passes
 * to the other view, which is born empty; 3. arrival — the books fly: in the list the line opens from behind the
 * back as soon as it arrives, on the shelf each falls for the last centimeter; 4. hand passage — the 3D books
 * leave the place to those of the page, identi.
 */
import type { ShelfItem } from '#lib/catalog/shelf.ts';
import type { BookPose } from '#lib/shelf3d/engine.ts';
import { matchingEyeHeight } from '#lib/shelf3d/book-model.ts';
import { BOOK_HEIGHT_M, plankSide } from '#lib/shelf3d/measures.ts';
import { getEngine, type Engine, type Stage as EngineStage } from '#lib/shelf3d/engine.ts';
import { motionFor, thicknessOf } from '#lib/shelf3d/motion.ts';
import {
	contactOf,
	durationOf,
	easeInOut,
	mix,
	poseAt,
	shelfDelays,
	listDelays,
	outside,
	PULL_MS
} from './flight-path.ts';
import { closeRow, closeSheet, openRow } from './list-rows.ts';
import {
	allRows,
	anySpine,
	headings,
	list,
	plank,
	rowOf,
	scrollerOf,
	shelf,
	shelfDrawing,
	spineOf
} from './shelf-dom.ts';
import { near, poseOf, travellers, type Traveller } from './travellers.ts';

type View = 'shelf' | 'list';
type ShelfStage = Required<Omit<EngineStage, 'plank'>>;

/** The flight of books from one view to another. The routes/+page.svelte guide: lift, page change, land, release. */
export interface ViewFlight {
	/** The books are separated from the starting view. */
	lift: () => Promise<void>;
	/** The view of arrival is on the page, empty: the books fly in it. */
	land: () => Promise<void>;
	/** The view of arrival is drawn on its own: the stage disappears. */
	release: () => Promise<void>;
	/** Something went wrong: everything comes back as it was, right away. */
	abort: () => void;
}

const LIFT_MS = 480;
const LIFT_STEP_MS = 50;
/** With so many books the step is shortened: the departure always lasts to the maximum so. */
const MAX_LIFT_STAGGER_MS = 350;
/** How long the point of view takes to move from one view to the other. */
const TURN_MS = 1600;

/** Almost frontal view: in the list the book spine is flat. */
const LIST_EYE = 90;

/** The two images are identical: just a veil, not to see the change. */
const HANDOVER_MS = 155;

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

function shelfStage(): ShelfStage {
	const bounds = shelf()?.getBoundingClientRect();
	// The base of the books, not the shelf: he is still entering, they are already in place they will have.
	const spine = anySpine()?.getBoundingClientRect();
	const edge = parseFloat(getComputedStyle(shelf() ?? document.body).getPropertyValue('--plank-edge')) || 0;
	const view = bounds && { top: bounds.top, height: bounds.height - edge };
	return {
		floor: spine?.bottom ?? window.innerHeight,
		ground: 1,
		eyeHeight: view ? matchingEyeHeight(view, { top: 0, height: window.innerHeight }) : LIST_EYE
	};
}

/** The shelf leaves when the page has already removed it: a copy remains, which disappears. */
function farewellPlank(hidden: HTMLElement[]): ((delay?: number) => void) | null {
	const original = plank();
	if (!original) return null;
	const rect = original.getBoundingClientRect();
	const copy = original.cloneNode(true) as HTMLElement;
	copy.inert = true;
	copy.removeAttribute('data-part');
	// The copy of a drawing is born empty.
	const drawn = original.querySelector('canvas');
	const image = copy.querySelector('canvas');
	if (drawn && image) {
		const bounds = drawn.getBoundingClientRect();
		Object.assign(image.style, {
			height: String(bounds.height) + 'px',
			top: String(bounds.top - rect.top) + 'px',
			bottom: 'auto',
			transition: 'none'
		});
		image.getContext('2d')?.drawImage(drawn, 0, 0);
	}
	// His styles: those of the component would win on a class, and the copy would end at the bottom of the page.
	Object.assign(copy.style, {
		position: 'fixed',
		zIndex: '4',
		margin: '0',
		pointerEvents: 'none',
		left: `${String(rect.left)}px`,
		top: `${String(rect.top)}px`,
		width: `${String(rect.width)}px`
	});
	document.body.append(copy);
	original.style.visibility = 'hidden';
	hidden.push(original);
	return (delay = 0) => {
		void copy
			.animate([{ opacity: 1 }, { opacity: 0 }], {
				delay,
				duration: 900,
				easing: 'ease-in-out',
				fill: 'forwards'
			})
			.finished.finally(() => {
				copy.remove();
			});
	};
}

/** Beyond the top or the bottom of the window, on the side where the book is in the list. */
const waiting = (shelf: BookPose, inList: BookPose): BookPose =>
	outside(shelf, inList.y < window.innerHeight / 2, window.innerWidth, window.innerHeight);

/** He holds the books as they pass: where they are, what is hidden below, when they are finished. */
class Stage implements ViewFlight {
	private frame = 0;
	private readonly began = performance.now();
	private stage: ShelfStage;
	private target: ShelfStage;
	private stageStart = Infinity;
	/** The shadows on the shelf last as long as there are books on it. */
	private groundMs = TURN_MS;
	private finish: (() => void) | undefined;
	private leavePlank: ((delay?: number) => void) | null = null;
	/** What is hidden while drawing the stage: in the end it becomes visible. */
	private hidden: HTMLElement[] = [];
	private readonly reveals = new Map<Traveller, HTMLElement>();

	constructor(
		private readonly canvas: HTMLCanvasElement,
		private readonly engine: Engine,
		private readonly books: Traveller[],
		private readonly from: View
	) {
		this.stage =
			from === 'shelf' ? shelfStage() : { floor: window.innerHeight, ground: 0, eyeHeight: LIST_EYE };
		this.target = this.stage;
		// The first frame matches the page: only after that is what was hidden below.
		this.render(this.began);
		this.cutLikeShelf();
		canvas.style.visibility = 'visible';
		this.hideSource();
	}

	/**
	 * On the sides the stage ends where the shelf ends, throughout the flight: a book never sees where, after
	 * the flight, there would be no.
	 */
	private cutLikeShelf(): void {
		const bounds = shelf()?.getBoundingClientRect();
		if (!bounds) return;
		const side = bounds.left + plankSide(bounds.width);
		this.canvas.style.setProperty('--cut', `${String(side)}px`);
	}

	private hideSource(): void {
		this.hidden =
			this.from === 'shelf' ? shelfDrawing() : this.books.flatMap(({ item }) => spineOf(item.book.id) ?? []);
		for (const element of this.hidden) element.style.visibility = 'hidden';
		if (this.from === 'shelf') {
			// Each spine has its own visibility, which overrides the row's.
			for (const { item } of this.books) {
				const spine = spineOf(item.book.id);
				if (spine) this.hidden.push(spine);
			}
			for (const element of this.hidden) element.style.visibility = 'hidden';
		}
	}

	/** Shadows and viewpoints pass from the starting view to the arrival. */
	private currentStage(now: number): ShelfStage {
		const since = now - this.stageStart;
		return {
			floor: this.target.ground > 0 ? this.target.floor : this.stage.floor,
			ground: mix(this.stage.ground, this.target.ground, easeInOut(since / this.groundMs)),
			eyeHeight: mix(this.stage.eyeHeight, this.target.eyeHeight, easeInOut(since / TURN_MS))
		};
	}

	private render(now: number): void {
		this.engine.drawBooks(
			this.canvas,
			this.books.flatMap(({ item, pose, flight }) =>
				flight?.landed && this.from === 'shelf' ? [] : [{ item, pose }]
			),
			this.currentStage(now)
		);
	}

	/** Resign to each frame until `update` says there is still movement. */
	private loop(update: (now: number) => boolean): Promise<void> {
		cancelAnimationFrame(this.frame);
		this.finish?.();
		return new Promise((done) => {
			this.finish = done;
			const tick = (now: number) => {
				const going = update(now);
				this.render(now);
				if (going) {
					this.frame = requestAnimationFrame(tick);
					return;
				}
				this.finish = undefined;
				done();
			};
			this.frame = requestAnimationFrame(tick);
		});
	}

	lift(): Promise<void> {
		if (this.from === 'shelf') {
			this.leavePlank = farewellPlank(this.hidden);
			return Promise.resolve();
		}
		closeSheet(list()?.parentElement ?? null, headings());
		const start = performance.now();
		const leaving = this.books.filter((book) => book.near);
		const order = new Map(leaving.map((book, index) => [book, index]));
		const step = Math.min(LIFT_STEP_MS, MAX_LIFT_STAGGER_MS / leaving.length);
		const closing = new Set<HTMLElement>();
		for (const [book, index] of order) {
			const row = rowOf(book.item.book.id);
			if (row) {
				closing.add(row);
				closeRow(row, index * step);
			}
		}
		for (const row of allRows()) {
			if (!closing.has(row)) {
				this.hidden.push(row);
				row.style.visibility = 'hidden';
			}
		}
		const total = LIFT_MS + Math.max(0, leaving.length - 1) * step;

		return this.loop((now) => {
			for (const book of this.books) {
				const delay = (order.get(book) ?? 0) * step;
				const t = easeInOut((now - start - delay) / LIFT_MS);
				const { home } = book;
				book.pose = {
					...home,
					y: home.y - home.height * 0.03 * t,
					z: home.z + 10 * t,
					tilt: t * 0.36
				};
			}
			return now - start < total;
		});
	}

	land(): Promise<void> {
		const to: View = this.from === 'shelf' ? 'list' : 'shelf';
		this.scrollToFirst(to);
		this.cutLikeShelf();
		this.target = to === 'shelf' ? shelfStage() : { ...this.stage, ground: 0, eyeHeight: LIST_EYE };
		this.stageStart = performance.now();
		const height = Math.max(
			...this.books.map(({ home }) => home.height),
			anySpine()?.getBoundingClientRect().height ?? 0
		);
		const scale = height / BOOK_HEIGHT_M;
		const lastStart = this.schedule(to, scale);
		if (to === 'list') this.groundMs = lastStart + PULL_MS;
		this.leavePlank?.(lastStart + PULL_MS / 2);
		this.leavePlank = null;
		const rowless = new Set(this.books.filter((book) => !this.reveals.has(book)));
		return this.loop((now) => {
			let going = false;
			for (const book of this.books) {
				const { flight } = book;
				if (!flight || flight.landed) continue;
				const ms = now - flight.start;
				going = true;
				if (ms < 0) continue;
				const row = this.reveals.get(book);
				if (row && ms >= contactOf(flight)) {
					openRow(row);
					this.reveals.delete(book);
				}
				book.pose = poseAt(flight, ms, scale);
				// Out of the window nobody sees a book settle.
				const leaves = to === 'list' && rowless.has(book);
				if (ms >= (leaves ? contactOf(flight) : durationOf(flight))) {
					flight.landed = true;
					book.pose = flight.to;
					const spine = to === 'list' ? spineOf(book.item.book.id) : null;
					if (spine) spine.style.visibility = '';
				}
			}
			return going;
		});
	}

	/** Books start in the order in which they read; those who come out of sight do not expect. */
	private schedule(to: View, scale: number): number {
		const now = performance.now();
		const arriving = this.books.flatMap((book) => {
			const spine = spineOf(book.item.book.id);
			if (!spine) return [];
			const target = poseOf(spine, book.item.spine.shelfOffset);
			const arrives = near(spine, target);
			return arrives || book.near ? [{ book, spine, target, arrives }] : [];
		});
		const delays =
			to === 'shelf'
				? shelfDelays(
						arriving.map(({ target }) => target.x),
						window.innerWidth
					)
				: listDelays(arriving.map(({ arrives }) => arrives));
		for (const [index, { book, spine, target, arrives }] of arriving.entries()) {
			const end = to === 'list' && !arrives ? waiting(book.home, target) : target;
			if (to === 'shelf' && !book.visible) book.pose = waiting(target, book.home);
			const distance = Math.hypot(end.x - book.pose.x, end.y - book.pose.y) / scale;
			const motion = motionFor(thicknessOf(book.item.spine), distance, to === 'shelf');
			const start = now + (delays[index] ?? 0);
			book.flight = { from: book.pose, to: end, motion, shelf: to === 'shelf', start, landed: false };
			if (to === 'list' && arrives) {
				spine.style.visibility = 'hidden';
				const row = rowOf(book.item.book.id);
				if (row) this.reveals.set(book, row);
			}
		}
		return delays.at(-1) ?? 0;
	}

	/** The other view starts from the first book you saw, not from the beginning. */
	private scrollToFirst(to: View): void {
		const id = this.books.find(({ visible }) => visible)?.item.book.id;
		const spine = id ? spineOf(id) : null;
		const scroller = spine && scrollerOf(spine);
		if (!spine || !scroller) return;
		const view = scroller.getBoundingClientRect();
		const row = id ? rowOf(id) : null;
		const element = to === 'list' ? (row ?? spine) : spine;
		const rect = element.getBoundingClientRect();
		// Below the letter, which stays at the top of the list.
		if (to === 'list') scroller.scrollTop += rect.top - view.top - (headings()[0]?.offsetHeight ?? 0);
		else scroller.scrollLeft += rect.left - view.left - 24;
	}

	async release(): Promise<void> {
		for (const row of allRows()) row.style.visibility = '';
		await this.canvas.animate([{ opacity: 1 }, { opacity: 0 }], { duration: HANDOVER_MS, fill: 'forwards' })
			.finished;
		this.abort();
	}

	abort(): void {
		cancelAnimationFrame(this.frame);
		this.reveals.clear();
		this.finish?.();
		this.leavePlank?.();
		for (const element of this.hidden) element.style.visibility = '';
		for (const name of ['visibility', '--cut']) this.canvas.style.removeProperty(name);
		for (const animation of this.canvas.getAnimations()) animation.cancel();
	}
}

/** What is expected, at the most, that the stage is ready: beyond, the change takes place without flight. */
const PREPARE_MS = 850;

export async function startViewSwitch(
	canvas: HTMLCanvasElement,
	modelUrl: string,
	items: readonly ShelfItem[],
	from: View
): Promise<ViewFlight | null> {
	const books = travellers(items);
	if (books.length === 0) return null;
	const engine = await Promise.race([
		getEngine(modelUrl).then(async (ready) => {
			await ready.warm(books.map(({ item }) => item));
			return ready;
		}),
		wait(PREPARE_MS).then(() => null)
	]);
	return engine ? new Stage(canvas, engine, books, from) : null;
}
