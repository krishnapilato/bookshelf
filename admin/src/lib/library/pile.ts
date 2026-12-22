/**
 * L'elenco come nell'app (ui/library/Pile.kt): le schede stanno aperte tra due linee; quelle passate si infilano
 * dietro la prima, le prossime escono da sotto l'ultima. Qui solo i conti, in pixel.
 */
/** Alta così finché non si sa quanto è alta la finestra. */
export const ROW = 76;
/** Tra una riga e l'altra. */
export const GAP = 8;
/** Quanto sporge ogni scheda di una pila, e quante se ne vedono. */
const PEEK = 10;
const PASSED = 2;
const PEEKING = 3;
const SHRINK = 0.03;
/** Lo spazio che le pile chiedono sopra la prima scheda e sotto l'ultima, che ha anche la sua ombra. */
const ROOM_ABOVE = PEEK * PASSED + 4;
const ROOM_BELOW = PEEK * PEEKING + 12;
/** Righe pronte oltre il bordo dello schermo. */
const SPARE = PEEKING + 2;
/** Sotto questa altezza la barra scorre via con la pagina (TopBar.svelte), e lo spazio cambia di continuo. */
const LOW = 600;

/** Le due linee tra cui le schede stanno aperte, e quanto è alta una riga. */
export interface Frame {
	top: number;
	bottom: number;
	row: number;
}

/**
 * Le righe si allungano o si accorciano di poco, così tra le due linee ce ne sta sempre un numero intero. Il banner
 * di "Nuovo prestito", alto una riga, non le cambia: spinge giù la prima linea e l'ultima resta dov'è.
 */
export function frameOf(barBottom: number, height: number, banner = 0): Frame {
	const { top, bottom, row } = wholeRows(barBottom - banner, height);
	return { top: top + banner, bottom, row };
}

function wholeRows(barBottom: number, height: number): Frame {
	const top = Math.max(barBottom, 0) + ROOM_ABOVE;
	const bottom = height - ROOM_BELOW;
	const room = bottom - top + GAP;
	const count = Math.round(room / (ROW + GAP));
	if (height <= LOW || count < 2) return { top, bottom, row: ROW };
	const row = Math.floor(room / count) - GAP;
	return { top, bottom: top + count * (row + GAP) - GAP, row };
}

/** Quanto è dentro una pila: 0 aperta, negativo dietro la prima, positivo sotto l'ultima. */
export function pileDepth(y: number, { top, bottom, row }: Frame): number {
	// Dove non stanno nemmeno due righe non ci sono pile.
	if (bottom - top < 2 * row) return 0;
	if (y < top) return Math.max((y - top) / (row + GAP), -PASSED - 1);
	if (y + row > bottom) return Math.min((y + row - bottom) / (row + GAP), PEEKING + 1);
	return 0;
}

interface Placed {
	/** Di quanto spostarla da dove la mette l'elenco. */
	shift: number;
	scale: number;
	opacity: number;
	/** Quanta ombra fa, da 0 a 1: tutta quando sotto di lei si è infilata una vicina. */
	lift: number;
}

export function placeInPile(y: number, depth: number, { top, bottom, row }: Frame): Placed {
	const line = depth < 0 ? top : bottom - row;
	const last = depth < 0 ? PASSED : PEEKING;
	const near = Math.min(y - top, bottom - row - y);
	return {
		shift: depth === 0 ? 0 : line - y + PEEK * Math.min(Math.max(depth, -last), last),
		scale: 1 - SHRINK * Math.abs(depth),
		opacity: Math.min(1, last + 1 - Math.abs(depth)),
		lift: Math.min(Math.max(1 - near / (row + GAP), 0), 1)
	};
}

/** Di quanto scorrere perché nessuna scheda resti a metà sotto l'altra; 0 se l'elenco non è ancora alla linea. */
export function toSeat(start: number, { top, row }: Frame): number {
	const gone = top - start;
	const step = row + GAP;
	return gone <= 0 ? 0 : Math.round(gone / step) * step - gone;
}

/** Le righe da disegnare: `start` è dove comincia l'elenco sullo schermo, `step` da una riga alla successiva. */
export function visibleRows(
	start: number,
	height: number,
	total: number,
	step: number
): { first: number; last: number } {
	const first = Math.floor(-start / step) - SPARE;
	const last = Math.ceil((height - start) / step) + SPARE;
	return { first: Math.min(Math.max(first, 0), Math.max(total - 1, 0)), last: Math.min(last, total - 1) };
}
