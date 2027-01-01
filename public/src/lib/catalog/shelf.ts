import { watch } from 'runed';
import type { Spine } from './spine.ts';
import type { Book } from './types.ts';

export interface ShelfItem {
	book: Book;
	spine: Spine;
}

/** The label above the book. */
export interface CaptionOf {
	x: number;
	book: Book;
	visible: boolean;
}

/** The book chosen on the shelf, with what it serves fashionable to make it fly. */
export interface OpenedBook {
	book: Book;
	spine: Spine;
	source: HTMLElement;
	shelfFontSize: number;
	/** The shelf is in 3D: the flight departs and falls back with the folded book to those who look. */
	shelf3d: boolean;
	/** At the click the book was already bent (hover or focus). */
	tilted: boolean;
}

/** Preserve scroll position when a new page extends the current results. */
export function watchBooks(
	items: () => ShelfItem[],
	changed: (previous: number | null, appended: boolean) => void
): void {
	watch(
		() => items().map(({ book }) => book.id),
		(ids, previous) => {
			const appended =
				previous !== undefined && previous.length > 0 && previous.every((id, i) => ids[i] === id);
			changed(previous?.length ?? null, appended);
		}
	);
}
