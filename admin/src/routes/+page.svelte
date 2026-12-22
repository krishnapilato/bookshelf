<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { onMount } from 'svelte';
	import { fade, slide } from 'svelte/transition';
	import { goto } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import { resolve } from '$app/paths';
	import { Debounced, watch } from 'runed';
	import Close from '~icons/material-symbols/close-rounded';
	import Category from '~icons/material-symbols/category-outline-rounded';
	import List from '~icons/material-symbols/format-list-bulleted-rounded';
	import Swap from '~icons/material-symbols/swap-horiz-rounded';
	import ExpandMore from '~icons/material-symbols/expand-more-rounded';
	import PersonAdd from '~icons/material-symbols/person-add-outline-rounded';
	import PersonAdded from '~icons/material-symbols/person-add-rounded';
	import {
		activeFilters,
		defaultCriteria,
		GROUPINGS,
		readCriteria,
		writeCriteria,
		type Criteria
	} from '#lib/library/criteria.ts';
	import { deskShortcuts, formatDate } from '#lib/library/format.ts';
	import type { FieldErrors } from '#lib/library/forms.ts';
	import { formatNumber } from '#lib/i18n/translate.ts';
	import { lang, t, tAny } from '#lib/i18n/index.ts';
	import { effects, growFrom, morphFrom, ms } from '#lib/motion.ts';
	import { holdScroll, jumpTo, smoothScroll } from '#lib/scroll.ts';
	import type { Entry } from '#lib/library/types.ts';
	import AdminHeader from '#lib/components/AdminHeader.svelte';
	import SearchBar from '#lib/components/SearchBar.svelte';
	import FilterPanel from '#lib/components/FilterPanel.svelte';
	import Spine from '#lib/components/Spine.svelte';
	import BookList from '#lib/components/BookList.svelte';
	import TopBar from '#lib/components/TopBar.svelte';
	import BookRow from '#lib/components/BookRow.svelte';
	import BookDetails from '#lib/components/BookDetails.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import LiveUpdates from '#lib/components/LiveUpdates.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const GROUP_ICONS = { none: List, status: Swap, genre: Category };

	/** Sotto questa attesa il caricamento non si mostra: niente lampi. */
	const LOADING_DELAY_MS = 150;

	let search = $state(untrack(() => data.criteria.query));
	let filtersOpen = $state(false);
	/** La riga da cui è nata la scheda aperta: ci rientra alla chiusura. */
	let originId: string | null = $state(null);
	let loading = $state(false);
	/** Prestito fatto da questa scheda: chiudendola si esce da "Nuovo prestito". */
	let lentHere = false;
	/** Dove stava "Nuovo prestito" quando è stato premuto: il banner nasce da lì. */
	let heroRect: DOMRect | null = $state(null);

	const opened = $derived(data.opened);
	/**
	 * Quello che si è appena chiesto: chip, scorciatoie e "Nuovo prestito" rispondono subito al clic, senza
	 * aspettare che il server abbia riletto il catalogo. L'elenco segue quando arriva.
	 */
	const wanted = $derived(
		navigating.to?.url.pathname === page.url.pathname
			? readCriteria(navigating.to.url.searchParams)
			: data.criteria
	);
	/** "Nuovo prestito": si sceglie un libro disponibile e la scheda si apre sul nome di chi lo prende. */
	const lending = $derived(wanted.lending);
	const grouped = $derived(data.criteria.group !== 'none');
	const openGroup = $derived(data.groups.find(({ key }) => key === data.criteria.section));
	const anyOpen = $derived(opened !== null);
	const filtered = $derived(data.criteria.query !== '' || activeFilters(data.criteria) > 0);
	const format = (value: number): string => formatNumber(lang(), value);
	const countText = $derived(
		filtered
			? t(data.total === 1 ? '{n} libro trovato' : '{n} libri trovati', { n: format(data.total) })
			: t('{n} libri in biblioteca', { n: format(data.summary.total) })
	);

	const shortcuts = $derived(deskShortcuts(data.summary, lang()));

	// L'elenco di prima si vela, senza sparire, solo se sta per cambiare davvero (non aprendo o chiudendo una scheda).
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
	 * Ricerca, filtri e libro aperto finiscono nell'URL: il server risponde con la tabella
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
			if (query !== data.criteria.query) show({ ...data.criteria, query });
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

	// Ricerca, filtri o gruppo nuovi: si riparte dal primo libro. Aprire o chiudere una scheda non cambia i
	// criteri, quindi l'elenco resta dov'era. Il valore derivato avvisa solo se il testo cambia.
	const criteriaKey = $derived(writeCriteria(data.criteria).toString());
	watch(
		() => criteriaKey,
		() => {
			const head = data.criteria.section ? document.getElementById(`gruppo-${data.criteria.section}`) : null;
			// Un gruppo aperto resta sotto gli occhi, anche se sopra se n'è chiuso uno lunghissimo.
			const bar = document.getElementById('testata')?.offsetHeight ?? 0;
			jumpTo(head ? Math.max(head.getBoundingClientRect().top + scrollY - bar - 12, 0) : 0);
		},
		{ lazy: true }
	);

	onMount(smoothScroll);
	$effect(() => {
		holdScroll(anyOpen);
	});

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

{#snippet row(entry: Entry)}
	<BookRow
		{entry}
		today={data.today}
		query={query(data.criteria, entry.book.id)}
		open={opened?.book.id === entry.book.id}
		onopen={() => {
			originId = entry.book.id;
		}}
	/>
{/snippet}

{#snippet list(total: number)}
	{#if total === 0}
		<EmptyState catalogEmpty={data.summary.total === 0} />
	{:else}
		{#key criteriaKey}
			<BookList
				entries={data.entries}
				{total}
				letters={data.letters}
				query={criteriaKey}
				flat={grouped}
				{row}
			/>
		{/key}
	{/if}
{/snippet}

<svelte:head>
	<title>{t('Gestionale')} — Bookshelf</title>
</svelte:head>

<svelte:window onkeydown={onKeydown} />

<LiveUpdates />

{#snippet header()}
	<AdminHeader
		staff={data.staff}
		theme={data.theme}
		devices={data.devices}
		pairing={form?.action === 'associa' && 'code' in form ? { code: form.code, name: form.name ?? '' } : null}
		errors={form?.action === 'associa' && 'errors' in form ? form.errors : {}}
		onpaired={() => void visit(data.criteria)}
	/>
{/snippet}

<!-- Il primo giorno non c'è nulla da cercare né filtrare: solo il messaggio, che sparisce al primo libro. -->
{#if data.summary.total === 0}
	<div class="page">
		{@render header()}
		<EmptyState catalogEmpty large />
	</div>
{:else}
	<div class="page">
		<TopBar
			section={openGroup ? { id: `gruppo-${openGroup.key}`, label: tAny(openGroup.label) } : null}
			held={anyOpen}
		>
			{@render header()}
			<div role="search" class="tools" data-sveltekit-replacestate data-sveltekit-reset="false">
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
							{t('Nuovo prestito')}
						</a>
					{/snippet}
				</SearchBar>

				<div class="chips enter" style:--i={1}>
					<div class="chip-group" role="group" aria-label={t('Raggruppa per')}>
						{#each GROUPINGS as grouping (grouping.value)}
							{const current = $derived(wanted.group === grouping.value)}
							{const Icon = $derived(GROUP_ICONS[grouping.value])}
							<!-- "Tutti" è la vista di sempre: basta il segno, il nome compare al passaggio. -->
							{const bare = $derived(grouping.value === 'none')}
							<a
								class={['chip', { bare }]}
								aria-label={bare ? t(grouping.label) : undefined}
								title={bare ? t(grouping.label) : undefined}
								href={resolve(`/?${query({ ...data.criteria, group: grouping.value, section: null })}`)}
								aria-current={current ? 'true' : undefined}
							>
								<Icon class={current ? 'pop' : ''} aria-hidden="true" />
								{#if !bare}{t(grouping.label)}{/if}
							</a>
						{/each}
					</div>
					<span class="divider" aria-hidden="true"></span>
					<FilterPanel
						criteria={wanted}
						letters={data.initials}
						genres={data.genres}
						bind:open={filtersOpen}
						onchange={(criteria: Criteria) => {
							show({ ...criteria, query: search.trim() });
						}}
					/>
					{#each shortcuts as shortcut (shortcut.status)}
						{const active = $derived(wanted.status === shortcut.status)}
						<!-- Toccata di nuovo, la scorciatoia attiva toglie il suo filtro; ricerca e altri filtri restano. -->
						<a
							class="chip"
							href={resolve(
								`/?${query(active ? { ...data.criteria, status: 'all' } : { ...defaultCriteria(), status: shortcut.status })}`
							)}
							aria-current={active ? 'true' : undefined}
						>
							<span class="dot {shortcut.status}" aria-hidden="true"></span>
							{shortcut.label}
						</a>
					{/each}
				</div>

				{#if lending}
					<div
						class="banner-slot"
						id="banner-prestito"
						transition:slide={{ duration: ms(500), easing: effects }}
					>
						<div class="banner" in:morphFrom={{ from: heroRect }}>
							<PersonAdd aria-hidden="true" />
							<p>
								<strong>{t('Nuovo prestito.')}</strong>
								{t('Cerca il libro tra quelli disponibili e toccalo.')}
							</p>
							<a class="btn text" href={resolve(`/?${query({ ...defaultCriteria() })}`)}>{t('Annulla')}</a>
						</div>
					</div>
				{/if}
			</div>
		</TopBar>

		<main inert={anyOpen} data-sveltekit-replacestate data-sveltekit-reset="false">
			<h1 class="sr-only">{t('Catalogo e prestiti')}</h1>
			<p class={['count enter', { apart: grouped }]} style:--i={2} aria-live="polite">{countText}</p>

			<div role="region" class={{ loading }} aria-label={t('Libri')} aria-busy={loading}>
				{#if grouped}
					{#each data.groups as group, index (group.key)}
						{const open = $derived(data.criteria.section === group.key)}
						<section class={['group', { open }]} aria-labelledby="gruppo-{group.key}">
							<a
								id="gruppo-{group.key}"
								class="group-head enter"
								style:--i={Math.min(index + 2, 12)}
								href={resolve(`/?${query({ ...data.criteria, section: open ? null : group.key })}`)}
								aria-expanded={open}
							>
								<span class="group-label">{tAny(group.label)}</span>
								<span class="group-count">{format(group.total)}</span>
								<ExpandMore class="expand" aria-hidden="true" />
							</a>
							{#if open}<div class="group-body">{@render list(group.total)}</div>{/if}
						</section>
					{:else}
						{@render list(0)}
					{/each}
				{:else}
					{@render list(data.total)}
				{/if}
			</div>
		</main>
	</div>
{/if}

{#if opened}
	<button
		type="button"
		class="veil"
		aria-label={t('Chiudi la scheda del libro')}
		tabindex="-1"
		transition:fade={{ duration: ms(500) }}
		onclick={() => void close()}
	></button>
	<div
		id="libro-{opened.book.id}"
		class={['sheet', { compact: lending, single: !lending && opened.loans.length === 0 }]}
		tabindex="-1"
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
					{[
						lending ? opened.book.author : null,
						opened.book.isbn ? `ISBN ${opened.book.isbn}` : null,
						opened.book.publisher,
						t('registrato il {day}', { day: formatDate(opened.book.addedAt, lang()) })
					]
						.filter(Boolean)
						.join(' · ')}
				</p>
			</div>
			<button type="button" class="icon-btn" aria-label={t('Chiudi')} onclick={() => void close()}>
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

<style>
	.page {
		display: flex;
		flex-direction: column;
		min-height: 100dvh;
	}

	main,
	.tools {
		display: block;
		box-sizing: border-box;
		width: 100%;
		max-width: 1080px;
		margin: 0 auto;
		padding: 0 40px;
	}

	main {
		flex: 1;
		padding-bottom: 48px;
	}

	.tools {
		padding-top: 8px;
		padding-bottom: 12px;
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		align-items: center;
		justify-content: center;
		margin-top: 16px;
	}

	.banner-slot {
		padding-top: 12px;
	}

	.bare {
		padding: 0 11px;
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

	/* Quanti libri, in cima all'elenco come nell'app: scorre via con lui. È alto quanto lo spazio della pila
	   (pile.ts, ROOM_ABOVE), a filo dei titoli: a sinistra sporge la linguetta della lettera. */
	.count {
		height: 24px;
		margin: 0 0 0 56px;
		line-height: 18px;
		font-size: 14px;
		color: var(--md-on-surface-variant);
	}

	[role='region'] {
		transition: opacity var(--md-duration-effects) var(--md-ease-effects);
	}

	.loading {
		opacity: 0.5;
	}

	.group {
		margin-bottom: 8px;
	}

	.group-head {
		display: flex;
		gap: 16px;
		align-items: center;
		min-height: 64px;
		padding: 0 20px 0 24px;
		border-radius: var(--md-shape-l);
		color: var(--md-on-surface);
		text-decoration: none;
		background: var(--md-surface-container-high);
		transition:
			background-color var(--md-duration-effects) var(--md-ease-effects),
			color var(--md-duration-effects) var(--md-ease-effects),
			scale var(--md-duration-spatial) var(--md-spring-touch);
	}

	.group-head:hover {
		background: var(--md-surface-container-highest);
	}

	.group-head:active {
		scale: 0.98;
	}

	.group.open .group-head {
		color: var(--md-on-primary-container);
		background: var(--md-primary-container);
	}

	.group-label {
		flex: 1;
		font-size: 18px;
		font-weight: 500;
	}

	.count.apart {
		margin: 0 0 12px 24px;
	}

	.group-count {
		font-variant-numeric: tabular-nums;
	}

	.group-head :global(.expand) {
		width: 24px;
		height: 24px;
		transition: transform var(--md-duration-spatial) var(--md-spring-spatial);
	}

	.group.open :global(.expand) {
		transform: rotate(180deg);
	}

	.group-body {
		padding: 8px 0 16px;
	}

	/* Zoom del browser al 200% su uno schermo da 1280 px: margini più stretti. */
	@media (width <= 640px) {
		main,
		.tools {
			padding-right: 16px;
			padding-left: 16px;
		}

		.divider {
			display: none;
		}
	}

	/* Finestra bassa (di solito lo zoom): la barra non copre l'elenco, scorre con lui. */
	@media (height <= 600px) {
		.page > :global(.bar) {
			position: static;
		}
	}
</style>
