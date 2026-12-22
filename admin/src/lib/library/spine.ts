/**
 * Il dorso di un libro, uguale a quello del sito (`public/src/lib/catalog/spine.ts`) e dell'app
 * (`data/SpineStyle.kt`): lo decide solo il libro, così è lo stesso ovunque lo si guardi.
 */
interface Spine {
	/** In trentesimi dell'altezza. */
	width: number;
	cloth: string;
	accent: string;
	band: boolean;
	rule: boolean;
}

/** Le dieci tele, nell'ordine del sito: [tela, filetto]. */
export const CLOTHS = [
	['#1e3a5f', '#c9a55a'],
	['#1f4d3a', '#c9a55a'],
	['#5e1f2b', '#c9a55a'],
	['#9a3b26', '#efe8d8'],
	['#4e5d6c', '#efe8d8'],
	['#2a2a2a', '#c9a55a'],
	['#c79a2e', '#1e3a5f'],
	['#a8bca1', '#1f4d3a'],
	['#cfdde8', '#1e3a5f'],
	['#efe8d8', '#9a3b26']
] as const;

/** FNV-1a. */
function hash(text: string): number {
	let h = 0x811c9dc5;
	for (const char of text) h = Math.imul(h ^ char.charCodeAt(0), 0x01000193);
	return h >>> 0;
}

/** mulberry32. */
function seededRandom(seed: number): () => number {
	let state = seed;
	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let t = Math.imul(state ^ (state >>> 15), 1 | state);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export function spineFor({ id, title }: { id: string; title: string }): Spine {
	const random = seededRandom(hash(id));
	const [cloth, accent] = CLOTHS[Math.floor(random() * CLOTHS.length)] ?? CLOTHS[0];
	const width = 2.9 + random() * 1.4 + (Math.min(title.length, 34) / 34) * 1.3;
	const variant = Math.floor(random() * 3);
	return { width: Math.round(width * 100) / 100, cloth, accent, band: variant === 1, rule: variant === 2 };
}
