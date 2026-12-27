/**
 * Girare il libro con la mano: segue il dito, e lasciato continua per inerzia finché l'aria e le dita non lo fermano.
 * Un libro pesante parte più piano e si ferma più tardi.
 */

/** Radianti. `yaw` gira attorno al dorso, `pitch` alza e abbassa la testa del libro. */
export interface Turn {
	yaw: number;
	pitch: number;
}

/** Di tre quarti: dorso a sinistra, copertina davanti, e un poco del taglio di testa. */
export const THREE_QUARTERS: Turn = { yaw: -0.72, pitch: 0.3 };
const MAX_PITCH = 0.85;
/** Radianti per pixel trascinato. */
const SENSITIVITY = 0.0085;
/** In quanti secondi un libro da mezzo chilo perde due terzi della velocità. */
const COASTING_S = 0.42;
/** Sotto questa velocità è fermo, rad/s. */
const STILL = 0.04;
const MAX_SPEED = 9;

const clamp = (n: number, limit: number) => Math.min(limit, Math.max(-limit, n));

export interface Spin {
	readonly turn: Turn;
	/** Trascinato di tanti pixel in tanti millisecondi. */
	drag: (dx: number, dy: number, ms: number) => void;
	/** Fermo in mano: lasciandolo da fermo non riparte. */
	hold: () => void;
	/** Lasciato: un passo dell'inerzia. Falso quando si è fermato. */
	coast: (ms: number) => boolean;
	reset: () => void;
}

/** L'angolo equivalente più vicino a zero: al rientro il libro prende la via più corta. */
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
			// La velocità è una media: un tremolio della mano all'ultimo istante non conta.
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
			// Integrale dello smorzamento, uguale a 60 e 120 Hz anche se si perde un fotogramma.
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
