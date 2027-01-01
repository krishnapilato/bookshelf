/**
 * The books of the list stand each on its own line, with the physics of the shelf: scrolling they stay behind and then
 * straighten up, under the pointer they tip on a corner and fall back. Thick ones move less.
 */
import { prefersReducedMotion } from 'svelte/motion';
import { lean, Sway, type Wobble } from '#lib/shelf3d/shelf-physics.ts';

interface Standing extends Wobble {
	book: HTMLElement;
	/** Where it leans: 0 upright. */
	goal: number;
	/** How much it gives way: 1 for a book of average thickness. */
	give: number;
}

/** Radians, under the pointer. */
const TIPPED = 0.11;
/** Thickness of an average book, in the `em` of the spines. */
const AVERAGE = 4.2;

export class StandingBooks {
	private readonly sway = new Sway();
	private readonly rows = new Map<Element, Standing>();
	/** Only those in sight move. */
	private readonly seen = new Set<Standing>();
	private readonly sight: IntersectionObserver;
	private frame = 0;
	private last = 0;

	constructor(private readonly scroller: HTMLElement) {
		this.sight = new IntersectionObserver(
			(entries) => {
				for (const { target, isIntersecting } of entries) {
					const standing = this.rows.get(target);
					if (!standing) continue;
					if (isIntersecting) this.seen.add(standing);
					else this.leaveSight(standing);
				}
			},
			{ root: scroller }
		);
		scroller.addEventListener('scroll', this.wake, { passive: true });
	}

	/** A row with its book; returns how to forget it. */
	stand(row: HTMLElement, book: HTMLElement, width: number): () => void {
		const standing: Standing = { book, angle: 0, speed: 0, goal: 0, give: AVERAGE / width };
		const aim = (goal: number) => {
			standing.goal = goal;
			this.wake();
		};
		const enter = (event: PointerEvent) => {
			if (event.pointerType === 'mouse') aim(TIPPED);
		};
		const leave = () => {
			aim(0);
		};
		const focus = () => {
			if (row.querySelector(':focus-visible')) aim(TIPPED);
		};
		const returned = () => {
			standing.speed = -1.1;
			this.wake();
		};
		const events = new AbortController();
		const options = { signal: events.signal };
		row.addEventListener('pointerenter', enter, options);
		row.addEventListener('pointerleave', leave, options);
		row.addEventListener('focusin', focus, options);
		row.addEventListener('focusout', leave, options);
		row.addEventListener('dorso:book-return', returned, options);
		this.rows.set(row, standing);
		this.sight.observe(row);
		return () => {
			events.abort();
			this.sight.unobserve(row);
			this.rows.delete(row);
			this.leaveSight(standing);
		};
	}

	/** All upright, at once: whoever takes them off reads where they are. */
	rest(): void {
		cancelAnimationFrame(this.frame);
		this.frame = 0;
		for (const standing of this.seen) this.straighten(standing);
	}

	destroy(): void {
		this.rest();
		this.sight.disconnect();
		this.scroller.removeEventListener('scroll', this.wake);
	}

	private leaveSight(standing: Standing): void {
		this.seen.delete(standing);
		this.straighten(standing);
	}

	private straighten(standing: Standing): void {
		standing.angle = standing.speed = standing.goal = 0;
		this.pose(standing, 0);
	}

	private readonly wake = (): void => {
		if (this.frame || prefersReducedMotion.current) return;
		// From standstill it starts from here: a jump of the list is not a shot.
		this.sway.step(this.scroller.scrollTop, 0);
		this.last = performance.now();
		this.frame = requestAnimationFrame(this.step);
	};

	private readonly step = (now: number): void => {
		const seconds = Math.min(0.05, Math.max(0, now - this.last) / 1000);
		this.last = now;
		let moving = this.sway.step(this.scroller.scrollTop, seconds);
		for (const standing of this.seen) {
			moving = lean(standing, standing.goal, false, seconds) || moving;
			this.pose(standing, (standing.angle + this.sway.angle) * standing.give);
		}
		this.frame = moving ? requestAnimationFrame(this.step) : 0;
	};

	/** A positive angle hangs on the left, and the foot is the corner on that side. */
	private pose({ book, angle: leanAngle }: Standing, angle: number): void {
		book.style.setProperty('--lift', leanAngle === 0 ? '' : String(Math.abs(leanAngle) / TIPPED));
		book.style.rotate = angle === 0 ? '' : `${String(-angle)}rad`;
		book.style.transformOrigin = angle === 0 ? '' : `${angle > 0 ? '0' : '100%'} 100%`;
	}
}
