<!-- It is an open native <dialog> with showModal(): trapped focus and rest of the inert page manages the browser. -->
<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { asset } from '$app/paths';
	import { useEventListener } from 'runed';
	import { prefersReducedMotion } from 'svelte/motion';
	import { innerHeight, innerWidth } from 'svelte/reactivity/window';
	import Close from '~icons/material-symbols/close-rounded';
	import { SPREADS, spreadText } from '#lib/catalog/pages.ts';
	import type { OpenedBook } from '#lib/catalog/shelf.ts';
	import { flyBack, flyIn, giveWay, openSheet, passShadow } from '#lib/motion/book-flight.ts';
	import { BookHand } from '#lib/motion/book-hand.svelte.ts';
	import { feel } from '#lib/motion/feel.ts';
	import type { Flight3D } from '#lib/shelf3d/held-book.ts';
	import { report } from '#lib/report.ts';
	import { TEXT } from '#lib/text.ts';
	import Book from './Book.svelte';

	interface Props {
		opened: OpenedBook;
		/** The book leaves the shelf: from here onwards he draws the flight. */
		ontakeoff: () => void;
		onclosed: () => void;
		/** The next book, already in sight on the shelf; null if there is no. */
		neighbour: (by: 1 | -1) => Promise<OpenedBook | null>;
		/** The next book takes the place of this. */
		onpass: (next: OpenedBook) => void;
		/** The first book came back among others. */
		onreturned: (id: string, source: HTMLElement) => void;
	}

	let { opened, ontakeoff, onclosed, neighbour, onpass, onreturned }: Props = $props();
	const { book, spine, source, shelfFontSize } = $derived(opened);

	const PAGES = SPREADS - 1;

	let contentWidth = $state(820);

	let dialog: HTMLDialogElement | undefined = $state();
	let backdrop: HTMLElement | undefined = $state();
	let slot: HTMLElement | undefined = $state();
	let flyer: HTMLElement | undefined = $state();
	let shadow: HTMLElement | undefined = $state();
	let flightCanvas: HTMLCanvasElement | undefined = $state();
	/** The 3D flight: there is only if the shelf is also in 3D. */
	let flight: Flight3D | null = $state(null);
	/** If the 3D flight does not depart, the HTML back flies. */
	let flight3dFailed = $state(false);

	let closing = false;
	/** The passage to the next book, and the books that are still coming back. */
	let passing: Promise<void> | null = null;
	const returning: Promise<void>[] = [];
	let mountGeneration = 0;

	/**
	 * Without 3D you can only see the book spine, lying down: fill the width, or half height if it is very
	 * often.
	 */
	const emSize = $derived(
		Math.min(Math.max(1, contentWidth) / spine.height, ((innerHeight.current ?? 800) * 0.5) / spine.width)
	);

	/**
	 * In 3D the book is in hand, of three quarters: as high as you can, without touching the edges however you
	 * turn it.
	 */
	const in3d = $derived(opened.shelf3d && !flight3dFailed);
	const bookHeight = $derived(
		Math.round(
			Math.min(
				(innerHeight.current ?? 800) * ((innerHeight.current ?? 800) <= 500 ? 0.55 : 0.64),
				contentWidth * 1.16
			)
		)
	);
	const place = $derived(
		in3d
			? { width: Math.round(bookHeight * 0.74), height: bookHeight }
			: { width: Math.round(spine.height * emSize), height: Math.round(spine.width * emSize) }
	);

	/** So high when it is open (pose.ts): the shadow is below it. */
	const openHeight = $derived(Math.min(bookHeight * 0.94, ((innerWidth.current ?? 1280) * 0.97) / 1.5));

	/** The pages turned, if the book is open. */
	let page: number | null = $state(null);
	/** The flight is over: the book is in hand. */
	let inHand = $state(false);

	const hand = new BookHand({
		flight: () => (inHand ? flight : null),
		middle: () => {
			const { left = 0, width = 0 } = slot?.getBoundingClientRect() ?? {};
			return left + width / 2;
		},
		onclose: () => void close(),
		onneighbour: (by) => void pass(by)
	});

	/** After the first reading we do not repeat the suggestion. */
	let readId = $state('');
	let openedId = $state('');
	function dismiss(): void {
		if (page !== null && flight && inHand) flight.shut();
		else void close();
	}

	$effect(() => {
		if (page !== null) {
			openedId = book.id;
			if (readId === book.id || prefersReducedMotion.current || !inHand) return;
			const id = book.id;
			const timer = setTimeout(() => {
				readId = id;
				flight?.hint();
			}, 2000);
			return () => {
				clearTimeout(timer);
			};
		}
		if (!inHand || openedId === book.id || prefersReducedMotion.current) return;
		const timer = setTimeout(() => flight?.hint(), 650);
		return () => {
			clearTimeout(timer);
		};
	});

	function toggle(): void {
		if (page === null) flight?.open();
		else flight?.shut();
	}

	const PASS_AFTER_MS = 180;

	/** Towards the next book, by keyboard. */
	const NEIGHBOURS: Record<string, 1 | -1> = { PageDown: 1, PageUp: -1 };

	const ARROWS: Record<string, readonly [number, number]> = {
		ArrowLeft: [-30, 0],
		ArrowRight: [30, 0],
		ArrowUp: [0, -24],
		ArrowDown: [0, 24]
	};

	/** The arrows turn the book, or the pages if it is open. Home puts it back three quarters, or closes it. */
	function turnWithKeys(event: KeyboardEvent): void {
		if (event.key === 'Escape') {
			// The browser lets `cancel` be refused only once: at the second Esc it would close the dialog by itself,
			// with the book still on its way back.
			event.preventDefault();
			dismiss();
			return;
		}
		const beside = NEIGHBOURS[event.key];
		if (beside && inHand) {
			event.preventDefault();
			void pass(beside);
			return;
		}
		const step = ARROWS[event.key];
		if (!flight || (!step && event.key !== 'Home')) return;
		event.preventDefault();
		if (page !== null) {
			if (!step) flight.shut();
			else if (step[0] !== 0) flight.turnPage(step[0] > 0 ? 1 : -1);
			return;
		}
		if (step) {
			flight.drag(step[0], step[1], 120);
			flight.hold();
		} else flight.reset();
	}

	function flightParts() {
		if (!slot || !flyer || !backdrop || !shadow) return null;
		return {
			source,
			slot,
			flyer,
			backdrop,
			shadow,
			scale: emSize / shelfFontSize,
			tilted: opened.tilted,
			flight
		};
	}

	/** The next book comes out as it comes in: the tab remains open. */
	function pass(by: 1 | -1): Promise<void> {
		passing ??= passTo(by).finally(() => {
			passing = null;
		});
		return passing;
	}

	async function passTo(by: 1 | -1): Promise<void> {
		if (closing || !inHand || !slot || !shadow) return;
		const next = await neighbour(by);
		if (!next) return;
		const leaving = flight;
		const from = { id: book.id, source };
		inHand = false;
		if (leaving) {
			await leaving.shutFully();
			const back = giveWay(leaving, from.source, slot).then(() => {
				onreturned(from.id, from.source);
			});
			returning.push(back);
			passShadow(shadow);
			// First you see him getting away, then the other one coming.
			await new Promise((done) => setTimeout(done, PASS_AFTER_MS));
		} else onreturned(from.id, from.source);
		page = null;
		onpass(next);
		await tick();
		await takeOff();
	}

	/** The book leaves the shelf and comes in hand. */
	async function takeOff(): Promise<void> {
		const generation = ++mountGeneration;
		const prepared = await prepareFlight();
		const parts = flightParts();
		if (generation !== mountGeneration || !parts) {
			prepared?.dispose();
			return;
		}
		flight = prepared;
		void flyIn({ ...parts, flight }).then(() => {
			inHand = generation === mountGeneration && !closing;
		});
		ontakeoff();
	}

	export async function close(): Promise<void> {
		if (closing) return;
		closing = true;
		inHand = false;
		await passing;
		const parts = flightParts();
		if (!parts) return;
		if (flight || !opened.shelf3d || flight3dFailed) await Promise.all([flyBack(parts), ...returning]);
		dialog?.close();
		onclosed();
	}

	async function prepareFlight(): Promise<Flight3D | null> {
		const canvas = flightCanvas;
		if (!opened.shelf3d || !canvas) return null;
		try {
			const { createFlight } = await import('#lib/shelf3d/flight.ts');
			return await createFlight(
				canvas,
				{ shelf: asset('models/book-shelf.glb'), hand: asset('models/book.glb') },
				{ book, spine },
				() => {
					page = flight?.page ?? null;
				},
				feel
			);
		} catch (error) {
			report('3D book flight unavailable; using the flat spine', error);
			flight3dFailed = true;
			return null;
		}
	}

	onMount(() => {
		dialog?.showModal();
		void (async () => {
			await tick();
			const parts = flightParts();
			if (!parts) return;
			const sheet = openSheet(parts);
			await takeOff();
			sheet.reveal();
		})();
		return () => {
			mountGeneration++;
			flight?.dispose();
		};
	});

	useEventListener(
		() => dialog,
		'cancel',
		(event) => {
			event.preventDefault();
			dismiss();
		}
	);

	useEventListener(
		() => dialog,
		'click',
		(event) => {
			const target = event.target as HTMLElement;
			const outside = target === dialog || target === backdrop || target.hasAttribute('data-dismiss');
			if (outside && !hand.swiped) dismiss();
			hand.swiped = false;
		}
	);
</script>

<dialog bind:this={dialog} aria-labelledby="book-title" onkeydown={turnWithKeys}>
	<div class="backdrop" bind:this={backdrop}></div>
	<canvas class="flight" bind:this={flightCanvas} aria-hidden="true"></canvas>

	<!-- Card arrows do the same: drag is not the only way. -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class={['content', { 'three-d': in3d, over: hand.over, gripped: hand.gripped }]}
		data-dismiss
		onpointerdown={(event) => {
			hand.down(event);
		}}
		onpointermove={(event) => {
			hand.move(event);
		}}
		onpointerup={(event) => {
			hand.up(event);
		}}
		onpointercancel={(event) => {
			hand.up(event);
		}}
		onpointerleave={() => {
			hand.leave();
		}}
		onwheel={(event) => {
			hand.wheel(event);
		}}
	>
		<div class="measure" bind:clientWidth={contentWidth}></div>
		<div
			class={['slot', { 'three-d': in3d, open: page !== null }]}
			bind:this={slot}
			style:width="{place.width}px"
			style:height="{place.height}px"
			style:--reading="{openHeight}px"
		>
			<div class="shadow" bind:this={shadow}></div>
			<Book {book} {spine} bind:ref={flyer} class="flyer" aria-hidden="true" style="font-size: {emSize}px" />
		</div>

		<h2 id="book-title" class="sr-only">{book.title}, {book.author}</h2>
		<p class="sr-only" aria-live="polite">{page === null ? '' : spreadText(book, page)}</p>
	</div>

	{#if in3d && flight}
		<div class={['tools', { ready: inHand }]} inert={!inHand}>
			{#if page !== null}
				<button type="button" onclick={() => flight?.turnPage(-1)}>{TEXT.book.before}</button>
			{/if}
			<button type="button" onclick={toggle}>
				{page === null ? TEXT.book.open : TEXT.book.shut}
			</button>
			{#if page !== null && page < PAGES}
				<button type="button" onclick={() => flight?.turnPage(1)}>{TEXT.book.after}</button>
			{/if}
		</div>
	{/if}

	<button type="button" class="close" onclick={close} aria-label={TEXT.book.close} title={TEXT.book.putBack}>
		<Close aria-hidden="true" />
	</button>
</dialog>

<style>
	dialog {
		position: fixed;
		inset: 0;
		width: 100%;
		max-width: none;
		height: 100%;
		max-height: none;
		margin: 0;
		padding: 0;
		border: 0;
		outline: none;
		overflow: hidden auto;
		color: var(--md-on-surface);
		background: transparent;
	}

	dialog::backdrop {
		background: transparent;
	}

	.backdrop {
		position: fixed;
		inset: 0;

		/* As in the management: the shelf behind you can see, so no one wonders where it is finished. */
		background: color-mix(in srgb, var(--md-surface) 70%, transparent);
		backdrop-filter: blur(8px) saturate(0.8);
	}

	/* The 3D book flies across the window; the rest of the tab is on it, transparent to the clicks. */
	.flight {
		position: fixed;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
		z-index: 2;
	}

	.content {
		position: relative;
		z-index: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		box-sizing: border-box;
		width: 100%;
		max-width: 1240px;
		min-height: 100%;
		margin: 0 auto;
		padding: 24px clamp(16px, 4vw, 48px);
		font-size: calc(18px * var(--ui-scale));
		line-height: 1.5;
	}

	.slot {
		position: relative;
		flex: none;
	}

	/* How wide the board is, without margins: on this the book is measured. */
	.measure {
		width: 100%;
		height: 0;
	}

	/* A soft shadow under the book, without edges: it was born when laying, never before to mark the place. */
	.shadow {
		position: absolute;
		inset: 62% 3% -34%;
		pointer-events: none;
		translate: calc(var(--cast-x) * 28) 0;
		background:
			radial-gradient(closest-side, rgb(50 34 21 / 24%), transparent 65%),
			radial-gradient(closest-side, rgb(24 31 39 / 17%), transparent);
	}

	.slot :global(.flyer) {
		position: absolute;
		top: 50%;
		left: 50%;
		margin-top: calc(var(--height) / -2);
		margin-left: calc(var(--width) / -2);
		transform: rotate(90deg);
	}

	/* The finger turns the book, not the page. */
	.content.three-d {
		touch-action: none;
	}

	/* The hand only above the book, where there is really something to take. */
	.content.over {
		cursor: var(--cursor-grab);
	}

	.content.gripped {
		cursor: var(--cursor-grabbing);
	}

	/* The shadow of a book standing: wide and low, at its feet. */
	.slot.three-d .shadow {
		transition: inset 900ms var(--md-ease-effects);
		inset: 94% 2% -8%;
	}

	/* Open, the shadow widens and lowers with him. */
	.slot.three-d.open .shadow {
		inset: calc(50% + var(--reading) * 0.49) calc(50% - var(--reading) * 0.66)
			calc(50% - var(--reading) * 0.63);
	}

	.tools {
		transition: opacity 180ms ease-out;
		position: fixed;
		right: 0;
		bottom: calc(16px + env(safe-area-inset-bottom));
		left: 0;
		z-index: 3;
		display: flex;
		gap: 8px;
		justify-content: center;
		pointer-events: none;
		opacity: 0;
	}

	.tools.ready:has(:focus-visible) {
		width: fit-content;
		margin: auto;
		opacity: 1;
	}

	.tools button {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		cursor: pointer;
		padding: 0 clamp(8px, 2vw, 20px);
		border: 0;
		border-radius: var(--md-shape-full);
		font: inherit;
		font-size: calc(15px * var(--ui-scale));
		font-weight: 600;
		color: var(--md-on-surface-variant);
		background: var(--md-surface-container-high);
	}

	/* With the 3D flight the HTML back and its flat shadow remain only to hold the place. */
	.slot.three-d :global(.flyer) {
		visibility: hidden;
	}

	/* Above the layer of gestures: otherwise the finger would touch him. */
	.close {
		position: fixed;
		z-index: 3;
		top: calc(16px + env(safe-area-inset-top));
		right: calc(16px + env(safe-area-inset-right));
		display: grid;
		place-items: center;
		width: 48px;
		height: 48px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		color: var(--md-on-surface-variant);
		background: var(--md-surface-container-high);
		cursor: pointer;
	}

	@media (hover: hover) {
		.close:not(:focus-visible, :hover) {
			opacity: 0;
		}
	}

	.tools button:hover,
	.close:hover {
		background: var(--md-secondary-container);
	}

	@media (width <= 460px) {
		.tools button {
			font-size: 15px;
			line-height: 1.15;
		}
	}

	@media (height <= 500px) {
		.tools {
			bottom: 4px;
		}
	}
</style>
