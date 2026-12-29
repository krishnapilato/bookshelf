/**
 * The names are in `data-part` attributes in the components (Shelf, Shelf3D, BookList) and not in the classes:
 * changing a style does not break the flight.
 */
type Part = 'shelf' | 'layer' | 'books' | 'plank' | 'list' | 'row' | 'heading';

const parts = (name: Part): HTMLElement[] => [
	...document.querySelectorAll<HTMLElement>(`[data-part="${name}"]`)
];
const part = (name: Part): HTMLElement | null => parts(name)[0] ?? null;

/** the book spine of a book: the button on the shelf, or the thumbnail in the list. */
export const spineOf = (id: string): HTMLElement | null =>
	document.querySelector<HTMLElement>(`[data-spine="${CSS.escape(id)}"]`);

export const rowOf = (id: string): HTMLElement | null =>
	spineOf(id)?.closest<HTMLElement>('[data-part="row"]') ?? null;
export const allRows = (): HTMLElement[] => parts('row');
export const headings = (): HTMLElement[] => parts('heading');
export const list = (): HTMLElement | null => part('list');
export const listOf = (spine: HTMLElement): HTMLElement | null =>
	spine.closest<HTMLElement>('[data-part="list"]');
/** What flows around a back, in one or another view. */
export const scrollerOf = (spine: HTMLElement): HTMLElement | null => spine.closest<HTMLElement>('.scroller');

export const shelf = (): HTMLElement | null => part('shelf');
export const plank = (): HTMLElement | null => part('plank');
/** What draws books on the shelf: the 3D layer and the row of buttons. */
export const shelfDrawing = (): HTMLElement[] => [...parts('layer'), ...parts('books')];
/** Resolve the shelf's `--shelf-em` unit to pixels in either view. */
export function shelfEm(): number {
	const probe = document.createElement('div');
	probe.style.cssText = 'position:fixed;visibility:hidden;width:var(--shelf-em)';
	document.body.append(probe);
	const { width } = probe.getBoundingClientRect();
	probe.remove();
	return width;
}

/** Any back of the shelf: they all have the same height and the same base. */
export const anySpine = (): HTMLElement | null =>
	part('books')?.querySelector<HTMLElement>('[data-spine]') ?? null;
