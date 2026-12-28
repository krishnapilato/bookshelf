import track from '#lib/shelf3d/drop.json';
import { MODEL_THICKNESS } from '#lib/shelf3d/measures.ts';

export const DROP_MS = track.ms;
export const CONTACT = track.contact / (track.light.length - 1);

export function delayOf(index: number, count: number): number {
	return index * Math.min(32, 640 / Math.max(1, count));
}

/** Residual distance from the shelf, interpolated between the two Blender simulations. */
export function altitude(t: number, aspect: number): number {
	const frame = t * (track.light.length - 1);
	const i = Math.floor(frame);
	const weight = Math.max(0, Math.min(1, (aspect / MODEL_THICKNESS - 0.6) / 0.8));
	const at = (index: number) => (track.light[index] ?? 0) * (1 - weight) + (track.heavy[index] ?? 0) * weight;
	return at(i) + (at(i + 1) - at(i)) * (frame - i);
}

export function dropFrames(rect: DOMRect, distance: number): Keyframe[] {
	return track.light.map((_, i) => ({
		transform:
			'translateY(' +
			String(-distance * altitude(i / (track.light.length - 1), rect.width / rect.height)) +
			'px)'
	}));
}
