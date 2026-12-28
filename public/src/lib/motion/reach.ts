/**
 * How many books serve on one side and on the other of the first one you see: only accounts, tested in
 * reach.test.ts.
 */
interface Room {
	/** Pixel to be filled after the first book, and before. */
	ahead: number;
	behind: number;
	/** Rows that the list can show. */
	rows: number;
}

/**
 * The first book and the one after the last. At the end of the shelf the space that advances fills with those
 * before.
 */
export function reachFrom(widths: readonly number[], lead: number, room: Room): [number, number] {
	let to = lead;
	let left = room.ahead;
	while (to < widths.length && (left > 0 || to - lead < room.rows)) left -= widths[to++] ?? 0;
	let from = lead;
	left = room.behind + Math.max(0, left);
	while (from > 0 && left > 0) left -= widths[--from] ?? 0;
	return [from, to];
}
