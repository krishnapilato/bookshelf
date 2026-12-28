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
	import ViewSwitch from '#lib/components/ViewSwitch.svelte';
	import BookModal from '#lib/components/BookModal.svelte';
	import Footer from '#lib/components/Footer.svelte';
	import Preferences from '#lib/components/Preferences.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let localeKey = $state(0);
	onMount(() => {
		wakeOnTouch();
		const updateLanguage = () => localeKey++;
		window.addEventListener('bookshelf-language-change', updateLanguage);
		return () => window.removeEventListener('bookshelf-language-change', updateLanguage);
	});

	/** Quanti libri si preparano per il primo volo: quelli che uno schermo largo mostra. */
	const WARM_BOOKS = 60;

	let search = $state(untrack(() => data.criteria.query));
	let menuOpen = $state(false);
	let opened: OpenedBook | null = $state(null);
	/** I libri che hanno lasciato lo scaffale: quello in mano, e quello che sta tornando. */
	let away: string[] = $state([]);
	/** I libri sullo scaffale: la pagina dal server più quelli caricati scorrendo. */
	let loaded: Book[] = $derived(data.books);
	const controller = $derived(
		new CatalogController(data.criteria, data.books, data.total, nextPage, data.offset)
	);
	let deferred: Criteria | null = null;
	let top: HTMLElement | undefined = $state();
	/** Le due viste sanno smontarsi; a schermo ce n'è una sola. */
	let view:
		| {
				leave: () => Promise<void>;
				openById?: (id: string) => Promise<boolean>;
				bring?: (id: string) => Promise<OpenedBook | null>;
		  }
		| undefined = $state();
	let modal: { close: () => Promise<void> } | undefined = $state();
	/** Il libro del link con cui si è arrivati: si apre una volta sola, a scaffale pronto. */
	let linked = untrack(() => data.linked);
	let switching = $state(false);
	/** Un clic arrivato a volo in corso: vale, appena i libri sono posati. */
	let switchAgain = false;
	/** Il palcoscenico del passaggio tra le due viste. */
	let stage: HTMLCanvasElement | undefined = $state();
	/**
	 * A che punto è il passaggio: con i libri in volo la vista d'arrivo è vuota e ferma; poi, atterrati, si disegna
	 * sotto di loro; infine è lei.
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

	/** Ricerca e filtri finiscono nell'URL; il server risponde con lo scaffale giusto. */
	async function show(criteria: Criteria, shallow = false): Promise<void> {
		const params = writeCriteria(criteria).toString();
		await goto(params ? resolve(`/?${params}`) : resolve('/'), { replace: true, reset: false, shallow });
	}

	/** Il volo dei libri da una vista all'altra; null se qui non si può fare (niente WebGL, meno movimento). */
	async function prepareFlight(): Promise<ViewFlight | null> {
		if (prefersReducedMotion.current || !stage) return null;
		try {
			const { startViewSwitch } = await import('#lib/motion/view-switch.ts');
			return await startViewSwitch(stage, asset('models/book-shelf.glb'), items, list ? 'list' : 'shelf');
		} catch (error) {
			report('volo tra scaffale ed elenco, il cambio è semplice', error);
			return null;
		}
	}

	/** Senza volo la vista di prima si smonta e basta; con meno movimento, nemmeno quello. */
	function plainLeave(): Pick<ViewFlight, 'lift'> {
		return { lift: () => (prefersReducedMotion.current ? undefined : view?.leave()) ?? Promise.resolve() };
	}

	/** Scaffale ed elenco sono gli stessi libri: i già caricati restano, e ognuno va al suo posto. */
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

	// Lo scaffale scalda i suoi libri disegnandoli; nell'elenco si fa nei momenti liberi, così il volo parte subito.
	$effect(() => {
		if (!list || prefersReducedMotion.current) return;
		const wanted = items.slice(0, WARM_BOOKS);
		let stop: (() => void) | undefined;
		let left = false;
		void import('#lib/shelf3d/engine.ts').then(
			({ warmWhenIdle }) => {
				if (!left) stop = warmWhenIdle(asset('models/book-shelf.glb'), wanted);
			},
			report.bind(null, 'preparazione dei libri')
		);
		return () => {
			left = true;
			stop?.();
		};
	});

	async function landBooks(flight: ViewFlight): Promise<void> {
		await flight.land();
		if (!list) {
			// Lo scaffale in 3D si prepara solo ora, sotto i libri già fermi: durante il volo farebbe scattare.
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

	/** La barra di ricerca va al suo nuovo posto scivolando, senza salti. */
	function glideFrom(before: number): void {
		if (!top || prefersReducedMotion.current) return;
		const moved = before - top.getBoundingClientRect().top;
		if (moved === 0) return;
		top.animate([{ transform: `translateY(${String(moved)}px)` }, { transform: 'none' }], {
			duration: 740,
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
			report('caricamento dei prossimi libri', error);
		}
	}

	/** Il libro si apre, e l'indirizzo lo dice: si condivide, e il tasto indietro lo richiude. */
	function openBook(book: OpenedBook): void {
		if (opened) return;
		opened = book;
		const id = book.book.id;
		void goto(resolve(`/?${bookParams(criteria, id)}`), { state: { book: id }, shallow: true });
	}

	// Il tasto indietro toglie il libro dalla cronologia: la scheda si chiude.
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
		// Prima si vede lo scaffale, poi il libro ne esce.
		setTimeout(() => void view?.openById?.(id), 2300);
	}

	async function neighbour(by: 1 | -1): Promise<OpenedBook | null> {
		const at = items.findIndex(({ book }) => book.id === opened?.book.id);
		const next = items[at + by];
		return (next && (await view?.bring?.(next.book.id))) ?? null;
	}

	/** Cambia il libro in mano; nella cronologia prende il posto di quello di prima. */
	function passTo(next: OpenedBook): void {
		opened = next;
		const id = next.book.id;
		const address = resolve(`/?${bookParams(criteria, id)}`);
		void goto(address, { state: { book: id }, shallow: true, replace: true });
	}

	/** Il libro è tornato: lo scaffale lo ridisegna nello stesso istante in cui il volo lo lascia. */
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
		// Il canvas del volo è appena sparito: ridisegna lo scaffale nello stesso paint,
		// senza aspettare il rAF del MutationObserver e lasciare un fotogramma vuoto.
		source?.dispatchEvent(new Event('dorso:book-return', { bubbles: true }));
		// Chiuso dalla scheda, non dal tasto indietro: si torna all'indirizzo di prima.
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

<div class="page">
	{#key localeKey}<main class={{ list, switching }}>
			<h1 class="sr-only">{TEXT.heading}</h1>

			<div class="top" bind:this={top}>
				<SearchBar bind:value={search} {resultText}>
					{#snippet preferences()}<Preferences />{/snippet}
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
				<BookList bind:this={view} {items} arriving={arrival !== 'none'} onneedmore={() => void loadMore()} />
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
		</main>{/key}

	{#if list && !switching}<Footer />{:else if list}<div class="footer-space"></div>{/if}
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
	.footer-space {
		height: 36px;
	}

	@media (height <= 500px) {
		.footer-space {
			height: 0;
		}
	}

	.page {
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

	main {
		display: flex;
		flex: 1 1 auto;
		flex-direction: column;
		justify-content: center;
		min-height: 0;
		padding: clamp(12px, 4svh, 64px) 0 0;
	}

	/* Sopra tutto, trasparente ai clic; si vede solo mentre i libri passano da una vista all'altra. */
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

	/* Il menu dei filtri si apre sopra lo scaffale. */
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

	/* Telefono in orizzontale: la ricerca in alto, e lo scaffale prende tutto il resto. */
	@media (height <= 500px) {
		main {
			justify-content: flex-start;
			padding-top: 8px;
		}
	}
</style>
