/**
 * The vertical wheel runs the shelf horizontally. The shots become a single stroke: each snap moves the finish
 * line, and the shelf comes slowing down.
 */
const EASE_MS = 95;
/** A line, for the mouse that count in rows. */
const LINE_PX = 34;

export class WheelGlide {
	private goal = 0;
	private at = 0;
	private frame = 0;
	private last = 0;

	constructor(private readonly target: () => HTMLElement | undefined) {}

	/** `stopAtEdges`: At the bottom the wheel returns to the page. */
	roll(event: WheelEvent, stopAtEdges: boolean, instant = false): void {
		const scroller = this.target();
		if (!scroller || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
		const max = scroller.scrollWidth - scroller.clientWidth;
		const delta = event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE_PX : 1);
		const from = this.frame ? this.goal : scroller.scrollLeft;
		const atEdge = delta < 0 ? from <= 0 : from >= max - 1;
		if (max <= 0 || (stopAtEdges && atEdge)) return;
		event.preventDefault();
		this.goal = Math.min(max, Math.max(0, from + delta));
		if (instant) {
			this.stop();
			scroller.scrollLeft = this.goal;
		} else this.start(from);
	}

	/** Ease to this position. */
	glideTo(goal: number): void {
		const from = this.target()?.scrollLeft ?? 0;
		if (this.frame || Math.abs(goal - from) < 1) return;
		this.goal = goal;
		this.start(from);
	}

	private start(from: number): void {
		if (this.frame) return;
		this.at = from;
		this.last = performance.now();
		this.frame = requestAnimationFrame(this.step);
	}

	stop(): void {
		cancelAnimationFrame(this.frame);
		this.frame = 0;
	}

	private readonly step = (now: number): void => {
		this.frame = 0;
		const scroller = this.target();
		if (!scroller) return;
		this.at += (this.goal - this.at) * (1 - Math.exp(-Math.max(0, now - this.last) / EASE_MS));
		this.last = now;
		const arrived = Math.abs(this.goal - this.at) < 0.4;
		scroller.scrollLeft = arrived ? this.goal : this.at;
		if (!arrived) this.frame = requestAnimationFrame(this.step);
	};
}
