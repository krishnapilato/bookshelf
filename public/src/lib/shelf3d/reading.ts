/**
 * The book that opens and the pages that turn: only accounts, tried in reading.test.ts. Angles in radiant around
 * the book spine: 0 closed (right), π entirely on the left.
 */

/** The open cover is not flat: the cardboard is just lifted. */
export const COVER_OPEN = 3.02;
/** A page turns on the cover, just above. */
const LEAF_GAP = 0.012;
/** The next page moves when the first one has already passed: they turn in line, not to block. */
const FOLLOW = 0.8;
/** As quickly as they return to their place (damped spring, 1/s2): the cardboard weighs, the paper does not. */
const COVER_PULL = 12.5;
const LEAF_PULL = 16;
const DAMPING = 0.95;
/** The air folds the page running: the free part stays back, or goes on if you pull your finger. */
const AIR_BEND = 0.3;
const FINGER_BEND = 0.38;
/** Held still halfway, the paper stays arched: the finger has its edge, and the seam pulls it back. */
const HELD_BEND = 0.45;
const MAX_BEND = 0.85;
/** How much you lift, alone, the cover or the page you can take. */
const COVER_NUDGE = 0.31;
const LEAF_NUDGE = 0.075;
/** As the angle is curled, and how much remains while the finger brings it. */
const CURL_RATE = 8;
const CURL_HELD = 0.45;
/** Closed to return to his place, the book doesn't wait. */
const HURRY = 1.9;
/** Closing the cover does not stop: it arrives on the pages with its run, and beats us. */
const SHUT_REST = -0.14;
/** Scosso, the book succumbs to this point, and at this maximum speed (rad/s): the hand still holds it. */
const LOOSE_AT_MOST = 0.6;
const MAX_JOLT = 8;
const LOOSE_PULL = 34;
/** A page running, rad/s, and half of its way. */
const RACING = 0.9;
const HALF_WAY = Math.PI / 2;
/** Under this speed, and at this angle from its place, it is firm. */
const STILL = 0.004;

export interface Hinge {
	angle: number;
	speed: number;
	/** How curved, radiant between the book spine and the free edge. */
	bend: number;
	/** How much the angle is curled down, 0–1. */
	curl: number;
}

/** What the finger holds: the cover, a page, nothing. */
export type Held = 'cover' | number | null;

export interface Reading {
	readonly cover: Hinge;
	readonly leaves: readonly Hinge[];
	/** How many pages are, or are going, to the left. */
	readonly turned: number;
	readonly open: boolean;
	readonly held: Held;
	/** Just lift this part, to say that you can take; null lets it fall. */
	nudge: Held;
	/** `first`: the first page to show, jumping the guards. */
	openAt: (first: number) => void;
	/** `hurry`: faster, because it has to come back. */
	shut: (hurry?: boolean) => void;
	/** Forward (1) or back (-1) of a page; forgery if there are no more. */
	turn: (by: 1 | -1) => boolean;
	hold: (what: Held) => void;
	/** The finger carries what it holds at this corner. */
	pull: (angle: number) => void;
	/** Left: go from where he is closer, or where he carried his hand. */
	letGo: () => void;
	/** One step of time; false when everything is still. */
	step: (ms: number) => boolean;
	/** How many pages have spent half in the last step, along with others in the run: it is a raffia. */
	readonly riffled: number;
	/** One stratton in the closed book: the cover remains behind many rads/s, or (negative) comes back. */
	jolt: (push: number) => void;
	/** How strong the cover beats on the pages in the last step, rad/s; zero if it did not beat. */
	readonly clapped: number;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const hinge = (): Hinge => ({ angle: 0, speed: 0, bend: 0, curl: 0 });

class Pages implements Reading {
	readonly cover = hinge();
	readonly leaves: Hinge[];
	turned = 0;
	open = false;
	held: Held = null;
	nudge: Held = null;
	riffled = 0;
	clapped = 0;
	/** The cover moves for a weirdo, not because someone opens. */
	private loose = false;
	/** Where the finger wants what it holds. */
	private wanted = 0;
	/** Which way the held page arches: the edge leads from where it was taken. The cover is board, and does not. */
	private arch = 0;
	private pace = 1;

	constructor(count: number) {
		this.leaves = Array.from({ length: count }, hinge);
	}

	jolt(push: number): void {
		if (push === 0 || this.open || this.held !== null || (push < 0 && !this.loose)) return;
		this.loose = true;
		this.cover.speed = clamp(this.cover.speed + push, -MAX_JOLT, MAX_JOLT);
		// The first pages follow it, each a little less.
		for (const [index, leaf] of this.leaves.entries())
			leaf.speed = clamp(leaf.speed + push * (0.92 - index * 0.16), -MAX_JOLT, MAX_JOLT);
	}

	openAt(first: number): void {
		this.loose = false;
		this.pace = 1;
		this.open = true;
		this.turned = clamp(first, 0, this.leaves.length);
	}

	shut(hurry = false): void {
		this.pace = hurry ? HURRY : 1;
		this.open = false;
		this.turned = 0;
		this.held = null;
	}

	turn(by: 1 | -1): boolean {
		const next = this.turned + by;
		if (next < 0 || next > this.leaves.length) return false;
		this.turned = next;
		return true;
	}

	hold(what: Held): void {
		this.loose = false;
		this.held = what;
		this.wanted = this.heldHinge()?.angle ?? 0;
		this.arch = typeof what === 'number' ? (this.wanted > HALF_WAY ? -HELD_BEND : HELD_BEND) : 0;
	}

	pull(angle: number): void {
		this.wanted = clamp(angle, 0, COVER_OPEN);
		if (this.held === 'cover' && angle > 0.02) this.open = true;
	}

	letGo(): void {
		const held = this.heldHinge();
		if (held) {
			// It also counts the push: a light tap is enough to turn.
			const goes = held.angle + held.speed * 0.25 > COVER_OPEN / 2;
			if (this.held === 'cover') {
				if (goes) this.openAt(Math.max(this.turned, 0));
				else this.shut();
			} else if (typeof this.held === 'number') this.turned = goes ? this.held + 1 : this.held;
		}
		this.held = null;
	}

	step(ms: number): boolean {
		this.clapped = 0;
		// Short steps: the spring remains stable even if the computer skips a frame.
		const before = this.leaves.map(({ angle }) => angle);
		let left = (Math.min(ms, 100) / 1000) * this.pace;
		// The first frame can have the same moment of the beginning: it does not mean that everything is still.
		let going = left <= 0;
		while (left > 0) {
			const dt = Math.min(left, 1 / 120);
			left -= dt;
			going = this.advance(dt);
		}
		const racing = this.leaves.filter(({ speed }) => Math.abs(speed) > RACING).length;
		const passed = this.leaves.filter(
			({ angle }, i) => angle > HALF_WAY !== (before[i] ?? 0) > HALF_WAY
		).length;
		this.riffled = racing > 1 ? passed : 0;
		return going;
	}

	private heldHinge(): Hinge | null {
		if (this.held === 'cover') return this.cover;
		return this.held === null ? null : (this.leaves[this.held] ?? null);
	}

	private advance(dt: number): boolean {
		let going = this.moveCover(dt);
		for (const [index, leaf] of this.leaves.entries()) {
			const limit = this.limit(index);
			going =
				this.move(leaf, Math.min(this.leafRest(index), limit), this.held === index, LEAF_PULL, dt) || going;
			// The cover that closes, and the pages below, push: none crosses them.
			if (leaf.angle > limit) {
				leaf.angle = limit;
				leaf.speed = Math.min(leaf.speed, 0);
			}
			leaf.angle = Math.max(0, leaf.angle);
			going = this.curl(leaf, index, dt) || going;
		}
		return going || this.held !== null;
	}

	private moveCover(dt: number): boolean {
		const { cover } = this;
		const rest = this.coverRest();
		// Shame, it's the hand to hold it tight: it closes quickly, and rebates.
		const going = this.move(cover, rest, this.held === 'cover', this.loose ? LOOSE_PULL : COVER_PULL, dt);
		if (this.loose) this.keepLoose();
		cover.angle = clamp(cover.angle, 0, COVER_OPEN);
		if (rest >= 0 || cover.angle > 0 || this.held === 'cover') return going;
		cover.speed = 0;
		cover.bend = 0;
		this.loose = false;
		return false;
	}

	private keepLoose(): void {
		const { cover } = this;
		if (cover.angle <= 0) this.clapped = Math.max(this.clapped, -cover.speed);
		if (cover.angle <= LOOSE_AT_MOST) return;
		cover.angle = LOOSE_AT_MOST;
		cover.speed = Math.min(0, cover.speed);
	}

	/** To his place, or behind his finger, until he moves. */
	private move(part: Hinge, rest: number, held: boolean, pull: number, dt: number): boolean {
		const goal = held ? this.wanted : rest;
		const stiff = held ? pull * 14 : pull;
		const force = (goal - part.angle) * stiff - part.speed * 2 * Math.sqrt(stiff) * DAMPING;
		part.speed += force * dt;
		part.angle += part.speed * dt;
		const curve = held ? part.speed * FINGER_BEND + this.arch * Math.sin(part.angle) : -part.speed * AIR_BEND;
		const bend = clamp(curve, -MAX_BEND, MAX_BEND);
		part.bend += (bend - part.bend) * (1 - Math.exp(-dt * 9));
		if (held || Math.abs(goal - part.angle) > STILL || Math.abs(part.speed) > STILL * 4) return true;
		part.angle = goal;
		part.speed = 0;
		part.bend = 0;
		return false;
	}

	/** The corner is curled under the finger, and it stretches out when no one touches it. */
	private curl(leaf: Hinge, index: number, dt: number): boolean {
		const touched = this.open && this.nudge === index ? 1 : 0;
		const goal = this.held === index ? CURL_HELD : touched;
		leaf.curl += (goal - leaf.curl) * (1 - Math.exp(-dt * CURL_RATE));
		if (Math.abs(goal - leaf.curl) > 0.004) return true;
		leaf.curl = goal;
		return false;
	}

	/** The cover waits for the pages to be almost back; then it closes and accompanies the last. */
	private coverRest(): number {
		if (this.open) return COVER_OPEN;
		if (this.nudge === 'cover') return COVER_NUDGE;
		const first = this.leaves[0];
		return first && first.angle > Math.PI * 0.62 ? COVER_OPEN : SHUT_REST;
	}

	private limit(index: number): number {
		const below = index === 0 ? this.cover.angle : (this.leaves[index - 1]?.angle ?? 0);
		return Math.max(0, below - LEAF_GAP);
	}

	private leafRest(index: number): number {
		if (index < this.turned) {
			const before = index === 0 ? this.cover.angle : (this.leaves[index - 1]?.angle ?? 0);
			return before > FOLLOW ? COVER_OPEN - (this.nudge === index ? LEAF_NUDGE : 0) : 0;
		}
		const after = this.leaves[index + 1];
		if (after && after.angle > COVER_OPEN - FOLLOW) return COVER_OPEN;
		return this.open && this.nudge === index ? LEAF_NUDGE : 0;
	}
}

export function createReading(count: number): Reading {
	return new Pages(count);
}

/**
 * How much light comes on a page, at this distance from the seam (0–1), if the front one is open of many
 * radians: in the narrow eye it enters little, and at the bottom of the fold there is always a thread of
 * shadow.
 */
export function wedgeLight(gap: number, along: number): number {
	const narrow = clamp(1 - gap / 2.3, 0, 1);
	return 1 - 0.31 * narrow * Math.exp(-along * 1.8) - 0.36 * Math.exp(-along * 12);
}

/** One point of the cutting view page: from the book spine (`along` 0) to the free edge (1). */
export interface SheetPoint {
	out: number;
	back: number;
}

/**
 * The shape of a page: part folded up near the seam, stretches out, and the curve of the race takes it forward
 * or backwards. Always equal: the paper bends, does not stretch. At no point is more open than `cover`, the
 * cover: otherwise the hole would.
 */
export function sheetShape(
	{ angle, bend }: Hinge,
	length: number,
	steps: number,
	cover = Math.PI
): SheetPoint[] {
	const points: SheetPoint[] = [{ out: 0, back: 0 }];
	// Under a cover almost closed there is no place for the fold: the sheet remains stretched.
	const room = clamp((cover - 0.15) / 0.9, 0, 1);
	const side = Math.cos(angle) * room;
	let out = 0;
	let back = 0;
	for (let i = 0; i < steps; i++) {
		const u = (i + 0.5) / steps;
		const sewn = side * 0.72 * Math.exp(-u * 11);
		const direction = clamp(angle + sewn + bend * room * (u - 0.25), 0, cover);
		out += (Math.sin(direction) * length) / steps;
		back += (Math.cos(direction) * length) / steps;
		points.push({ out, back });
	}
	return points;
}

/** How much the angle is curled to the maximum, and the radius of the curve, in page lengths. */
const CURL_DEPTH = 0.3;
const CURL_RADIUS = 0.07;
/** The fold runs diagonally: the free angle below comes forward first. */
const CURL_ALONG = 0.8;
const CURL_DOWN = 0.6;

/** A point of the page, with its height from the foot (in page lengths). */
export interface CurledPoint extends SheetPoint {
	up: number;
}

/**
 * Where a point goes if the bottom corner is curled: over the fold the paper turns around a cylinder. `null` if
 * that point does not move.
 */
export function curled(
	points: readonly SheetPoint[],
	column: number,
	up: number,
	{ angle, curl }: Hinge,
	length: number
): CurledPoint | null {
	const steps = points.length - 1;
	const along = column / steps;
	const beyond = along * CURL_ALONG - up * CURL_DOWN - (CURL_ALONG - curl * CURL_DEPTH);
	if (beyond <= 0) return null;
	const turn = beyond / CURL_RADIUS;
	const rolled = turn < Math.PI ? CURL_RADIUS * Math.sin(turn) : Math.PI * CURL_RADIUS - beyond;
	const raised = turn < Math.PI ? CURL_RADIUS * (1 - Math.cos(turn)) : 2 * CURL_RADIUS;
	const back = beyond - rolled;
	const place = Math.max(0, Math.min(steps, (along - back * CURL_ALONG) * steps));
	const before = Math.min(steps - 1, Math.floor(place));
	const [a, b] = [points[before], points[before + 1]];
	if (!a || !b) return null;
	const t = place - before;
	const tangent = Math.atan2(b.out - a.out, b.back - a.back);
	// Towards who reads: to the right is in front of the sheet, to the left is behind.
	const side = angle > Math.PI / 2 ? -1 : 1;
	const lift = raised * length * side;
	return {
		out: a.out + (b.out - a.out) * t + Math.cos(tangent) * lift,
		back: a.back + (b.back - a.back) * t - Math.sin(tangent) * lift,
		up: up + back * CURL_DOWN
	};
}
