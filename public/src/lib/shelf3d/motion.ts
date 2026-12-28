/**
 * The accounts make them `physics/` in Rust (mass, air, inertia, fall) and write them in flight-table.json with
 * `npm run physics`: here we read the table, interpolating between thicknesses and distances.
 */
import { SPINE_HEIGHT } from '#lib/catalog/spine.ts';
import table from './flight-table.json';
import { BOOK_HEIGHT_M, KG_PER_METRE } from './measures.ts';

interface Row {
	duration: number;
	contact: number;
	impulse: number;
	progress: number[];
	swing: number[];
	drop: number[];
}

export interface Motion {
	/** Millisecondi. */
	duration: number;
	/** When he touches his place, in milliseconds. */
	contact: number;
	/** Quantity of motion to contact, kg·m/s: how much the shelf feels. */
	impulse: number;
	at: (ms: number) => { progress: number; swing: number; drop: number };
}

/** Find the two samples around `value` and the interpolation weight of the second. */
function between(steps: number[], value: number): { low: number; high: number; part: number } {
	const high = Math.min(
		Math.max(
			1,
			steps.findIndex((step) => step >= value)
		),
		steps.length - 1
	);
	const above = value >= (steps.at(-1) ?? 0) ? steps.length - 1 : high;
	const low = above - 1;
	const [a = 0, b = 1] = [steps[low], steps[above]];
	return { low, high: above, part: Math.min(1, Math.max(0, (value - a) / (b - a))) };
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** The value of a column in half between two instants; an empty column is always zero. */
function sample(column: number[], position: number): number {
	const before = Math.min(Math.floor(position), column.length - 1);
	if (before < 0) return 0;
	const a = column[before] ?? 0;
	return mix(a, column[before + 1] ?? a, position - before);
}

/** The true thickness of a back, in meters, from its proportions on the shelf. */
export function thicknessOf(spine: { width: number; height?: number }): number {
	return (spine.width / (spine.height ?? SPINE_HEIGHT)) * BOOK_HEIGHT_M;
}

/** Mass in kilograms at which the perceived weight saturates. */
const HEAVY_KG = 0.8;

/** How much you feel your weight: 0 thin, 1 often. */
export function heaviness(spine: { width: number }): number {
	return Math.min(1, (thicknessOf(spine) * KG_PER_METRE) / HEAVY_KG);
}

/** `spine`: thickness in meters. `distance`: road in meters. `dropped`: the hand leaves it on the shelf. */
export function motionFor(spine: number, distance: number, dropped: boolean): Motion {
	return read(dropped ? table.dropped : table.placed, spine, between(table.distances, distance));
}

const ONLY = { low: 0, high: 0, part: 0 };

/** Put a book between the neighbors: tighten it, then slow it down. */
export function pushIn(spine: number): Motion {
	return read(table.pushed, spine, ONLY);
}

function read(rows: Row[][], spine: number, d: ReturnType<typeof between>): Motion {
	const t = between(table.thicknesses, spine);
	const pick = (value: (row: Row) => number): number => {
		const cell = (i: number, j: number) => {
			const row = rows[i]?.[j];
			return row ? value(row) : 0;
		};
		return mix(
			mix(cell(t.low, d.low), cell(t.low, d.high), d.part),
			mix(cell(t.high, d.low), cell(t.high, d.high), d.part),
			t.part
		);
	};
	const duration = pick((row) => row.duration);
	return {
		duration,
		contact: duration * pick((row) => row.contact),
		impulse: pick((row) => row.impulse),
		at(ms) {
			const u = Math.min(1, Math.max(0, ms / duration));
			const value = (column: 'progress' | 'swing' | 'drop', scale: number) =>
				pick((row) => sample(row[column], u * (row[column].length - 1))) / scale;
			return { progress: value('progress', 1e3), swing: value('swing', 1e3), drop: value('drop', 1e5) };
		}
	};
}
