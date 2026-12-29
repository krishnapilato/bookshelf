<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import type Lenis from 'lenis';
	import { useEventListener, watch } from 'runed';
	import type { CaptionOf, OpenedBook, ShelfItem } from '#lib/catalog/shelf.ts';
	import type { Book as BookData } from '#lib/catalog/types.ts';
	import { leaveInTurn, visibleIn } from '#lib/motion/leave.ts';
	import { smoothScroll } from '#lib/motion/smooth-scroll.ts';
	import { dropIn, nearestBook, places, rearrange } from '#lib/motion/shelf-moves.ts';
	import { NEARBY_PX } from '#lib/shelf3d/measures.ts';
	import { TEXT } from '#lib/text.ts';
	import Footer from './Footer.svelte';
	import Book from './Book.svelte';
	import Caption from './Caption.svelte';
	import Plank3D from './Plank3D.svelte';
	import Shelf3D from './Shelf3D.svelte';

	interface Props {
		items: ShelfItem[];
		/** The books are coming in flight: the shelf is in place, but empty. */
		arriving: boolean;
		/** During the flight the 3D layer waits. */
		flat: boolean;
		/** The 3D shelf has been designed. */
		ondrawn: () => void;
		/** The books left: on the shelf remains their empty place. */
		away: readonly string[];
		/** With modal or open menu the wheel and arrows do not move the shelf. */
		locked: boolean;
		onopen: (opened: OpenedBook) => void;
		/** The shelf is almost finished: it's time to upload other books. */
		onneedmore: () => void;
	}

	let { items, arriving, flat, ondrawn, away, locked, onopen, onneedmore }: Props = $props();

	/**
	 * After so much, the books have already shown themselves (CSS): making them disappear to make them fall
	 * would be worse.
	 */
	const LATE_MS = 2600;
	const CAPTION_HALF_WIDTH = 190;
	const LOAD_AHEAD_PX = 600;
	const buttons: Record<string, HTMLElement | undefined> = $state({});
	let scroller: HTMLElement | undefined = $state();
	let row: HTMLElement | undefined = $state();
	let plank: HTMLElement | undefined = $state();
	let caption: CaptionOf | null = $state(null);
	let rendered3d = $state(false);
	let plank3d = $state(false);
	let view = $state({ width: 0, height: 0 });
	let layer: { prepare: (item: ShelfItem) => void } | undefined = $state();
	let captionTimer: ReturnType<typeof setTimeout> | undefined;
	/** Born during a passage: the books arrive flying, they do not go up. */
	const landing = untrack(() => arriving);

	$effect(() => {
		// It appears where it will stay: if it moves, the books already in flight would seem to miss it.
		if (landing) plank?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 550, easing: 'ease-out' });
	});

	/** Where were the book spines before the books changed. */
	let before = new Map<string, number>();

	const entries = (list: ShelfItem[]): [string, HTMLElement | undefined][] =>
		list.map(({ book }) => [book.id, buttons[book.id]]);

	$effect.pre(() => {
		const next = items;
		before = untrack(() => places(entries(next)));
	});

	/**
	 * The books wait on the shelf, out of sight, that the 3D is ready; then they fall. If late they do not
	 * expect: they fall into CSS, and the 3D replaces them when it arrives.
	 */
	const WAIT_FOR_3D_MS = 1300;
	let waiting = $state(!landing);
	let drop: (() => void) | undefined;

	async function firstShow(): Promise<void> {
		const late = performance.now() > LATE_MS;
		if (prefersReducedMotion.current || late) {
			waiting = false;
			return;
		}
		await new Promise<void>((done) => {
			drop = done;
			setTimeout(done, WAIT_FOR_3D_MS);
		});
		await fall();
	}

	async function fall(): Promise<void> {
		waiting = false;
		await tick();
		// In 3D cadono loro.
		if (rendered3d || !scroller || prefersReducedMotion.current) return;
		scroller.dispatchEvent(new Event('dorso:moving', { bubbles: true }));
		await dropIn(
			items.flatMap(({ book }) => buttons[book.id] ?? []),
			scroller.getBoundingClientRect()
		);
	}

	/**
	 * The first time, or from the void, the books fall; those uploaded by scrolling there are already; a search
	 * moves them.
	 */
	async function showBooks(previous: number | null, appended: boolean): Promise<void> {
		if (previous === null) return firstShow();
		if (appended) return;
		const old = before;
		await tick();
		if (previous === 0) return fall();
		const view = scroller?.getBoundingClientRect();
		if (view && !rendered3d && !prefersReducedMotion.current) await rearrange(entries(items), old, view);
	}

	/** Towards the list the shelf goes down: the books fall one after the other and the shelf disappears. */
	export async function leave(): Promise<void> {
		if (!scroller || !plank) return;
		caption = null;
		const books = visibleIn(
			scroller,
			items.map(({ book }) => buttons[book.id]),
			// Even those just beyond the edge, which in 3D are placed in the shelf.
			NEARBY_PX
		);
		plank.dispatchEvent(new Event('dorso:moving', { bubbles: true }));
		await Promise.all([
			leaveInTurn(books, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(56px)' }], 330, 210),
			leaveInTurn([plank], [{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0 }], 540, 0)
		]);
	}

	function loadMoreIfNearEnd(): void {
		if (!scroller) return;
		// The focus can also slide overflow-y:hidden during the entry of books. We keep the support on the
		// shelf, without interfering with the horizontal scroll.
		if (scroller.scrollTop !== 0) scroller.scrollTop = 0;
		const remaining = scroller.scrollWidth - scroller.scrollLeft - scroller.clientWidth;
		if (remaining < LOAD_AHEAD_PX) onneedmore();
	}

	watch(
		() => items.map((item) => item.book.id),
		(ids, previous) => {
			const appended =
				previous !== undefined && previous.length > 0 && previous.every((id, i) => ids[i] === id);
			if (previous !== undefined && !appended) {
				glide?.reset();
				pauseCaption();
				scroller?.scrollTo({ left: 0 });
			}
			if (previous === undefined && landing) {
				loadMoreIfNearEnd();
				return;
			}
			void showBooks(previous?.length ?? null, appended).then(() => {
				loadMoreIfNearEnd();
			});
		}
	);

	useEventListener(
		() => scroller,
		'scroll',
		() => {
			pauseCaption();
			loadMoreIfNearEnd();
		},
		{ passive: true }
	);

	/**
	 * The book just returned from the tab: receives the focus for those who use the keyboard, but without label
	 * or fold until you return on or move.
	 */
	let returningId: string | null = $state(null);
	/**
	 * After reentry no book bends until the pointer really moves: closing the tab with a click, the pointer
	 * stays over a neighbor, which otherwise would scatter towards those who look at the landing.
	 */
	let settling = $state(false);

	function opening({ book, spine }: ShelfItem): OpenedBook | null {
		const source = buttons[book.id];
		if (!source || !scroller) return null;
		glide?.reset();
		scroller.scrollTop = 0;
		returningId = book.id;
		settling = true;
		clearTimeout(captionTimer);
		caption = null;
		return {
			book,
			spine,
			source,
			shelfFontSize: parseFloat(getComputedStyle(scroller).fontSize),
			shelf3d: rendered3d,
			tilted: rendered3d && source.matches(':hover, :focus-visible')
		};
	}

	function open(item: ShelfItem): void {
		const opened = opening(item);
		if (opened) onopen(opened);
	}

	/** Scroll a linked or neighboring book into view before picking it up. */
	export async function bring(id: string): Promise<OpenedBook | null> {
		const item = items.find(({ book }) => book.id === id);
		const button = buttons[id];
		if (!item || !button || !scroller) return null;
		const view = scroller.getBoundingClientRect();
		const rect = button.getBoundingClientRect();
		if (rect.left < view.left + rect.width || rect.right > view.right - rect.width) {
			scroller.scrollLeft += rect.left + rect.width / 2 - (view.left + view.width / 2);
			// Wait for the shelf to draw at the new scroll position.
			await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
		}
		return opening(item);
	}

	/** Open a book by catalog ID. */
	export async function openById(id: string): Promise<boolean> {
		const opened = await bring(id);
		if (opened) onopen(opened);
		return opened !== null;
	}

	/** Show a caption only after books stop scrolling past the pointer. */
	let scrolling: ReturnType<typeof setTimeout> | undefined;

	function pauseCaption(): void {
		clearTimeout(scrolling);
		if (caption?.visible) caption = { ...caption, visible: false };
		scrolling = setTimeout(() => {
			scrolling = undefined;
			// When scrolling stops, align the first book with the edge of the plank.
			if (scroller && !locked && !prefersReducedMotion.current)
				glide?.scrollTo(nearestBook(scroller, entries(items)));
			const under = items.find(({ book }) => buttons[book.id]?.matches(':hover, :focus-visible'));
			if (under && !settling) showCaption(under.book);
		}, 150);
	}

	function showCaption(book: BookData): void {
		clearTimeout(captionTimer);
		if (scrolling !== undefined) return;
		const button = buttons[book.id];
		if (!button || !row || !scroller) return;
		const rect = button.getBoundingClientRect();
		const center = rect.left + rect.width / 2 - row.getBoundingClientRect().left;
		const min = scroller.scrollLeft + CAPTION_HALF_WIDTH;
		const max = scroller.scrollLeft + scroller.clientWidth - CAPTION_HALF_WIDTH;
		caption = { x: Math.round(Math.max(min, Math.min(max, center))), book, visible: true };
	}

	function hideCaption(): void {
		clearTimeout(captionTimer);
		captionTimer = setTimeout(() => {
			if (caption) caption = { ...caption, visible: false };
		}, 140);
	}

	/** The wheel runs the shelf horizontally, from anywhere on the page. */
	let glide: Lenis | undefined;
	$effect(() => {
		if (!scroller || !row) return;
		const own = smoothScroll(scroller, row, {
			orientation: 'horizontal',
			eventsTarget: window,
			// The arrows have their own step, below.
			smoothKeyboard: false,
			enabled: () => !locked
		});
		glide = own;
		return () => {
			own.destroy();
			glide = undefined;
		};
	});
	// The books that take off are read where they are: the shelf must not still be gliding.
	$effect(() => {
		if (locked) glide?.reset();
	});
	$effect(() => () => {
		clearTimeout(scrolling);
		clearTimeout(captionTimer);
	});

	// The break ends at the first real movement after the return, wherever the pointer is: even between two
	// books or on the shelf.
	useEventListener(
		() => window,
		'pointermove',
		(event) => {
			if (!settling || away.length > 0 || (event.movementX === 0 && event.movementY === 0)) return;
			settling = false;
			returningId = null;
		}
	);

	function scrollWithArrows(event: KeyboardEvent): void {
		const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
		const typing = document.activeElement instanceof HTMLInputElement;
		if (!direction || locked || typing || !scroller || !glide) return;
		glide.scrollTo(glide.targetScroll + direction * scroller.clientWidth * 0.5);
	}
</script>

<svelte:window onkeydown={scrollWithArrows} />

<section
	class="shelf"
	data-part="shelf"
	aria-label={TEXT.shelf}
	bind:clientHeight={view.height}
	bind:clientWidth={view.width}
	style:--shelf-height={view.height}
	style:--shelf-view="{view.width}px"
>
	<div class="scroller" bind:this={scroller}>
		<div class="row" bind:this={row}>
			<Caption of={caption} hidden={away.length > 0} />

			<div class={['books', { 'in-3d': rendered3d, arriving, waiting }]} data-part="books">
				{#each items as { book, spine } (book.id)}
					<Book
						as="button"
						class={['on-shelf', { away: away.includes(book.id) }]}
						{book}
						{spine}
						bind:ref={buttons[book.id]}
						data-spine={book.id}
						data-returning={settling && !away.includes(book.id) ? '' : undefined}
						aria-label="{book.title}, {book.author}"
						onclick={() => {
							open({ book, spine });
						}}
						onpointerdown={() => layer?.prepare({ book, spine })}
						onmouseenter={() => {
							if (!settling) showCaption(book);
						}}
						onpointermove={(event: PointerEvent) => {
							if (!settling || (event.movementX === 0 && event.movementY === 0)) return;
							settling = false;
							returningId = null;
							showCaption(book);
						}}
						onfocus={() => {
							// Skip the hover effect when the dialog restores focus.
							if (settling && returningId === book.id) return;
							settling = false;
							returningId = null;
							showCaption(book);
						}}
						onmouseleave={hideCaption}
						onblur={hideCaption}
					/>
				{/each}
			</div>
		</div>
	</div>

	{#if !flat}
		<Shelf3D
			bind:this={layer}
			{items}
			{buttons}
			waiting={() => waiting}
			onready={() => {
				rendered3d = true;
				drop?.();
				ondrawn();
			}}
		/>
	{/if}

	<div class={['plank', { 'in-3d': plank3d }]} data-part="plank" bind:this={plank}>
		<Footer engraved carved={plank3d} />
		<Plank3D
			ondrawn={() => {
				plank3d = true;
			}}
		/>
		<div class="plank-top"></div>
		<div class="plank-front"></div>
		<div class="plank-shadow"></div>
	</div>
</section>

<style>
	.shelf {
		/* Space reserved below the 3D layer. */
		--plank-edge: 34px;
		--layer-height: calc(var(--shelf-height) - 34);

		position: relative;
		margin: clamp(0px, 3vh - 16px, 24px) auto 0;
		width: var(--shelf-width);
	}

	/* Above 3D canvas: buttons (transparents in 3D) receive clicks, hover and focus. */
	.scroller {
		position: relative;
		z-index: 2;
		overflow: auto hidden;
		scrollbar-width: none;
		mask-image: var(--shelf-cut);
		overscroll-behavior-x: contain;

		/* Spine dimensions use em units, so this font size sets the shelf scale. */
		font-size: var(--shelf-em);

		/* Leave room above the books for captions inside the clipping area. */
		padding: 112px 0 0;
	}

	.row {
		position: relative;
		width: max-content;
		min-width: 100%;
	}

	.books {
		position: relative;
		z-index: 1;
		display: flex;
		align-items: flex-end;
		width: max-content;

		/* Reserve the same shelf height when there are no books. */
		min-height: 30em;
		margin: 0 auto;

		/* Keep the first and last books inside the ends of the plank. */
		padding: 0 calc(var(--shelf-view) * 0.0172 + 11px);

		/* Raise the camera slightly to reveal the top and side of each book. */
		perspective: 900px;
		perspective-origin: 50% -90%;
	}

	/* Reveal the books after a timeout if the drop animation never starts. */
	@media (scripting: enabled) and (prefers-reduced-motion: no-preference) {
		.books.waiting :global(.on-shelf) {
			clip-path: inset(50%);
			animation: show-anyway 0s 2.6s forwards;
		}
	}

	@keyframes show-anyway {
		to {
			clip-path: none;
		}
	}

	.books.arriving {
		opacity: 0;
	}

	.books :global(.on-shelf) {
		--depth: 2.2em;

		flex: none;
		transform-style: preserve-3d;
		box-shadow: 0.2em 0 0.6em -0.25em rgb(40 25 10 / 22%);
		transition:
			transform 0.6s var(--md-ease-effects),
			box-shadow 0.6s var(--md-ease-effects),
			opacity 0.5s ease;
	}

	/* The top shows the page edges. The side shows the cover board. */
	.books :global(.on-shelf)::before {
		content: '';
		position: absolute;
		inset: 0 0 auto;
		height: var(--depth);
		background: repeating-linear-gradient(
			90deg,
			oklch(95% 0.012 85deg) 0 0.14em,
			oklch(86% 0.02 80deg) 0.14em 0.2em
		);
		transform: rotateX(-90deg);
		transform-origin: top;
	}

	.books :global(.on-shelf)::after {
		content: '';
		position: absolute;
		inset: 0 0 0 auto;
		width: var(--depth);
		background: color-mix(in oklch, var(--background) 72%, #000);
		transform: rotateY(-90deg);
		transform-origin: right;
	}

	.books :global(.on-shelf.away) {
		visibility: hidden;
	}

	.books :global(.on-shelf:is(:hover, :focus-visible):not([data-returning])) {
		transform: translateY(-1.4em) rotateY(14deg);
		box-shadow: 0.3em 1.2em 1.8em -0.8em rgb(40 25 10 / 30%);
	}

	/* The canvas draws the books and the buttons keep their focus outlines. */

	/* What's inside you don't see, and the browser doesn't fit it: opening and closing a book costs much less. */
	.books.in-3d :global(.on-shelf) {
		content-visibility: hidden;
		background: none;
		box-shadow: none;
	}

	.books.in-3d :global(.on-shelf:hover),
	.books.in-3d :global(.on-shelf:focus-visible) {
		transform: none;
		box-shadow: none;
	}

	.plank {
		position: relative;
		margin-top: -8px;
	}

	/*
	 * The oak table (blender/wood.py), painted: it can be seen until there is that in 3D. The image is the
	 * rounded table: here the top is its middle band, and the front is the bottom.
	 */
	.plank-top {
		height: 24px;
		background:
			linear-gradient(180deg, rgb(40 24 8 / 46%), rgb(40 24 8 / 14%) 40%, transparent),
			url('../shelf3d/wood/oak.webp') center 72% / 1716px 120px;
		clip-path: polygon(1.7% 0, 98.3% 0, 100% 100%, 0 100%);
	}

	.plank-front {
		height: 32px;
		border-radius: 1px 1px 3px 3px;
		background:
			linear-gradient(180deg, rgb(255 250 238 / 40%) 0 1px, transparent 4px 60%, rgb(45 28 12 / 26%)),
			url('../shelf3d/wood/oak.webp') center bottom / 1716px 250px;
	}

	.plank.in-3d > :is(.plank-top, .plank-front) {
		opacity: 0;
	}

	/* The shelf shadow is tight at the wall and softens below the plank. */
	.plank-shadow {
		height: 56px;
		margin: 0 1.2%;
		filter: blur(2px);
		mask-image: linear-gradient(90deg, transparent, #000 5% 95%, transparent);
		background:
			linear-gradient(180deg, rgb(28 39 51 / 24%), rgb(28 39 51 / 0%) 9px) no-repeat,
			radial-gradient(
				ellipse 50% 100% at 50% 0,
				rgb(28 39 51 / 24%),
				rgb(28 39 51 / 7%) 46%,
				rgb(28 39 51 / 0%) 74%
			);
	}

	/* Reduce caption space on short screens to keep search in view. */
	@media (width <= 560px) and (height < 700px) {
		.shelf {
			--plank-edge: 0px;
			--layer-height: var(--shelf-height);
		}

		.scroller {
			padding-top: 32px;
		}

		.plank-shadow {
			height: 16px;
		}
	}

	/* Hide hover captions in landscape mode to give the books more vertical space. */
	@media (height <= 500px) {
		.shelf {
			--plank-edge: 0px;
			--layer-height: var(--shelf-height);
		}

		.scroller {
			padding-top: 20px;
		}

		.plank-shadow {
			height: 10px;
		}
	}

	/* Keep horizontal touch scrolling within the shelf. */
	@media (hover: none) {
		.scroller {
			touch-action: pan-x pinch-zoom;
		}
	}
</style>
