<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { goto } from '$app/navigation';
	import { asset, resolve } from '$app/paths';
	import { page } from '$app/state';
	import { Debounced, watch } from 'runed';
	import { bookParams, queryText, writeCriteria, type Criteria } from '#lib/catalog/criteria.ts';
	import type { Filters } from '#lib/catalog/filters.ts';
	import { TEXT } from '#lib/text.ts';
	import type { OpenedBook } from '#lib/catalog/shelf.ts';
	import type { ViewFlight } from '#lib/motion/view-switch.ts';
	import { spineFor } from '#lib/catalog/spine.ts';
	import { CatalogController } from '#lib/catalog/controller.ts';
	import { nextPage } from '#lib/catalog/next-page.ts';
	import type { Book } from '#lib/catalog/types.ts';
	import SearchBar from '#lib/components/SearchBar.svelte';
	import FilterMenu from '#lib/components/FilterMenu.svelte';
	import Shelf from '#lib/components/Shelf.svelte';
	import BookList from '#lib/components/BookList.svelte';
	import { wakeOnTouch } from '#lib/motion/feel.ts';
	import { report } from '#lib/report.ts';
	import { css, daylight } from '#lib/shelf3d/daylight.ts';
	import ViewSwitch from '#lib/components/ViewSwitch.svelte';
	import BookModal from '#lib/components/BookModal.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	onMount(wakeOnTouch);
	onMount(() => {
		const { top: high, mid, bottom, from } = daylight();
		const { style } = document.documentElement;
		style.setProperty('--page-top', css(high));
		style.setProperty('--page-mid', css(mid));
		style.setProperty('--page-bottom', css(bottom));
		style.setProperty('--cast-x', `${String(-from[0] / from[2])}px`);
		style.setProperty('--cast-y', `${String(from[1] / from[2])}px`);
	});

	/** How many books prepare for the first flight: those that a wide screen shows. */
	const WARM_BOOKS = 60;

	let search = $state(untrack(() => data.criteria.query));
	let menuOpen = $state(false);
	let opened: OpenedBook | null = $state(null);
	/** The books that left the shelf: the one in hand, and what is coming back. */
	let away: string[] = $state([]);
	/** The books on the shelf: the page from the server plus the ones uploaded by scrolling. */
	let loaded: Book[] = $derived(data.books);
	const controller = $derived(
		new CatalogController(data.criteria, data.books, data.total, nextPage, data.offset)
	);
	let deferred: Criteria | null = null;
	let top: HTMLElement | undefined = $state();
	/** The two views can disassemble; on-screen there is only one. */
	let view:
		| {
				leave: () => Promise<void>;
				openById?: (id: string) => Promise<boolean>;
				bring?: (id: string) => Promise<OpenedBook | null>;
		  }
		| undefined = $state();
	let modal: { close: () => Promise<void> } | undefined = $state();
	/** The book of the link with which you have arrived: it opens once only, at ready shelf. */
	let linked = untrack(() => data.linked);
	let switching = $state(false);
	/** One click arrived in progress: it is worth, as soon as the books are laid. */
	let switchAgain = false;
	/** The stage of the passage between the two views. */
	let stage: HTMLCanvasElement | undefined = $state();
	/**
	 * At what point is the passage: with the books in flight the sight of arrival is empty and firm; then,
	 * landing, draws under them; finally it is she.
	 */
	let arrival: 'none' | 'flying' | 'landed' = $state('none');
	let shelfDrawn: (() => void) | undefined;

	let criteria = $derived(data.criteria);
	const list = $derived(criteria.view === 'list');
	const items = $derived(loaded.map((book) => ({ book, spine: spineFor(book) })));
	const resultText = $derived.by(() => {
		if (data.total === null) return loaded.length > 0 ? '' : TEXT.results.empty;
		if (data.total === 0) return TEXT.results.none;
		return TEXT.results.found(data.total, loaded.length, list);
	});

	/** Search and filters end in the URL; the server responds with the right shelf. */
	async function show(criteria: Criteria, shallow = false): Promise<void> {
		const params = writeCriteria(criteria).toString();
		await goto(params ? resolve(`/?${params}`) : resolve('/'), { replace: true, reset: false, shallow });
	}

	/** The flight of books from one view to another; null if you can't do it here (no WebGL, less movement). */
	async function prepareFlight(): Promise<ViewFlight | null> {
		if (prefersReducedMotion.current || !stage) return null;
		try {
			const { startViewSwitch } = await import('#lib/motion/view-switch.ts');
			return await startViewSwitch(stage, asset('models/book-shelf.glb'), items, list ? 'list' : 'shelf');
		} catch (error) {
			report('Animated view switch failed; using the basic transition', error);
			return null;
		}
	}

	/** Without flight, the view of the first one just goes down; with less movement, not even that. */
	function plainLeave(): Pick<ViewFlight, 'lift'> {
		return { lift: () => (prefersReducedMotion.current ? undefined : view?.leave()) ?? Promise.resolve() };
	}

	/** Shelves and lists are the same books: the already uploaded remain, and everyone goes to his place. */
	async function switchView(): Promise<void> {
		if (opened) return;
		if (switching) {
			switchAgain = !switchAgain;
			return;
		}
		switching = true;
		menuOpen = false;

		const flight = await prepareFlight();
		try {
			await (flight ?? plainLeave()).lift();
			const before = top?.getBoundingClientRect().top ?? 0;
			if (flight) arrival = 'flying';
			const target: Criteria = { ...criteria, view: list ? 'shelf' : 'list' };
			await show(target, true);
			criteria = target;
			await tick();
			glideFrom(before);
			if (flight) await landBooks(flight);
		} catch (error) {
			flight?.abort();
			throw error;
		} finally {
			arrival = 'none';
			switching = false;
		}
		await applyDeferred();
		if (switchAgain) {
			switchAgain = false;
			await switchView();
		}
	}

	// The shelf heats up his books by drawing them; in the list you do in the free moments, so the flight starts
	// immediately.
	$effect(() => {
		if (!list || prefersReducedMotion.current) return;
		const wanted = items.slice(0, WARM_BOOKS);
		let stop: (() => void) | undefined;
		let left = false;
		void import('#lib/shelf3d/engine.ts').then(
			({ warmWhenIdle }) => {
				if (!left) stop = warmWhenIdle(asset('models/book-shelf.glb'), wanted);
			},
			report.bind(null, 'Could not prepare book assets')
		);
		return () => {
			left = true;
			stop?.();
		};
	});

	async function landBooks(flight: ViewFlight): Promise<void> {
		await flight.land();
		if (!list) {
			// The 3D shelf is only ready now, under the already still books: during the flight it would take
			// off.
			const drawn = new Promise<void>((done) => {
				shelfDrawn = done;
				setTimeout(done, 2500);
			});
			arrival = 'landed';
			await drawn;
		}
		arrival = 'none';
		await tick();
		await flight.release();
	}

	/** The search bar goes to its new place slipping, without jumps. */
	function glideFrom(before: number): void {
		if (!top || prefersReducedMotion.current) return;
		const moved = before - top.getBoundingClientRect().top;
		if (moved === 0) return;
		top.animate([{ transform: `translateY(${String(moved)}px)` }, { transform: 'none' }], {
			duration: 1100,
			easing: 'cubic-bezier(.4,0,.2,1)'
		});
	}

	async function applyDeferred(): Promise<void> {
		if (!deferred) return;
		const pending = deferred;
		deferred = null;
		await show({ ...pending, view: criteria.view });
	}

	function update(criteria: Criteria): void {
		if (switching) deferred = criteria;
		else void show(criteria);
	}
	const typed = new Debounced(() => queryText(search), 260);
	watch(
		() => typed.current,
		(query) => {
			if (query !== data.criteria.query) update({ ...(deferred ?? criteria), query });
		},
		{ lazy: true }
	);

	async function loadMore(): Promise<void> {
		if (switching) return;
		const session = controller;
		try {
			const more = await session.more();
			if (controller === session && more.length) loaded = [...loaded, ...more];
		} catch (error) {
			report('Could not load the next page of books', error);
		}
	}

	/** The book opens, and the address says it: you share, and the button back closes it. */
	function openBook(book: OpenedBook): void {
		if (opened) return;
		opened = book;
		const id = book.book.id;
		void goto(resolve(`/?${bookParams(criteria, id)}`), { state: { book: id }, shallow: true });
	}

	// The back button removes the book from the history: the tab closes.
	let named = false;
	$effect(() => {
		const open = page.state.book !== undefined;
		if (named && !open) untrack(() => void modal?.close());
		named = open;
	});

	function openLinked(): void {
		const id = linked;
		linked = null;
		if (id === null) return;
		const params = writeCriteria(criteria).toString();
		void goto(params ? resolve(`/?${params}`) : resolve('/'), { state: {}, shallow: true, replace: true });
		// First you see the shelf, then the book comes out.
		setTimeout(() => void view?.openById?.(id), 2300);
	}

	async function neighbour(by: 1 | -1): Promise<OpenedBook | null> {
		const at = items.findIndex(({ book }) => book.id === opened?.book.id);
		const next = items[at + by];
		return (next && (await view?.bring?.(next.book.id))) ?? null;
	}

	/** Change the book in hand; in the history takes the place of the one before. */
	function passTo(next: OpenedBook): void {
		opened = next;
		const id = next.book.id;
		const address = resolve(`/?${bookParams(criteria, id)}`);
		void goto(address, { state: { book: id }, shallow: true, replace: true });
	}

	/** Redraw the returned book on the shelf as the flight canvas releases it. */
	async function comeBack(id: string, source: HTMLElement): Promise<void> {
		away = away.filter((other) => other !== id);
		await tick();
		source.dispatchEvent(new Event('dorso:book-return', { bubbles: true }));
	}

	async function closeBook(): Promise<void> {
		const source = opened?.source;
		opened = null;
		away = [];
		await tick();
		source?.focus({ preventScroll: true });
		// The canvas of the flight has just disappeared: redesign the shelf in the same paint, without waiting
		// for the rAF of the MutationObserver and leave an empty frame.
		source?.dispatchEvent(new Event('dorso:book-return', { bubbles: true }));
		// Closed from the tab, not from the button back: you return to the address before.
		if (page.state.book !== undefined) {
			named = false;
			history.back();
		}
	}
</script>

<svelte:head>
	<title>{TEXT.title}</title>
	<meta name="description" content={TEXT.description} />
</svelte:head>

<div class={['page', { list }]}>
	<main class={{ list, switching }}>
		<h1 class="sr-only">{TEXT.heading}</h1>

		<div class="top" bind:this={top}>
			<SearchBar bind:value={search} {resultText}>
				{#snippet filter()}
					<ViewSwitch {criteria} onswitch={() => void switchView()} />
					<FilterMenu
						filters={data.criteria.filters}
						bind:open={menuOpen}
						letters={data.letters}
						genres={data.genres}
						onchange={(filters: Filters) => {
							update({ ...criteria, query: queryText(search), filters });
						}}
					/>
				{/snippet}
			</SearchBar>
		</div>

		{#if list}
			<BookList
				bind:this={view}
				{items}
				byLetter={data.criteria.query === ''}
				genre={data.criteria.filters.genre}
				locked={switching}
				arriving={arrival !== 'none'}
				onneedmore={() => void loadMore()}
			/>
		{:else}
			<Shelf
				bind:this={view}
				{items}
				arriving={arrival !== 'none'}
				flat={arrival === 'flying'}
				ondrawn={() => {
					shelfDrawn?.();
					openLinked();
				}}
				{away}
				locked={opened !== null || menuOpen || switching}
				onopen={openBook}
				onneedmore={() => void loadMore()}
			/>
		{/if}
	</main>
</div>

<canvas class="stage" bind:this={stage} aria-hidden="true"></canvas>

{#if opened}
	<BookModal
		bind:this={modal}
		{opened}
		ontakeoff={() => {
			if (opened) away = [...away, opened.book.id];
		}}
		onclosed={() => void closeBook()}
		{neighbour}
		onpass={passTo}
		onreturned={(id: string, source: HTMLElement) => void comeBack(id, source)}
	/>
{/if}

<style>
	.page {
		/* The air above the search, and below the list. */
		--edge: clamp(12px, 4svh, 64px);

		display: flex;
		flex-direction: column;
		box-sizing: border-box;
		height: 100dvh;
		padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom)
			env(safe-area-inset-left);
		overflow: hidden;
		font-family: var(--md-font);
		font-size: calc(18px * var(--ui-scale));
		line-height: 1.5;
		color: var(--md-on-surface);
		background: linear-gradient(170deg, var(--page-top) 0%, var(--page-mid) 43%, var(--page-bottom) 100%);
	}

	.page.list {
		padding-bottom: calc(env(safe-area-inset-bottom) + var(--edge));
	}

	main {
		display: flex;
		flex: 1 1 auto;
		flex-direction: column;
		justify-content: center;
		min-height: 0;
		padding: var(--edge) 0 0;
	}

	/* Above all, transparent to the clicks; it is only seen while the books pass from one view to another. */
	.stage {
		position: fixed;
		inset: 0;
		z-index: 5;
		width: 100%;
		height: 100%;
		pointer-events: none;
		visibility: hidden;
		mask-image: linear-gradient(
			90deg,
			transparent var(--cut, 0),
			#000 var(--cut, 0),
			#000 calc(100% - var(--cut, 0px)),
			transparent calc(100% - var(--cut, 0px))
		);
	}

	/* The filter menu opens above the shelf. */
	.top {
		position: relative;
		z-index: 10;
	}

	main.switching :global(.scroller) {
		pointer-events: none;
		overflow: hidden;
	}

	main.list {
		justify-content: flex-start;
	}

	/* Horizontal phone: search at the top, and the shelf takes everything else. */
	@media (height <= 500px) {
		.page {
			--edge: 8px;
		}

		main {
			justify-content: flex-start;
		}
	}
</style>
