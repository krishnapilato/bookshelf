/** The age of a book is seen: the paper yellows and the coating is consumed where it is touched. */
import * as THREE from 'three';

/** After how many years a book is as old as it may seem. */
const OLD = 70;

/** 0 new, 1 very lived. No year, a middle-aged book. */
export function age(year: number | null, now = new Date().getFullYear()): number {
	if (year === null) return 0.3;
	return Math.min(1, Math.max(0, (now - year) / OLD));
}

/** From ivory white to strawberries: the old paper is warmer and just darker, never brown. */
export function ageTint(year: number | null): THREE.Color {
	const t = age(year);
	return new THREE.Color(1 - 0.03 * t, 1 - 0.08 * t, 1 - 0.22 * t);
}

/** Seeded randomness gives each book the same wear on every render. */
export function seeded(text: string): () => number {
	let state = 0x811c9dc5;
	for (const char of text) state = Math.imul(state ^ char.charCodeAt(0), 0x01000193);
	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let t = Math.imul(state ^ (state >>> 15), 1 | state);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
