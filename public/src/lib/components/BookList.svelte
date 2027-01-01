<!-- The same books of the shelf in a card index: under each letter the spine, title and author, year to right. -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { watchBooks } from '#lib/catalog/shelf.ts';
	import { useEventListener } from 'runed';
	import { ALL } from '#lib/catalog/filters.ts';
	import { sectionsOf } from '#lib/catalog/format.ts';
	import { spineOf } from '#lib/motion/shelf-dom.ts';
	import type { OpenedBook, ShelfItem } from '#lib/catalog/shelf.ts';
	import { leaveInTurn, visibleIn } from '#lib/motion/leave.ts';
	import { restOnRows, smoothScroll } from '#lib/motion/smooth-scroll.ts';
	import { StandingBooks } from '#lib/motion/standing-books.ts';
	import { TEXT } from '#lib/text.ts';
	import Book from './Book.svelte';
	import Footer from './Footer.svelte';

	interface Props {
		items: ShelfItem[];
		/** The books are in the order of the shelf: with a search they are by relevance, and letters would lie. */
		byLetter: boolean;
		/** The genre of the filter, or `ALL`. */
		genre: string;
		/** The books are coming in flight: the rows are there but they are not seen, they open them each coming. */
		arriving: boolean;
		/** The books are leaving: the list stands still. */
		locked: boolean;
		/** The list is almost finished: it is time to upload other books. */
		onneedmore: () => void;
		away: string[];
		onopen: (item: ShelfItem) => Promise<void>;
	}

	let { items, byLetter, genre, arriving, locked, away, onopen, onneedmore }: Props = $props();

	const sections = $derived(
		byLetter || !items.length ? sectionsOf(items) : [{ letter: '', start: 0, items }]
	);

	let scroller: HTMLElement | undefined = $state();
	const standing = $derived(scroller && new StandingBooks(scroller));
	$effect(() => {
		const books = standing;
		return () => books?.destroy();
	});
	$effect(() => {
		if (locked) standing?.rest();
	});

	const stand = (width: number) => (row: HTMLElement) => {
		const book = row.querySelector<HTMLElement>('[data-spine]');
		return book ? standing?.stand(row, book, width) : undefined;
	};

	// The miniature is the flight origin. Its enclosing button receives focus on return.
	export function bring(item: ShelfItem): OpenedBook | null {
		const source = spineOf(item.book.id);
		if (!source) return null;
		source.closest('button')?.scrollIntoView({ block: 'nearest' });
		return {
			...item,
			source,
			shelfFontSize: parseFloat(getComputedStyle(source).fontSize),
			shelf3d: true,
			tilted: false
		};
	}

	const LOAD_AHEAD_PX = 600;
	const ENTERING = 12;
	/** Born during a passage: the rows open themselves, without the entrance of the first loading. */
	const landed = untrack(() => arriving);
	let sheet: HTMLElement | undefined = $state();

	$effect(() => {
		if (!scroller || !sheet || locked) return;
		const glide = smoothScroll(scroller, sheet);
		const release = restOnRows(glide, scroller);
		return () => {
			release();
			glide.destroy();
		};
	});

	/** Towards the shelf the rows go one after the other, from above. */
	export async function leave(): Promise<void> {
		if (!scroller) return;
		const rows = visibleIn(scroller, scroller.querySelectorAll('h2, li'));
		await leaveInTurn(rows, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(-24px)' }], 300, 180);
	}

	function loadMoreIfNearEnd(): void {
		if (!scroller) return;
		const remaining = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
		if (remaining < LOAD_AHEAD_PX) onneedmore();
	}

	watchBooks(
		() => items,
		(previous, appended) => {
			if (previous !== null && !appended) scroller?.scrollTo({ top: 0 });
			loadMoreIfNearEnd();
		}
	);

	useEventListener(() => scroller, 'scroll', loadMoreIfNearEnd, { passive: true });
</script>

<section class="list" aria-label={TEXT.list}>
	<!-- Keep the scroll region keyboard-accessible independently of its rows. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div
		class="scroller"
		data-part="list"
		role="group"
		aria-label={TEXT.books}
		tabindex="0"
		bind:this={scroller}
	>
		<div class={{ arriving }} bind:this={sheet}>
			{#each sections as { letter, start, items: books } (books[0]?.book.id)}
				<section>
					<h2 data-part="heading" aria-label={letter ? TEXT.filters.surnamesIn(letter) : undefined}>
						<span class="letter">{letter || TEXT.results.heading}</span>
						{#if genre !== ALL}<span class="genre">{genre}</span>{/if}
					</h2>
					<ul>
						{#each books as item, at (item.book.id)}
							<!-- The first go up one after the other; those loaded flowing are already in place. -->
							<li
								data-part="row"
								class={{ enter: !landed && start + at < ENTERING }}
								style:--i={start + at}
								{@attach stand(item.spine.width)}
							>
								<button type="button" aria-haspopup="dialog" onclick={() => void onopen(item)}>
									<span class={['place', { away: away.includes(item.book.id) }]} aria-hidden="true">
										<Book book={item.book} spine={item.spine} class="mini" data-spine={item.book.id} />
									</span>
									<span class="text">
										<span class="title">{item.book.title}</span>
										<span class="author">{item.book.author}</span>
									</span>
									{#if item.book.year}<span class="year">{item.book.year}</span>{/if}
								</button>
							</li>
						{/each}
					</ul>
				</section>
			{/each}
		</div>
	</div>
	<!-- Only one, still on the strip at the top: the letters change beside it. -->
	{#if items.length}
		<div class={['signature', { arriving }]} data-part="heading"><Footer /></div>
	{:else}
		<!-- The search live region already announces the result. -->
		<p class="empty" aria-hidden="true">{TEXT.results.none}</p>
	{/if}
</section>

<style>
	.list {
		--side: 24px;

		position: relative;
		display: flex;
		flex: 1;
		box-sizing: border-box;
		width: 100%;
		max-width: 920px;
		min-height: 0;
		margin: 8px auto 0;
		padding: 0 var(--side);
	}

	/* One sheet of warm paper, lit from where the sun is: the rows are lines on it, not cards. */
	.list::before {
		position: absolute;
		inset: 0 var(--side);
		content: '';
		border-radius: 4px;
		background:
			radial-gradient(120% 90% at calc(50% - var(--cast-x) * 400) 0, #fff, rgb(36 22 10 / 9%)), #fbfaf7;
		box-shadow:
			0 0 2px rgb(36 22 10 / 40%),
			calc(var(--cast-x) * 24) calc(var(--cast-y) * 16) 36px -8px rgb(36 22 10 / 42%);
		animation: appear 900ms ease-out;
	}

	.empty {
		position: absolute;
		inset: 0 var(--side);
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 12px;
		margin: 0;
		color: #57442f;
		font: 400 20px/1.3 var(--title-font);
		pointer-events: none;
		animation: appear 360ms ease-out;
	}

	.empty::before {
		content: '';
		width: 52px;
		height: 52px;
		background: currentcolor;
		opacity: 0.72;
		mask: url('./icons/search-off-rounded.svg?no-inline') center / contain no-repeat;
	}

	.scroller {
		--line: rgb(70 55 38 / 13%);

		flex: 1;
		min-height: 0;
		overflow: hidden auto;
		overscroll-behavior-y: contain;
		position: relative;

		/* Below the last book the same air as above the first. */
		padding-bottom: 20px;
	}

	@keyframes appear {
		from {
			opacity: 0;
		}
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	/* The letter stays in sight as long as its books pass, on an edge of oak. */
	h2 {
		position: sticky;
		top: 0;
		z-index: 1;
		display: flex;
		gap: 16px;
		align-items: baseline;
		margin: 0;
		padding: 8px 250px 6px 56px;
		border-bottom: 1px solid var(--line);
		font: 400 calc(22px * var(--ui-scale)) / 1.3 var(--title-font);
		color: #57442f;
		background: linear-gradient(#f9f7f3, #efebe3);
		box-shadow:
			inset 0 1px #fff,
			0 3px 6px -3px rgb(36 22 10 / 26%);
	}

	/* Stuck at the top it is above the books that pass, and leaves its shadow on them. */
	h2::before {
		position: absolute;
		inset: 100% 0 auto;
		height: 12px;
		content: '';
		background: linear-gradient(rgb(36 22 10 / 26%), transparent);
		opacity: 0;
		transition: opacity 500ms;
	}

	h2::after {
		position: absolute;
		inset: auto 0 -1px;
		height: 2px;
		content: '';
		background: #b89b76;
		transition: clip-path 700ms var(--md-ease-effects);
	}

	.letter {
		transform-origin: 0 80%;
		transition: scale var(--md-duration-spatial) var(--md-spring-spatial);
	}

	/*
	 * Waiting for its turn a letter has only a short thread; when it takes the top it grows, and the oak runs across
	 * the sheet. Browsers that cannot tell keep the whole edge, still.
	 */
	@supports (container-type: scroll-state) {
		h2 {
			container-type: scroll-state;
		}

		h2::after {
			clip-path: inset(0 calc(100% - 96px) 0 0);
		}

		@container scroll-state(stuck: top) {
			h2::after {
				clip-path: inset(0);
			}

			h2::before {
				opacity: 1;
			}

			.letter {
				scale: 1.22;
			}
		}
	}

	.signature {
		position: absolute;
		top: 4px;
		right: calc(var(--side) + 22px);
		z-index: 2;
	}

	h2,
	.signature {
		transition: opacity 500ms;
		animation: appear 900ms ease-out;
	}

	.arriving h2,
	.signature.arriving {
		opacity: 0;
	}

	.genre {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font: 500 calc(15px * var(--ui-scale)) / 1.3 var(--md-font);
	}

	button {
		width: 100%;
		cursor: pointer;
		text-align: left;
		border: 0;
		background: transparent;
		transition: background-color 180ms;
		outline-offset: -3px;
		scroll-margin-top: 46px;
		display: flex;
		gap: 24px;
		align-items: center;
		min-height: 92px;
		box-sizing: border-box;
		padding: 10px 28px 10px 16px;
		border-bottom: 1px solid var(--line);

		/* The far edge of the crease takes the light. */
		box-shadow: 0 1px rgb(255 255 255 / 55%);
	}

	.arriving li {
		visibility: hidden;
	}

	/* Fixed Width Place: The titles remain aligned even if the girdles have different thicknesses. */
	.place {
		position: relative;
		display: grid;
		flex: none;
		align-self: end;
		place-items: end center;
		width: 16px;
		margin-bottom: -10px;
		font-size: 2.4px;

		/* The line is the shelf: no shadow goes below it. */
		clip-path: inset(-24px -40px 0);
	}

	/* Where the book touches the line. */
	.place::before {
		position: absolute;
		inset: auto -5px -3px;
		height: 6px;
		content: '';
		background: radial-gradient(closest-side, rgb(36 22 10 / 80%), transparent);
		translate: calc(var(--cast-x) * 2);
		transition: opacity 400ms;
	}

	.place.away,
	.arriving .place::before {
		opacity: 0;
	}

	/*
	 * The weave of the cloth on a round spine: the gloss is on the side of the light, and the shadow falls on the
	 * paper from the other, first sharp and then soft.
	 */
	.place :global(.mini) {
		translate: 0 calc(-4px * var(--lift, 0));
		overflow: hidden;
		border-radius: 1px;
		box-shadow:
			inset 0 1px rgb(255 255 255 / 28%),
			inset 0 -1px rgb(36 22 10 / 26%),
			calc(var(--cast-x) * 3) calc(var(--cast-y) * 2) 3px rgb(36 22 10 / 50%),
			calc(var(--cast-x) * 16) calc(var(--cast-y) * 8) 12px rgb(36 22 10 / 42%);
		transition: box-shadow 400ms;
		background-image:
			repeating-linear-gradient(0deg, rgb(255 255 255 / 7%) 0 1px, transparent 1px 2px),
			repeating-linear-gradient(90deg, rgb(0 0 0 / 5%) 0 1px, transparent 1px 2px),
			radial-gradient(
				90% 200% at calc(50% - var(--cast-x) * 5),
				rgb(255 255 255 / 34%),
				transparent 45%,
				rgb(0 0 0 / 46%)
			);
	}

	/* The edge catches the window as the spine lifts off the paper. */
	.place :global(.mini)::after {
		position: absolute;
		inset: 0;
		content: '';
		opacity: calc(0.35 * var(--lift, 0));
		background: linear-gradient(105deg, transparent 20%, #fff5da 46%, transparent 65%);
	}

	.arriving .place :global(.mini) {
		box-shadow: none;
	}

	/* To this magnitude the writings would be unreadable: the band and the thread remain, as on the shelf. */
	.place :global(.mini :is(.title, .author)) {
		display: none;
	}

	.place :global(.mini .rule) {
		width: 1px;
		margin-left: auto;
	}

	.text {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.title {
		font-family: var(--title-font);
		font-size: calc(20px * var(--ui-scale));
		line-height: 1.3;
		overflow-wrap: anywhere;
	}

	.author,
	.year {
		font-size: calc(16px * var(--ui-scale));
		color: var(--md-on-surface-variant);
	}

	.year {
		flex: none;
		font-variant-numeric: tabular-nums;
	}

	@media (width <= 560px) {
		.list {
			--side: 8px;
		}

		button {
			gap: 16px;
			padding-right: 16px;
		}

		h2 {
			padding: 8px 225px 6px 48px;
		}

		.signature {
			right: 14px;
		}
	}

	.author {
		overflow-wrap: anywhere;
	}

	@media (width <= 440px) {
		.list {
			flex-direction: column;
		}

		h2 {
			padding-inline: 48px 16px;
		}

		.signature {
			position: relative;
			inset: auto;
		}
	}

	button:is(:focus-visible, :active) {
		background-color: rgb(120 95 62 / 9%);
	}

	@media (hover: hover) {
		button:hover {
			background-color: rgb(120 95 62 / 6%);
		}
	}
</style>
