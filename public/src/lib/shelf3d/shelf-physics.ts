/**
 * As the standing books move: they rest in the vacuum left by a neighbor, and wave when the shelf flows. Only
 * accounts, tried in shelf-physics.test.ts. A positive angle hangs on the left.
 */
import type { BookPose } from './engine.ts';

/** A damp spring that chases a corner. */
export interface Wobble {
	angle: number;
	speed: number;
}

/** How much of the vacuum you take who leans, and how much you follow those behind it. */
const LEAN_SHARE = 0.5;
const FOLLOWERS = [1, 0.4, 0.15];
/** Appoggiandosi bounce a little; putting it straight no, because the book is coming. */
const LEAN_PULL = 62;
const LEAN_DAMPING = 0.36;
const UPRIGHT_PULL = 24;
const UPRIGHT_DAMPING = 1;

/**
 * The scroll: how much the books think it decides the speed. Piano is just seen, running they feel pulled back,
 * and stopping they go beyond. Pixels to the second they hang almost everything, and how much.
 */
const SWAY_PACE = 3400;
const MAX_SWAY = 0.17;
const SWAY_PULL = 70;
const SWAY_DAMPING = 0.26;
/** The speed of the slide is at snaps: you look at its average. */
const SMOOTHING = 14;

const STILL = 0.0006;

/** One step of the spring; true as long as it moves. */
function settle(wobble: Wobble, goal: number, pull: number, damping: number, seconds: number): boolean {
	const steps = Math.max(1, Math.ceil(seconds / (1 / 120)));
	const dt = seconds / steps;
	for (let i = 0; i < steps; i++) {
		const force = (goal - wobble.angle) * pull - wobble.speed * 2 * Math.sqrt(pull) * damping;
		wobble.speed += force * dt;
		wobble.angle += wobble.speed * dt;
	}
	if (Math.abs(goal - wobble.angle) > STILL || Math.abs(wobble.speed) > STILL * 8) return true;
	wobble.angle = goal;
	wobble.speed = 0;
	return false;
}

/**
 * The angle at which a book stands at `places` places from the void: those on the left (negative) fall to the
 * right. One part is supported, the one from which the book came by pulling them: the others remain straight.
 */
export function leanGoal(places: number, gap: number, height: number): number {
	const share = places < 0 ? FOLLOWERS[-places - 1] : undefined;
	return share === undefined ? 0 : -(LEAN_SHARE * gap * share) / height;
}

/** One step of the support: `uprighting` if you put it straight because the neighbor returns. */
export function lean(wobble: Wobble, goal: number, uprighting: boolean, seconds: number): boolean {
	return uprighting
		? settle(wobble, goal, UPRIGHT_PULL, UPRIGHT_DAMPING, seconds)
		: settle(wobble, goal, LEAN_PULL, LEAN_DAMPING, seconds);
}

/** The scrolling shelf: the books stay back when they leave, move forward when they stop. */
export class Sway {
	private readonly wobble: Wobble = { angle: 0, speed: 0 };
	private last: number | null = null;
	private pace = 0;

	/** Damped scroll velocity in pixels per second. */
	get speed(): number {
		return this.pace;
	}

	get angle(): number {
		return this.wobble.angle;
	}

	/** `position` is scrolling in pixels. True until books wave. */
	step(position: number, seconds: number): boolean {
		const pace = this.last === null || seconds <= 0 ? 0 : (position - this.last) / seconds;
		this.last = position;
		if (seconds <= 0) return true;
		this.pace += (pace - this.pace) * (1 - Math.exp(-seconds * SMOOTHING));
		if (pace === 0 && Math.abs(this.pace) < 1) this.pace = 0;
		const goal = this.pace === 0 ? 0 : -MAX_SWAY * Math.tanh(this.pace / SWAY_PACE);
		const moving = settle(this.wobble, goal, SWAY_PULL, SWAY_DAMPING, seconds);
		return moving || this.pace !== 0;
	}
}

/** The book hangs on its edge below, on the side to which it falls: the foot remains on the shelf. */
export function tipped(pose: BookPose, angle: number): BookPose {
	if (angle === 0) return pose;
	const side = angle < 0 ? 1 : -1;
	const [x, y] = [(-side * pose.thickness) / 2, pose.height / 2];
	const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
	return {
		...pose,
		x: pose.x + x * cos - y * sin - x,
		y: pose.y - (x * sin + y * cos - y),
		roll: pose.roll + angle
	};
}
