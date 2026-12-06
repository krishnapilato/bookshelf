<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { fade, slide } from 'svelte/transition';
	import { goto } from '$app/navigation';
	import { navigating } from '$app/state';
	import { resolve } from '$app/paths';
	import { Debounced, watch } from 'runed';
	import Close from '~icons/material-symbols/close-rounded';
	import Check from '~icons/material-symbols/check-rounded';
	import ExpandMore from '~icons/material-symbols/expand-more-rounded';
	import PersonAdd from '~icons/material-symbols/person-add-outline-rounded';
	import PersonAdded from '~icons/material-symbols/person-add-rounded';
	import {
		activeFilters,
		defaultCriteria,
		GROUPINGS,
		PAGE_SIZE,
		sectionStatus,
		writeCriteria,
		type Criteria
	} from '#lib/library/criteria.ts';
	import { deskShortcuts, surnameLetter } from '#lib/library/format.ts';
	import type { FieldErrors } from '#lib/library/forms.ts';
	import { effects, growFrom, morphFrom } from '#lib/motion.ts';
	import AdminHeader from '#lib/components/AdminHeader.svelte';
	import SearchBar from '#lib/components/SearchBar.svelte';
	import FilterPanel from '#lib/components/FilterPanel.svelte';
	import SkeletonRows from '#lib/components/SkeletonRows.svelte';
	import Spine from '#lib/components/Spine.svelte';
	import BookRow from '#lib/components/BookRow.svelte';
	import BookDetails from '#lib/components/BookDetails.svelte';
	import Pagination from '#lib/components/Pagination.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import Footer from '#lib/components/Footer.svelte';
	import LiveUpdates from '#lib/components/LiveUpdates.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const number = new Intl.NumberFormat('it-IT');
	/** Sotto questa attesa il caricamento non si mostra: niente lampi di righe grigie. */
	const LOADING_DELAY_MS = 150;

	let search = $state(untrack(() => data.criteria.query));
	let filtersOpen = $state(false);
	/** La riga da cui è nata la scheda aperta: ci rientra alla chiusura. */
	let originId: string | null = $state(null);
	let loading = $state(false);
	let list: HTMLElement | undefined = $state();
	/** Prestito fatto da questa scheda: chiudendola si esce da "Nuovo prestito". */
	let lentHere = false;
	/** Dove stava "Nuovo prestito" quando è stato premuto: il banner nasce da lì. */
	let heroRect: DOMRect | null = $state(null);
	/** Il QR appena creato: arriva solo con la risposta di "Associa un telefono". */

	const opened = $derived(data.opened);
	/** "Nuovo prestito": si sceglie un libro disponibile e la scheda si apre sul nome di chi lo prende. */
	const lending = $derived(data.criteria.lending);
	const grouped = $derived(data.criteria.group !== 'none');
	const anyOpen = $derived(opened !== null);
	const filtered = $derived(data.criteria.query !== '' || activeFilters(data.criteria) > 0);
	// Le lettere grandi hanno senso solo quando l'ordine è quello degli scaffali, non per data.
	const shelfOrder = $derived(sectionStatus(data.criteria) !== 'late');
	const countText = $derived(
		filtered
			? data.total === 1
				? '1 libro trovato'
				: `${number.format(data.total)} libri trovati`
			: `${number.format(data.summary.total)} libri in catalogo`
	);

	const shortcuts = $derived(deskShortcuts(data.summary));

	// Le righe grigie compaiono solo se la tabella cambia davvero (non aprendo o chiudendo una scheda).
	$effect(() => {
		const to = navigating.to?.url.searchParams;
		const from = navigating.from?.url.searchParams;
		if (!to || to.has('libro') || from?.has('libro')) {
			loading = false;
			return;
		}
		const timer = setTimeout(() => {
			loading = true;
		}, LOADING_DELAY_MS);
		return () => {
			clearTimeout(timer);
		};
	});

	/**
	 * Ricerca, filtri, pagina e libro aperto finiscono nell'URL: il server risponde con la tabella
	 * e con la scheda aggiornata, anche quando il libro esce dai filtri dopo una modifica.
	 */
	function query(criteria: Criteria, book: string | null = null): string {
		const params = writeCriteria(criteria);
		if (book) params.set('libro', book);
		return params.toString();
	}

	function visit(criteria: Criteria, book: string | null = null): Promise<void> {
		return goto(resolve(`/?${query(criteria, book)}`), { replace: true, reset: false });
	}

	function show(criteria: Criteria): void {
		void visit(criteria);
	}

	const typed = new Debounced(() => search.trim(), 300);
	watch(
		() => typed.current,
		(query) => {
			if (query !== data.criteria.query) show({ ...data.criteria, query, page: 1 });
		},
		{ lazy: true }
	);

	// Un link (scorciatoia, "Nuovo prestito") può cambiare la ricerca: il campo la segue.
	watch(
		() => data.criteria.query,
		(query) => {
			if (query !== search.trim()) search = query;
		},
		{ lazy: true }
	);

	watch(
		() => lending,
		(on) => {
			if (on) document.getElementById('ricerca')?.focus();
		}
	);

	// Pagina, ricerca, filtri o gruppo nuovi: si riparte dal primo libro. Aprire o chiudere una scheda non
	// cambia i criteri, quindi l'elenco resta dov'era. Il valore derivato avvisa solo se il testo cambia.
	const criteriaKey = $derived(writeCriteria(data.criteria).toString());
	watch(
		() => criteriaKey,
		() => {
			list?.scrollTo({ top: 0 });
			window.scrollTo({ top: 0 });
		},
		{ lazy: true }
	);

	function originRect(): DOMRect | null {
		return originId ? (document.getElementById(`riga-${originId}`)?.getBoundingClientRect() ?? null) : null;
	}

	async function close(): Promise<void> {
		const id = opened?.book.id;
		const criteria = lentHere ? { ...data.criteria, lending: false } : data.criteria;
		lentHere = false;
		await visit(criteria);
		await tick();
		if (id) document.getElementById(`riga-${id}`)?.focus({ preventScroll: true });
	}

	function errorsFor(id: string, actions: string[]): FieldErrors {
		return form?.id === id && 'errors' in form && actions.includes(form.action) ? form.errors : {};
	}

	function onKeydown(event: KeyboardEvent): void {
		if (event.key !== 'Escape') return;
		if (anyOpen) void close();
		else filtersOpen = false;
	}
</script>

{#snippet rows()}
	{#if loading}
		<SkeletonRows />
	{:else}
		{#each data.entries as entry, index (entry.book.id)}
			{@const letter = surnameLetter(entry.book.author)}
			{@const first = letter !== surnameLetter(data.entries[index - 1]?.book.author ?? '')}
			<div class="place enter" style:--i={index + 2}>
				{#if shelfOrder && !grouped && first}<span class="letter" aria-hidden="true">{letter}</span>{/if}
				<BookRow
					{entry}
					today={data.today}
					query={query(data.criteria, entry.book.id)}
					open={opened?.book.id === entry.book.id}
					onopen={() => {
						originId = entry.book.id;
					}}
				/>
			</div>
		{:else}
			<EmptyState catalogEmpty={data.summary.total === 0} />
		{/each}
	{/if}
{/snippet}

<svelte:head>
	<title>Gestionale — Bookshelf</title>
</svelte:head>

<svelte:window onkeydown={onKeydown} />

<LiveUpdates />

<div class="page">
	<div inert={anyOpen}>
		<AdminHeader
			staff={data.staff}
			devices={data.devices}
			pairing={form?.action === 'associa' && 'code' in form
				? { code: form.code, name: form.name ?? '' }
				: null}
			errors={form?.action === 'associa' && 'errors' in form ? form.errors : {}}
			onpaired={() => void visit(data.criteria)}
		/>
	</div>

	<!-- Il primo giorno non c'è nulla da cercare né filtrare: solo il messaggio, che sparisce al primo libro. -->
	{#if data.summary.total === 0}
		<EmptyState catalogEmpty large />
	{:else}
		<main inert={anyOpen} data-sveltekit-replacestate data-sveltekit-reset="false">
			<h1 class="sr-only">Catalogo e prestiti</h1>

			<!-- L'azione principale dentro la ricerca, in fondo: si presta partendo da un libro. -->
			<SearchBar bind:value={search}>
				{#snippet action()}
					<a
						class="btn filled hero"
						href={resolve(`/?${query({ ...defaultCriteria(), status: 'available', lending: true })}`)}
						aria-current={lending ? 'true' : undefined}
						onclick={(event) => {
							heroRect = event.currentTarget.getBoundingClientRect();
						}}
					>
						<span class="hero-icon" aria-hidden="true">
							<PersonAdd class="outline" />
							<PersonAdded class="full" />
						</span>
						Nuovo prestito
					</a>
				{/snippet}
			</SearchBar>

			<div class="chips enter" style:--i={1}>
				<div class="chip-group" role="group" aria-label="Raggruppa per">
					{#each GROUPINGS as grouping (grouping.value)}
						<a
							class="chip"
							href={resolve(
								`/?${query({ ...data.criteria, group: grouping.value, section: null, page: 1 })}`
							)}
							aria-current={data.criteria.group === grouping.value ? 'true' : undefined}
						>
							{#if data.criteria.group === grouping.value}<Check aria-hidden="true" />{/if}
							{grouping.label}
						</a>
					{/each}
				</div>
				<span class="divider" aria-hidden="true"></span>
				<FilterPanel
					criteria={data.criteria}
					letters={data.letters}
					genres={data.genres}
					bind:open={filtersOpen}
					onchange={(criteria: Criteria) => {
						show({ ...criteria, query: search.trim() });
					}}
				/>
				{#each shortcuts as shortcut (shortcut.status)}
					{@const active = data.criteria.status === shortcut.status}
					<!-- Toccata di nuovo, la scorciatoia attiva toglie il suo filtro; ricerca e altri filtri restano. -->
					<a
						class="chip"
						href={resolve(
							`/?${query(active ? { ...data.criteria, status: 'all', page: 1 } : { ...defaultCriteria(), status: shortcut.status })}`
						)}
						aria-current={active ? 'true' : undefined}
					>
						<span class="dot {shortcut.status}" aria-hidden="true"></span>
						{shortcut.label}
					</a>
				{/each}
			</div>

			{#if lending}
				<div class="banner-slot" transition:slide={{ duration: 500, easing: effects }}>
					<div class="banner" in:morphFrom={{ from: heroRect }}>
						<PersonAdd aria-hidden="true" />
						<p><strong>Nuovo prestito.</strong> Cerca il libro tra quelli disponibili e toccalo.</p>
						<a class="btn text" href={resolve(`/?${query({ ...defaultCriteria() })}`)}> Annulla </a>
					</div>
				</div>
			{/if}

			<!-- Il totale si vede già nella paginazione: qui resta solo per chi usa un lettore di schermo. -->
			<p class="sr-only" aria-live="polite">{countText}</p>

			<div
				class="list"
				class:lettered={shelfOrder && !grouped}
				role="region"
				aria-label="Libri"
				aria-busy={loading}
				bind:this={list}
			>
				{#if grouped}
					{#each data.groups as group (group.key)}
						{@const open = data.criteria.section === group.key}
						<section class="group" class:open aria-labelledby="gruppo-{group.key}">
							<a
								id="gruppo-{group.key}"
								class="group-head card"
								href={resolve(`/?${query({ ...data.criteria, section: open ? null : group.key, page: 1 })}`)}
								aria-expanded={open}
							>
								<span class="group-label">{group.label}</span>
								<span class="group-count">{number.format(group.total)}</span>
								<ExpandMore class="expand" aria-hidden="true" />
							</a>
							{#if open}
								<div class="group-body" transition:slide={{ duration: 700, easing: effects }}>
									{@render rows()}
									{#if group.total > PAGE_SIZE}
										<Pagination
											criteria={data.criteria}
											page={data.page}
											pages={data.pages}
											total={group.total}
											shown={data.entries.length}
										/>
									{/if}
								</div>
							{/if}
						</section>
					{:else}
						{@render rows()}
					{/each}
				{:else}
					{@render rows()}
				{/if}
			</div>

			<!-- Con una pagina sola paginazione e contatore non dicono nulla: compaiono quando i libri non ci stanno. -->
			{#if !grouped && data.total > PAGE_SIZE}
				<div class="bottom">
					<Pagination
						criteria={data.criteria}
						page={data.page}
						pages={data.pages}
						total={data.total}
						shown={data.entries.length}
					/>
				</div>
			{/if}
		</main>
	{/if}

	<div inert={anyOpen}><Footer /></div>

	{#if opened}
		<button
			type="button"
			class="veil"
			aria-label="Chiudi la scheda del libro"
			tabindex="-1"
			transition:fade={{ duration: 700 }}
			onclick={() => void close()}
		></button>
		<div
			id="libro-{opened.book.id}"
			class="sheet"
			tabindex="-1"
			class:compact={lending}
			class:single={!lending && opened.loans.length === 0}
			role="dialog"
			aria-modal="true"
			aria-labelledby="titolo-scheda"
			transition:growFrom={{ from: originRect() }}
		>
			<div class="sheet-head">
				<Spine book={opened.book} />
				<div class="sheet-heading">
					<h2 id="titolo-scheda">{opened.book.title}</h2>
					<p>
						{[opened.book.isbn ? `ISBN ${opened.book.isbn}` : null, opened.book.publisher]
							.filter(Boolean)
							.join(' · ') || opened.book.author}
					</p>
				</div>
				<button type="button" class="icon-btn" aria-label="Chiudi" onclick={() => void close()}>
					<Close aria-hidden="true" />
				</button>
			</div>
			<BookDetails
				entry={opened}
				{lending}
				genreList={data.genreList}
				today={data.today}
				{errorsFor}
				onclose={() => void close()}
				onlent={() => {
					lentHere = true;
				}}
			/>
		</div>
	{/if}
</div>

<style>
	.page {
		display: flex;
		flex-direction: column;
		height: 100dvh;
		overflow: hidden;
	}

	main {
		display: flex;
		flex: 1;
		flex-direction: column;
		box-sizing: border-box;
		width: 100%;
		max-width: 1200px;
		min-height: 0;
		margin: 0 auto;
		padding: 8px 32px 0;
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		align-items: center;
		justify-content: center;
		margin: 20px 0 16px;
	}

	.chip-group {
		display: flex;
		gap: 8px;
	}

	.divider {
		width: 1px;
		height: 24px;
		margin: 0 8px;
		background: var(--md-outline-variant);
	}

	/* Unica viewport: scorre solo la lista, ricerca e paginazione restano ferme. */
	.list {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 8px;
		min-height: 0;
		padding: 2px 8px 2px 4px;
		overflow: auto;
		overscroll-behavior: contain;

		/* Lo spazio della barra resta riservato: le schede non si allargano quando l'elenco è corto. */
		scrollbar-gutter: stable;

		/* La barra compare solo passando sull'elenco: ferma, la pagina è pulita. */
		scrollbar-color: transparent transparent;
		transition: scrollbar-color var(--md-duration-state) var(--md-ease-effects);
	}

	/* Le lettere stanno a margine, come le linguette di uno schedario: non rubano una riga all'elenco. */
	.list:hover,
	.list:focus-within {
		scrollbar-color: var(--md-outline-variant) transparent;
	}

	.list.lettered {
		padding-left: 44px;
	}

	.place {
		position: relative;
	}

	.letter {
		position: absolute;
		top: 0;
		right: 100%;
		bottom: 0;
		display: grid;
		place-items: center;
		width: 40px;
		font-size: 24px;
		line-height: 1;
		color: var(--md-primary);
	}

	.group {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.group-head {
		display: flex;
		gap: 20px;
		align-items: center;
		box-sizing: border-box;
		width: 100%;
		padding: 10px 20px 10px 12px;
		border: 0;
		color: var(--md-on-surface);
		text-align: left;
		text-decoration: none;
		cursor: pointer;
		transition: box-shadow var(--md-duration-effects) var(--md-ease-effects);
	}

	.group-head:hover {
		box-shadow: var(--md-elevation-1);
	}

	.group-label {
		font-size: 18px;
		font-weight: 600;
	}

	.group-count {
		flex: 1;
		color: var(--md-on-surface-variant);
	}

	.group-head :global(.expand) {
		width: 24px;
		height: 24px;
		color: var(--md-on-surface-variant);
		transition: transform var(--md-duration-spatial) var(--md-spring-spatial);
	}

	.group.open :global(.expand) {
		transform: rotate(180deg);
	}

	.group-body {
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding-left: 24px;
	}

	/* Zoom del browser al 200% su uno schermo da 1280 px: margini più stretti. */
	@media (width <= 640px) {
		main {
			padding: 8px 16px 0;
		}
	}

	/* Finestra bassa (di solito lo zoom): la schermata unica lascerebbe all'elenco poche righe, si scorre tutto. */
	@media (height <= 600px) {
		.page {
			height: auto;
			overflow: visible;
		}

		.list {
			flex: none;
			overflow: visible;
		}
	}
</style>
