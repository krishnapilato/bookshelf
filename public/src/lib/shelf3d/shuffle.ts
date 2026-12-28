/**
 * When the shelf contents change, removed books lift out, retained books slide past their neighbors, and new
 * books drop into place. See shuffle.test.ts for the motion tests.
 */
import { altitude, CONTACT, delayOf, DROP_MS } from '#lib/motion/drop.ts';
import type { BookPose } from './engine.ts';

export type Move =
	| { kind: 'rise'; start: number; ms: number; spin: number }
	| { kind: 'glide'; start: number; ms: number; from: From }
	| { kind: 'drop'; start: number; ms: number; from: From | null; landed: boolean };

/** From where: who was already on the move does not jump, resumes from there. */
export type From = Pick<BookPose, 'x' | 'y' | 'z' | 'tilt' | 'roll'>;

/** Where he is now, and what happened right now. */
export interface Moved {
	pose: BookPose;
	/** Ha finito di muoversi. */
	done: boolean;
	/** He just touched the shelf: how strong, 0–1. Zero otherwise. */
	hit: number;
}

const RISE_MS = 560;
const RISE_STEP_MS = 16;
const MAX_RISE_MS = 260;
const GLIDE_MS = 720;
const GLIDE_STEP_MS = 9;

/** Those who leave when the first are already lifted; those who arrive, when the place is opened. */
const GLIDE_AFTER_MS = 150;
const DROP_AFTER_MS = 330;
/** From how high it falls, in book heights: even its shadow, lower, begins out of sight. */
const ABOVE = 1.15;

const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));
const easeInOut = (t: number): number => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/** From 1, a thin book, to 0, a thick one. */
const lightness = ({ thickness, height }: BookPose): number => clamp01(1.3 - (thickness / height) * 7);

/** A thick book takes longer to lift and to slide; a thin one is off at once. */
const pace = (pose: BookPose): number => 1.2 - 0.4 * lightness(pose);

/** A book at a time, but everyone together never lasts too long. */
const turn = (index: number, count: number, step: number, most: number): number =>
	index * Math.min(step, most / Math.max(1, count));

export function rise(now: number, index: number, count: number, spin: number): Move {
	return { kind: 'rise', start: now + turn(index, count, RISE_STEP_MS, MAX_RISE_MS), ms: RISE_MS, spin };
}

export function glide(now: number, index: number, from: From, toX: number, leaving: boolean): Move {
	const far = Math.min(340, Math.abs(toX - from.x) * 0.28);
	const start = now + (leaving ? GLIDE_AFTER_MS : 0) + index * GLIDE_STEP_MS;
	return { kind: 'glide', start, ms: GLIDE_MS + far, from };
}

/** `first`: the shelf was empty, no one has to make room. */
export function drop(now: number, index: number, count: number, first: boolean): Move {
	const start = now + (first ? 60 : DROP_AFTER_MS) + delayOf(index, count);
	return { kind: 'drop', start, ms: DROP_MS, from: null, landed: false };
}

/** It was half air, and now it serves again: it falls from there. */
export function fall(now: number, from: From): Move {
	return { kind: 'drop', start: now, ms: DROP_MS, from, landed: false };
}

function risen(move: Extract<Move, { kind: 'rise' }>, pose: BookPose, t: number): Moved {
	// First he gives off slowly, as pulled; then he leaves.
	const light = lightness(pose);
	const up = t ** (3.2 - light);
	const loose = Math.sin(Math.PI * Math.min(1, t * 1.4));
	return {
		done: t >= 1,
		hit: 0,
		pose: {
			...pose,
			y: pose.y - (pose.y + pose.height) * up,
			z: pose.z + 70 * Math.min(1, t * 2.4),
			tilt: Math.max(pose.tilt * (1 - t), 0.45 * loose),
			roll: pose.roll + move.spin * up * (0.6 + 0.9 * light)
		}
	};
}

function glided(move: Extract<Move, { kind: 'glide' }>, pose: BookPose, t: number): Moved {
	if (t >= 1) return { done: true, hit: 0, pose };
	const way = easeInOut(t);
	const { from } = move;
	const distance = pose.x - from.x;
	/** How much remains of how he was before. */
	const rest = (1 - t) ** 3;
	const bow = Math.sin(Math.PI * t);
	const far = Math.min(1, Math.abs(distance) / 420);
	// He leans more than he goes further: he passes in front of those who move little.
	const speed = bow ** 2;
	// Thin, it hops and lags behind; thick, it slides low and almost straight.
	const loose = 0.6 + 0.8 * lightness(pose);
	return {
		done: false,
		hit: 0,
		pose: {
			...pose,
			x: from.x + distance * way,
			y: pose.y + (from.y - pose.y) * rest - bow * (8 + 34 * far) * loose,
			z: pose.z + (from.z - pose.z) * rest + bow * (26 + 150 * far),
			tilt: pose.tilt + from.tilt * rest + bow * 0.3 * far,
			// He thinks backwards than the bike, like a book pushed from the bottom.
			roll: pose.roll + from.roll * rest + Math.sign(distance) * speed * 0.16 * far * loose
		}
	};
}

function dropped(move: Extract<Move, { kind: 'drop' }>, pose: BookPose, t: number): Moved {
	const start = move.from ?? { x: pose.x, y: -pose.height * ABOVE, z: 46, tilt: 0.3, roll: 0 };
	const light = lightness(pose);
	const height = altitude(t, pose.thickness / pose.height);
	const air = t < CONTACT ? height : 0;
	const hit = move.landed || t < CONTACT ? 0 : 0.45 + 0.55 * (1 - light);
	if (hit) move.landed = true;
	return {
		done: t >= 1,
		hit,
		pose: {
			...pose,
			x: pose.x + (start.x - pose.x) * air,
			y: pose.y + (start.y - pose.y) * height,
			z: pose.z + (start.z - pose.z) * air,
			tilt: pose.tilt + (start.tilt - pose.tilt) * air,
			roll: pose.roll + (start.roll - pose.roll) * air
		}
	};
}

/** The current pose for a book whose resting pose is `pose`. */
export function moved(move: Move, pose: BookPose, now: number): Moved {
	const ms = move.kind === 'drop' ? move.ms : move.ms * pace(pose);
	const t = clamp01((now - move.start) / ms);
	if (move.kind === 'rise') return risen(move, pose, t);
	if (move.kind === 'glide') return glided(move, pose, t);
	return dropped(move, pose, t);
}
