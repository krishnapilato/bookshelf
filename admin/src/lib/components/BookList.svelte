<!--
  L'elenco dei libri, tutto in una colonna che scorre con la pagina. Si disegnano solo le righe in vista e i dati
  arrivano a blocchi mentre si scorre; al posto di una riga non ancora arrivata c'è la sua sagoma.
-->
<script lang="ts" module>
	/** Dell'elenco di prima: quello nuovo nasce già a misura, senza rifare l'entrata. */
	const past: { size?: number } = {};
</script>

<script lang="ts">
	import { onMount, tick, untrack, type Snippet } from 'svelte';
	import { SvelteMap, SvelteSet } from 'svelte/reactivity';
	import gsap from 'gsap';
	import { watch } from 'runed';
	import { resolve } from '$app/paths';
	import Retry from '~icons/material-symbols/refresh-rounded';
	import { t } from '#lib/i18n/index.ts';
	import { PAGE_SIZE } from '#lib/library/criteria.ts';
	import {
		frameOf,
		GAP,
		pileDepth,
		placeInPile,
		ROW,
		toSeat,
		visibleRows,
		type Frame
	} from '#lib/library/pile.ts';
	import type { Entry } from '#lib/library/types.ts';
	import type { LetterPlace } from '#lib/server/library.ts';
	import { calm } from '#lib/motion.ts';
	import { glideTo, jumpTo } from '#lib/scroll.ts';
	import SkeletonRow from './SkeletonRow.svelte';

	interface Props {
		/** Il primo blocco, arrivato con la pagina. */
		entries: Entry[];
		total: number;
		letters: LetterPlace[];
		/** Ricerca e filtri, come nell'indirizzo. */
		query: string;
		/** Dentro un gruppo le schede scorrono e basta, senza pile. */
		flat: boolean;
		row: Snippet<[Entry]>;
	}

	let { entries, total, letters, query, flat, row }: Props = $props();

	/** Quante richieste insieme: chi trascina la barra di scorrimento attraversa tutto il catalogo in un secondo. */
	const AT_ONCE = 2;
	/** Le prime righe entrano a cascata, solo appena compare l'elenco. */
	const CASCADE_ROWS = 10;
	const CASCADE_MS = 900;

	let size = $state(past.size ?? ROW);
	const step = $derived(size + GAP);
	let box: HTMLElement | undefined = $state();
	let shown = $state({ first: 0, last: untrack(() => Math.min(total, 14)) - 1 });
	/** La riga con il focus resta disegnata anche fuori vista: da lì riparte chi usa la tastiera. */
	let focused: number | null = $state(null);
	let failed = $state(false);
	let entering = $state(past.size === undefined);
	let dirty = true;

	const rows = new SvelteMap<number, HTMLElement>();
	const later = new SvelteMap<number, Entry[]>();
	const asked = new SvelteSet<number>();
	let running = 0;
	let turn = 0;

	const starts = $derived(new Map(letters.map(({ letter, at }) => [at, letter])));
	const indexes = $derived.by(() => {
		const { first, last } = shown;
		const end = Math.min(last, total - 1);
		const list = Array.from({ length: Math.max(end - first + 1, 0) }, (_, i) => first + i);
		if (focused === null || focused >= total) return list;
		if (focused < first) return [focused, ...list];
		return focused > end ? [...list, focused] : list;
	});

	function entryAt(index: number): Entry | undefined {
		return entries[index] ?? later.get(Math.floor(index / PAGE_SIZE))?.[index % PAGE_SIZE];
	}

	async function load(block: number): Promise<void> {
		const mine = turn;
		asked.add(block);
		running += 1;
		try {
			const response = await fetch(`${resolve('/righe')}?${query}&da=${String(block * PAGE_SIZE)}`);
			// La sessione è scaduta: la pagina intera porta all'accesso.
			if (response.redirected) location.reload();
			if (!response.ok) throw new Error(String(response.status));
			const found = (await response.json()) as Entry[];
			if (mine === turn) later.set(block, found);
		} catch {
			if (mine === turn) failed = true;
		} finally {
			running -= 1;
			ask();
		}
	}

	/** Chiede i blocchi in vista adesso, e i vicini: quelli già superati mentre si aspettava non servono più. */
	function ask(): void {
		if (failed) return;
		const last = Math.floor((total - 1) / PAGE_SIZE);
		const from = Math.floor(shown.first / PAGE_SIZE);
		const to = Math.floor(shown.last / PAGE_SIZE);
		for (const block of [from, to, to + 1, from - 1]) {
			if (running >= AT_ONCE) return;
			if (block > 0 && block <= last && !asked.has(block)) void load(block);
		}
	}

	// Dati nuovi (un prestito, un libro appena registrato): il resto si richiede, e intanto resta quello di prima.
	watch(
		() => entries,
		() => {
			turn += 1;
			asked.clear();
			failed = false;
			dirty = true;
		}
	);

	watch([() => entries, () => shown], ask);

	const headerBottom = () => document.getElementById('testata')?.getBoundingClientRect().bottom ?? 0;

	const frameNow = () =>
		frameOf(headerBottom(), innerHeight, document.getElementById('banner-prestito')?.offsetHeight);

	/** La prima e l'ultima del catalogo, da ferme, non coprono nessuno. */
	function alone(index: number, y: number, { top, bottom, row: size }: Frame): boolean {
		return (index === 0 && y >= top) || (index === total - 1 && y + size <= bottom);
	}

	function arrange(index: number, node: HTMLElement, y: number, frame: Frame): void {
		const still = flat || calm();
		const depth = still ? 0 : pileDepth(y, frame);
		const { shift, scale, opacity, lift } = placeInPile(y, depth, frame);
		const deep = Math.abs(depth);
		const { style } = node;
		style.transform = depth === 0 ? '' : `translateY(${shift.toFixed(1)}px) scale(${scale.toFixed(4)})`;
		style.transformOrigin = depth < 0 ? 'top' : 'bottom';
		style.opacity = opacity === 1 ? '' : opacity.toFixed(3);
		style.zIndex = String(10 - Math.ceil(deep));
		style.pointerEvents = deep > 0.9 ? 'none' : '';
		style.setProperty('--deep', deep.toFixed(3));
		style.setProperty('--lift', still || alone(index, y, frame) ? '0' : lift.toFixed(3));
	}

	const REST_MS = 120;
	let wheeled = false;
	let movedAt = 0;

	/** Finita la rotella le righe si assestano, come nell'app; tastiera e barra di scorrimento restano dove sono. */
	function seat(start: number, frame: Frame): void {
		if (!wheeled || performance.now() - movedAt < REST_MS) return;
		wheeled = false;
		if (flat || calm() || document.getElementById('testata')?.inert) return;
		const way = toSeat(start, frame);
		if (Math.abs(way) >= 1) glideTo(scrollY + way);
	}

	/** Il banner di "Nuovo prestito" prende il posto di una riga (+page.svelte). */
	function fit(row: number): void {
		past.size = row;
		document.documentElement.style.setProperty('--row-step', `${String(row + GAP)}px`);
	}

	/** La finestra è cambiata: le righe si riadattano, e davanti resta lo stesso libro. */
	function resize({ top, row: next }: Frame, start: number): void {
		const gone = Math.max(top - start, 0) / step;
		const grown = next - size;
		size = next;
		fit(next);
		dirty = true;
		if (gone > 0)
			void tick().then(() => {
				jumpTo(scrollY + gone * grown);
			});
	}

	let before = '';
	/** A ogni fotogramma, ma lavora solo se qualcosa si è mosso. */
	function draw(): void {
		if (!box) return;
		const start = box.getBoundingClientRect().top;
		const frame = frameNow();
		if (frame.row !== size) {
			resize(frame, start);
			return;
		}
		const now = `${String(start)}|${String(frame.top)}|${String(frame.bottom)}`;
		if (now === before && !dirty) {
			seat(start, frame);
			return;
		}
		movedAt = performance.now();
		before = now;
		dirty = false;
		const next = visibleRows(start, innerHeight, total, step);
		if (next.first !== shown.first || next.last !== shown.last) shown = next;
		for (const [index, node] of rows) arrange(index, node, start + index * step, frame);
	}

	onMount(() => {
		const timer = setTimeout(() => (entering = false), CASCADE_MS);
		fit(size);
		// Subito, non al prossimo fotogramma: le pile non devono comparire un attimo dopo le righe.
		draw();
		gsap.ticker.add(draw);
		return () => {
			clearTimeout(timer);
			gsap.ticker.remove(draw);
		};
	});

	/** Chi arriva con la tastiera su una riga nella pila la vede uscire. */
	function onfocusin(event: FocusEvent): void {
		const target = event.target as HTMLElement;
		const index = Number(target.closest<HTMLElement>('[data-index]')?.dataset['index']);
		focused = index;
		if (!box || !target.matches(':focus-visible')) return;
		const start = box.getBoundingClientRect().top;
		const y = start + index * step;
		const { top, bottom } = frameNow();
		if (y < top) glideTo(scrollY + y - top);
		else if (y + size > bottom) glideTo(scrollY + y + size - bottom);
	}
</script>

<svelte:window onwheel={() => (wheeled = true)} />

<div
	class="books"
	role="list"
	bind:this={box}
	style:height="{Math.max(total * step, 0)}px"
	{onfocusin}
	onfocusout={() => (focused = null)}
>
	{#each indexes as index (index)}
		{const entry = $derived(entryAt(index))}
		{const tab = $derived(starts.get(index))}
		<div
			class="place"
			role="listitem"
			aria-setsize={total}
			aria-posinset={index + 1}
			data-index={index}
			style:top="{index * step}px"
			style:height="{size}px"
			{@attach (node: HTMLElement) => {
				rows.set(index, node);
				dirty = true;
				return () => rows.delete(index);
			}}
		>
			<div class={entering && index < CASCADE_ROWS ? 'enter' : undefined} style:--i={index + 2}>
				{#if entry}{@render row(entry)}{:else}<SkeletonRow />{/if}
			</div>
			{#if tab}<span class="letter" aria-hidden="true">{tab}</span>{/if}
		</div>
	{/each}
</div>

{#if failed}
	<div class="failed" role="alert">
		{t('Non riesco a caricare gli altri libri.')}
		<button
			type="button"
			class="btn text"
			onclick={() => {
				failed = false;
				asked.clear();
				ask();
			}}
		>
			<Retry aria-hidden="true" />
			{t('Riprova')}
		</button>
	</div>
{/if}

<style>
	.books {
		position: relative;

		/* Le pile si ordinano tra loro, sotto la barra e sotto la scheda aperta. */
		isolation: isolate;
	}

	.place {
		position: absolute;
		right: 0;
		left: 0;
		border-radius: var(--md-shape-l);

		/* L'ombra di chi sta sopra: sulla vicina che le è appena entrata sotto, in su e in giù. Nel tema scuro la stacca anche un filo di luce. */
		box-shadow:
			0 0 0 1px light-dark(transparent, rgb(255 255 255 / calc(var(--lift, 0) * 8%))),
			0 0 5px light-dark(rgb(0 0 0 / calc(var(--lift, 0) * 16%)), rgb(0 0 0 / calc(var(--lift, 0) * 50%))),
			0 3px 7px light-dark(rgb(0 0 0 / calc(var(--lift, 0) * 18%)), rgb(0 0 0 / calc(var(--lift, 0) * 50%)));
	}

	/* Più una scheda è in fondo, più prende il colore della pagina, come nell'app. */
	.place::after {
		position: absolute;
		inset: 0;
		border-radius: inherit;
		pointer-events: none;
		content: '';
		background: var(--md-surface);
		opacity: calc(0.22 * var(--deep, 0));
	}

	.place > div,
	.place > div > :global(.card) {
		height: 100%;
	}

	/* La linguetta dello schedario: appoggiata al bordo della prima scheda di ogni lettera. */
	.letter {
		position: absolute;
		top: -10px;
		left: 17px;
		display: grid;
		place-items: center;
		box-sizing: border-box;
		min-width: 22px;
		height: 22px;
		padding: 0 6px;
		border-radius: var(--md-shape-full);
		font-size: 13px;
		font-weight: 500;
		color: var(--md-on-primary-container);
		background: var(--md-primary-container);
		opacity: calc(1 - 2 * var(--deep, 0));
	}

	.failed {
		position: fixed;
		bottom: 24px;
		left: 50%;
		z-index: 4;
		display: flex;
		gap: 8px;
		align-items: center;
		padding: 6px 8px 6px 20px;
		border-radius: var(--md-shape-full);
		color: var(--md-on-error-container);
		background: var(--md-error-container);
		box-shadow: var(--md-elevation-2);
		transform: translateX(-50%);
	}

	.failed .btn {
		color: inherit;
	}
</style>
