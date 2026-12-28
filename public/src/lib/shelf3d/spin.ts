/**
 * Turn the book with the hand: follow the finger, and let it continue for inertia until the air and fingers stop
 * it. A heavy book starts slower and stops later.
 */

/** Radiants. `yaw` spins around the book spine, `pitch` raises and lowers the head of the book. */
export interface Turn {
	yaw: number;
	pitch: number;
}

/** Three-quarters: left back, front cover, and a little bit of the head cut. */
export const THREE_QUARTERS: Turn = { yaw: -0.72, pitch: 0.3 };
const MAX_PITCH = 0.85;
/** Radiants for dragged pixels. */
const SENSITIVITY = 0.0085;
/** In how many seconds a book from half a kilo loses two-thirds of the speed. */
const COASTING_S = 0.42;
/** Under this speed is still, rad/s. */
const STILL = 0.04;
const MAX_SPEED = 9;

const clamp = (n: number, limit: number) => Math.min(limit, Math.max(-limit, n));

export interface Spin {
	readonly turn: Turn;
	/** Trascinato di tanti pixel in tanti millisecondi. */
	drag: (dx: number, dy: number, ms: number) => void;
	/** Hold it in hand: leaving it as a stop not to start. */
	hold: () => void;
	/** Leaving: a step of inertia. False when he stopped. */
	coast: (ms: number) => boolean;
	reset: () => void;
}

/** The equivalent angle closer to zero: on the return the book takes the shortest route. */
export function shortest(angle: number): number {
	const full = 2 * Math.PI;
	return angle - full * Math.round(angle / full);
}

export function createSpin(mass: number): Spin {
	let turn: Turn = { ...THREE_QUARTERS };
	let speed: Turn = { yaw: 0, pitch: 0 };
	const coasting = COASTING_S * Math.sqrt(mass / 0.5);
	return {
		get turn() {
			return turn;
		},
		drag(dx, dy, ms) {
			const yaw = dx * SENSITIVITY;
			const pitch = dy * SENSITIVITY;
			turn = { yaw: turn.yaw + yaw, pitch: clamp(turn.pitch + pitch, MAX_PITCH) };
			// Speed is an average: a trembling of the hand at the last moment does not count.
			const seconds = Math.max(ms, 8) / 1000;
			const keep = Math.exp(-seconds / 0.032);
			speed = {
				yaw: clamp(speed.yaw * keep + (yaw / seconds) * (1 - keep), MAX_SPEED),
				pitch: clamp(speed.pitch * keep + (pitch / seconds) * (1 - keep), MAX_SPEED)
			};
		},
		hold() {
			speed = { yaw: 0, pitch: 0 };
		},
		coast(ms) {
			// Integral of damping, equal to 60 and 120 Hz even if you lose a frame.
			const left = Math.exp(-Math.max(0, ms) / (1000 * coasting));
			const travel = coasting * (1 - left);
			turn = {
				yaw: turn.yaw + speed.yaw * travel,
				pitch: clamp(turn.pitch + speed.pitch * travel, MAX_PITCH)
			};
			speed = { yaw: speed.yaw * left, pitch: speed.pitch * left };
			return Math.hypot(speed.yaw, speed.pitch) > STILL;
		},
		reset() {
			turn = { ...THREE_QUARTERS };
			speed = { yaw: 0, pitch: 0 };
		}
	};
}
