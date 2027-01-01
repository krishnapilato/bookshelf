/**
 * Shake the book closed: counts how sharply the hand changes speed, not how fast it goes. Turn it slowly does
 * not smuove anything; to draw the cover stays back and raises, and the book follows the hand with its weight.
 * Only accounts, tried in shake.test.ts.
 */
import type { Turn } from './spin.ts';

/** Under this acceleration (rad/s2) the cover does not notice anything; beyond, how much it takes. */
const CALM = 45;
const TAKES = 0.21;
/** On the other hand the stratton rebuttes it against the pages: it beats us. */
const BACK = 0.8;
/** The speed of the hand comes to snaps: you look at its average. */
const SMOOTHING = 45;
/** How much the book moves and tilts, for rad/s, and to the maximum. */
const DRIFT_PX = 2.7;
const MAX_DRIFT_PX = 62;
const ROLL = 0.011;
const MAX_ROLL = 0.2;
const PULL = 240;
const DAMPING = 0.4;

const clamp = (n: number, limit: number): number => Math.min(limit, Math.max(-limit, n));

/** Damped response to a change in grip. */
class Follower {
	at = 0;
	private speed = 0;

	impulse(speed: number): void {
		this.speed += speed;
	}

	step(goal: number, dt: number): void {
		const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
		for (let i = 0; i < steps; i++) {
			this.speed += ((goal - this.at) * PULL - this.speed * 2 * Math.sqrt(PULL) * DAMPING) * (dt / steps);
			this.at += this.speed * (dt / steps);
		}
	}

	still(room: number): boolean {
		if (Math.abs(this.at) > room || Math.abs(this.speed) > room * 8) return false;
		this.at = this.speed = 0;
		return true;
	}
}

export class Shake {
	private readonly across = new Follower();
	private readonly down = new Follower();
	private readonly tilt = new Follower();
	private last: Turn | null = null;
	private rate: Turn = { yaw: 0, pitch: 0 };

	/** The grip yields briefly as the book lands in the palm. */
	land(weight: number): void {
		this.down.impulse(80 + 90 * weight);
	}

	/** Moving in pixels, and how much you tilt. */
	get x(): number {
		return this.across.at;
	}

	get y(): number {
		return this.down.at;
	}

	get roll(): number {
		return this.tilt.at;
	}

	/**
	 * One step: `turn` is how the hand holds it now. Returns the push to the cover, rad/s: positive opens it,
	 * negative rebutta.
	 */
	step(turn: Turn, ms: number, reaction = 0): number {
		const dt = Math.min(0.05, ms / 1000);
		const before = this.last ?? turn;
		this.last = turn;
		if (dt <= 0) return 0;
		const keep = 1 - Math.exp(-dt * SMOOTHING);
		const yaw = this.rate.yaw + ((turn.yaw - before.yaw) / dt - this.rate.yaw) * keep;
		const pitch = this.rate.pitch + ((turn.pitch - before.pitch) / dt - this.rate.pitch) * keep;
		const jerk = (yaw - this.rate.yaw) / dt;
		const nod = Math.abs(pitch - this.rate.pitch) / dt;
		this.rate = { yaw, pitch };
		this.across.step(clamp(yaw * DRIFT_PX + reaction, MAX_DRIFT_PX), dt);
		this.down.step(clamp(pitch * DRIFT_PX, MAX_DRIFT_PX), dt);
		this.tilt.step(clamp(yaw * ROLL - reaction * 0.006, MAX_ROLL), dt);
		const felt = Math.max(0, Math.abs(jerk) + nod * 0.4 - CALM) * dt * TAKES;
		return jerk >= 0 ? felt : -felt * BACK;
	}

	/** True if the book is still moving with the hand. */
	get moving(): boolean {
		return ![this.across.still(0.25), this.down.still(0.25), this.tilt.still(0.0008)].every(Boolean);
	}

	/** Repeated on the other side: the jump is not a stratton. */
	forget(): void {
		this.last = null;
		this.rate = { yaw: 0, pitch: 0 };
	}
}
