/**
 * Those who move when the books change: compare what they saw with what they should see, and give each book his
 * move (shuffle.ts). A research during another takes every book from where it is, even in half air.
 */
import type { BookPose, Placement } from './engine.ts';
import { drop, fall, glide, moved, rise, type Move } from './shuffle.ts';

interface Leaving {
	placement: Placement;
	move: Move;
	pose: BookPose;
}

/** How much should be lifted in pixels to say it in half air. */
const IN_AIR_PX = 60;
/** Those who remain but before you could not see enter from beyond the edge. */
const BEYOND_PX = 120;
/** Choose the rotation direction for departing books. */
const SPIN = 0.13;

const idOf = ({ item }: Placement): string => item.book.id;

export class Rearranging {
	private readonly moving = new Map<string, Move>();
	private readonly going = new Map<string, Leaving>();
	/** Like every book in the last drawing. */
	private drawn = new Map<string, Placement>();
	private ids: ReadonlySet<string> = new Set();
	/** What books were there before the change that has yet to begin. */
	private before: ReadonlySet<string> | null = null;
	/** Who touched the shelf right now. */
	hits: { placement: Placement; hit: number }[] = [];

	/**
	 * The books change: at the next step, when you know where they are, they leave. Without `animated` they are
	 * just there.
	 */
	change(ids: ReadonlySet<string>, animated: boolean): void {
		if (animated) this.before ??= this.ids;
		this.ids = ids;
	}

	moves(id: string): boolean {
		return this.moving.has(id);
	}

	/** Those who are leaving, to draw with others. */
	get leaving(): Placement[] {
		return [...this.going.values()].map(({ placement, pose }) => ({ ...placement, pose }));
	}

	/** The book's current pose on the shelf. */
	pose(placement: Placement): BookPose {
		return this.drawn.get(idOf(placement))?.pose ?? placement.pose;
	}

	/** `row`: books in their place of rest, in order. True until someone moves. */
	step(now: number, row: readonly Placement[], width: number): boolean {
		if (this.before) this.plan(now, row, width, this.before);
		this.before = null;
		this.hits = [];
		this.drawn = new Map(row.map((placement) => [idOf(placement), this.move(now, placement)]));
		for (const [id, leaving] of this.going) {
			const { pose, done } = moved(leaving.move, leaving.placement.pose, now);
			leaving.pose = pose;
			if (done) this.going.delete(id);
		}
		return this.moving.size > 0 || this.going.size > 0;
	}

	private move(now: number, placement: Placement): Placement {
		const id = idOf(placement);
		const move = this.moving.get(id);
		if (!move) return placement;
		const { pose, done, hit } = moved(move, placement.pose, now);
		if (hit > 0) this.hits.push({ placement, hit });
		if (done) this.moving.delete(id);
		return { ...placement, pose };
	}

	private plan(now: number, row: readonly Placement[], width: number, before: ReadonlySet<string>): void {
		const first = this.drawn.size === 0 && this.going.size === 0;
		this.moving.clear();
		const leaving = this.takeAway(now);
		const arriving = row.filter((placement) => !before.has(idOf(placement)));
		const order = new Map(arriving.map((placement, index) => [idOf(placement), index]));
		for (const [index, placement] of row.entries()) {
			const id = idOf(placement);
			const rest = placement.pose;
			const was = this.going.get(id)?.pose ?? this.drawn.get(id)?.pose;
			const turn = order.get(id);
			this.going.delete(id);
			if (was && was.y < rest.y - IN_AIR_PX) this.moving.set(id, fall(now, was));
			else if (!was && turn !== undefined) this.moving.set(id, drop(now, turn, arriving.length, first));
			else {
				const from = was ?? { ...rest, x: Math.max(width, rest.x) + BEYOND_PX };
				this.moving.set(id, glide(now, index, from, rest.x, leaving));
			}
		}
	}

	/** Who no longer needs leaves; true if there was anyone. */
	private takeAway(now: number): boolean {
		const gone = [...this.drawn].filter(([id]) => !this.ids.has(id));
		for (const [index, [id, placement]] of gone.entries()) {
			const move = rise(now, index, gone.length, index % 2 === 0 ? SPIN : -SPIN);
			this.going.set(id, { placement, move, pose: placement.pose });
		}
		return gone.length > 0;
	}
}
