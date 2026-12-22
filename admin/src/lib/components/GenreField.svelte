<!--
  Il genere del libro, in due passi come il menu Filtri: prima la famiglia, poi il genere. Si apre già sulla
  famiglia del genere scelto. Il menu sta nel "top layer" (popover), così la scheda che scorre non lo taglia.
  L'elenco si cambia da qui, senza finestre: "+ Nuovo genere" in fondo a ogni famiglia; al passaggio su un genere,
  la matita lo rinomina e il cestino lo toglie, sempre sulla sua riga.
-->
<script lang="ts">
	import { tick } from 'svelte';
	import { t, tAny } from '#lib/i18n/index.ts';
	import Add from '~icons/material-symbols/add-rounded';
	import ArrowDown from '~icons/material-symbols/arrow-drop-down-rounded';
	import Back from '~icons/material-symbols/arrow-back-rounded';
	import Check from '~icons/material-symbols/check-rounded';
	import Next from '~icons/material-symbols/chevron-right-rounded';
	import Delete from '~icons/material-symbols/delete-outline-rounded';
	import Edit from '~icons/material-symbols/edit-outline-rounded';
	import { sendGenre } from '#lib/library/genre-requests.ts';
	import type { GenreList } from '#lib/library/types.ts';
	import GenreNameInput from './GenreNameInput.svelte';
	import GenreRemoval from './GenreRemoval.svelte';

	interface Props {
		value: string;
		list: GenreList;
		error: string | undefined;
	}

	let { value = $bindable(), list, error }: Props = $props();

	const GAP = 4;
	const MAX_HEIGHT = 360;
	const id = $props.id();
	let button: HTMLButtonElement | undefined = $state();
	let menu: HTMLElement | undefined = $state();
	let open = $state(false);
	let family: string | null = $state(null);
	let place = $state({ left: 0, top: 'auto', bottom: 'auto', width: 0, height: 0 });

	/** Cosa si sta cambiando, uno alla volta: un genere nuovo, uno da rinominare o da togliere. */
	let adding = $state(false);
	let editing: string | null = $state(null);
	let removing: string | null = $state(null);
	let problem: string | undefined = $state();
	let busy = $state(false);

	const current = $derived(list.families.find(({ genres }) => genres.includes(value))?.name ?? null);
	const shown = $derived(list.families.find(({ name }) => name === family) ?? null);

	/** Le righe su cui si va con le frecce: le voci, il campo del nome, i pulsanti della conferma. */
	function items(): HTMLElement[] {
		return [...(menu?.querySelectorAll<HTMLElement>('[data-item]') ?? [])];
	}

	async function focusOn(find: (item: HTMLElement) => boolean): Promise<void> {
		await tick();
		const all = items();
		(all.find(find) ?? all[0])?.focus();
	}

	/** Dopo il disegno: il focus va sulla voce scelta, o sulla prima. */
	function focusFirst(): Promise<void> {
		return focusOn((item) => item.dataset['current'] !== undefined);
	}

	function reset(): void {
		adding = false;
		editing = null;
		removing = null;
		problem = undefined;
	}

	function show(): void {
		const rect = button?.getBoundingClientRect();
		if (!rect) return;
		// Sotto il campo, o sopra se lì c'è più posto; mai più alto dello spazio che c'è.
		const below = innerHeight - rect.bottom - GAP * 2;
		const above = rect.top - GAP * 2;
		const up = below < Math.min(above, MAX_HEIGHT);
		place = {
			left: rect.left,
			top: up ? 'auto' : `${String(rect.bottom + GAP)}px`,
			bottom: up ? `${String(innerHeight - rect.top + GAP)}px` : 'auto',
			width: rect.width,
			height: Math.min(MAX_HEIGHT, up ? above : below)
		};
		reset();
		family = current;
		menu?.showPopover();
		void focusFirst();
	}

	function enter(name: string | null): void {
		reset();
		family = name;
		void focusFirst();
	}

	function choose(genre: string): void {
		value = genre;
		menu?.hidePopover();
		button?.focus();
	}

	function start(what: { adding?: boolean; editing?: string; removing?: string }): void {
		reset();
		adding = what.adding ?? false;
		editing = what.editing ?? null;
		removing = what.removing ?? null;
	}

	/** Si lascia stare: il focus torna sulla riga da cui si era partiti. */
	function cancel(): void {
		const back = editing ?? removing;
		reset();
		void focusOn((item) =>
			back === null ? item.dataset['add'] !== undefined : item.dataset['genre'] === back
		);
	}

	/** Invio nel campo: il genere nuovo entra e diventa quello del libro; quello rinominato resta dov'era. */
	async function save(text: string): Promise<void> {
		const name = text.trim();
		if (busy || shown === null) return;
		if (name === '') {
			problem = 'Scrivi il nome del genere.';
			return;
		}
		const old = editing;
		if (old === name) {
			cancel();
			return;
		}
		busy = true;
		const outcome = await (old === null
			? sendGenre('genere', { family: shown.name, name })
			: sendGenre('rinomina-genere', { old, name }));
		busy = false;
		if (!outcome.done) {
			problem = outcome.problem;
			return;
		}
		reset();
		if (old === null) {
			choose(outcome.name);
			return;
		}
		if (value === old) value = outcome.name;
		void focusOn((item) => item.dataset['genre'] === outcome.name);
	}

	async function remove(): Promise<void> {
		const name = removing;
		if (busy || name === null) return;
		busy = true;
		const outcome = await sendGenre('togli-genere', { name });
		busy = false;
		if (!outcome.done) {
			problem = outcome.problem;
			return;
		}
		reset();
		if (value === name) value = '';
		void focusFirst();
	}

	/** Le frecce sulla riga di un genere: a destra la matita e poi il cestino, a sinistra di nuovo la voce. */
	function moveAlongRow(event: KeyboardEvent, target: HTMLElement): boolean {
		const row = target.closest('.row');
		if (!row || (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft')) return false;
		const stops = [...row.querySelectorAll<HTMLElement>('[data-item], .tools button')];
		const at = stops.indexOf(target);
		if (event.key === 'ArrowLeft' && at === 0) return false;
		event.preventDefault();
		stops[Math.max(0, Math.min(stops.length - 1, at + (event.key === 'ArrowRight' ? 1 : -1)))]?.focus();
		return true;
	}

	/** La voce della riga in cui sta il focus, anche se il focus è sulla matita o sul cestino. */
	function rowItem(target: HTMLElement): HTMLElement {
		return target.closest('.row')?.querySelector<HTMLElement>('[data-item]') ?? target;
	}

	function onkeydown(event: KeyboardEvent): void {
		const target = event.target as HTMLElement;
		if (event.key === 'Tab') {
			menu?.hidePopover();
			return;
		}
		if (moveAlongRow(event, target)) return;
		const all = items();
		const at = all.indexOf(rowItem(target));
		const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
		if (step) {
			event.preventDefault();
			all[(at + step + all.length) % all.length]?.focus();
		} else if (event.key === 'ArrowLeft' && family !== null) {
			event.preventDefault();
			enter(null);
		} else if (event.key === 'Escape') {
			// Chiude il menu, non la scheda.
			event.preventDefault();
			event.stopPropagation();
			menu?.hidePopover();
			button?.focus();
		}
	}
</script>

<div class="field">
	<span class="label" id="{id}-label">{t('Genere')}</span>
	<input type="hidden" name="genre" {value} />
	<button
		bind:this={button}
		type="button"
		id="{id}-button"
		class={['select', { empty: value === '' }]}
		aria-labelledby="{id}-label {id}-button"
		aria-haspopup="menu"
		aria-expanded={open}
		aria-controls="{id}-menu"
		onclick={show}
	>
		{value || t('Nessuno')}
		<ArrowDown aria-hidden="true" />
	</button>
	{#if error}<span class="error">{tAny(error)}</span>{/if}
</div>

<div
	bind:this={menu}
	id="{id}-menu"
	class="menu menu-surface"
	role="menu"
	tabindex="-1"
	aria-label={shown ? `${t('Genere')}: ${shown.name}` : t('Genere')}
	popover="auto"
	style:left="{place.left}px"
	style:top={place.top}
	style:bottom={place.bottom}
	style:width="{place.width}px"
	style:max-height="{place.height}px"
	ontoggle={(event) => {
		open = event.newState === 'open';
		if (!open) reset();
	}}
	{onkeydown}
>
	{#if shown}
		<button
			type="button"
			class="menu-item head"
			role="menuitem"
			data-item
			onclick={() => {
				enter(null);
			}}
		>
			<Back aria-hidden="true" />
			{shown.name}
		</button>
		{#each shown.genres as genre (genre)}
			{#if editing === genre}
				<GenreNameInput
					label={t('Nuovo nome per {name}', { name: genre })}
					initial={genre}
					{busy}
					{problem}
					onconfirm={(name: string) => void save(name)}
					oncancel={cancel}
				/>
			{:else if removing === genre}
				<GenreRemoval
					{genre}
					books={list.use[genre] ?? 0}
					{busy}
					{problem}
					onconfirm={() => void remove()}
					oncancel={cancel}
				/>
			{:else}
				<div class="row" role="none">
					<button
						type="button"
						class="menu-item"
						role="menuitemradio"
						aria-checked={genre === value}
						data-item
						data-genre={genre}
						data-current={genre === value ? '' : undefined}
						onclick={() => {
							choose(genre);
						}}
					>
						<span class="tick">
							{#if genre === value}<Check aria-hidden="true" />{/if}
						</span>
						{genre}
					</button>
					<span class="tools" role="none">
						<button
							type="button"
							class="icon-btn"
							role="menuitem"
							tabindex="-1"
							aria-label={t('Rinomina {name}', { name: genre })}
							title={t('Rinomina')}
							onclick={() => {
								start({ editing: genre });
							}}
						>
							<Edit aria-hidden="true" />
						</button>
						<button
							type="button"
							class="icon-btn danger"
							role="menuitem"
							tabindex="-1"
							aria-label={t('Togli {name}', { name: genre })}
							title={t('Togli')}
							onclick={() => {
								start({ removing: genre });
							}}
						>
							<Delete aria-hidden="true" />
						</button>
					</span>
				</div>
			{/if}
		{/each}
		{#if adding}
			<GenreNameInput
				label={t('Nuovo genere in {name}', { name: shown.name })}
				initial=""
				{busy}
				{problem}
				onconfirm={(name: string) => void save(name)}
				oncancel={cancel}
			/>
		{:else}
			<button
				type="button"
				class="menu-item add"
				role="menuitem"
				data-item
				data-add
				onclick={() => {
					start({ adding: true });
				}}
			>
				<Add aria-hidden="true" />
				{t('Nuovo genere')}
			</button>
		{/if}
	{:else}
		<button
			type="button"
			class="menu-item"
			role="menuitemradio"
			aria-checked={value === ''}
			data-item
			data-current={value === '' ? '' : undefined}
			onclick={() => {
				choose('');
			}}
		>
			<span class="tick">
				{#if value === ''}<Check aria-hidden="true" />{/if}
			</span>
			{t('Nessuno')}
		</button>
		{#each list.families as { name } (name)}
			<button
				type="button"
				class="menu-item"
				role="menuitem"
				aria-haspopup="menu"
				data-item
				data-current={name === current ? '' : undefined}
				onclick={() => {
					enter(name);
				}}
			>
				<span class="tick"></span>
				<span class="name">{name}</span>
				{#if name === current}<span class="value">{value}</span>{/if}
				<Next aria-hidden="true" />
			</button>
		{/each}
	{/if}
</div>

<style>
	.select {
		display: flex;
		gap: 12px;
		align-items: center;
		justify-content: space-between;
		box-sizing: border-box;
		width: 100%;
		min-height: 56px;
		padding: 0 12px 0 16px;
		border: 1px solid var(--md-outline);
		border-radius: var(--md-shape-s);
		font-size: 16px;
		font-weight: 400;
		text-align: left;
		color: var(--md-on-surface);
		background: transparent;
		cursor: pointer;
	}

	.select:hover {
		border-color: var(--md-on-surface);
	}

	.select:focus-visible,
	.select[aria-expanded='true'] {
		border-color: var(--md-primary);
		outline: 1px solid var(--md-primary);
	}

	.select.empty {
		color: var(--md-on-surface-variant);
	}

	.select :global(svg) {
		flex: none;
		width: 24px;
		height: 24px;
		color: var(--md-on-surface-variant);
		transition: transform var(--md-duration-spatial) var(--md-spring-spatial);
	}

	.select[aria-expanded='true'] :global(svg) {
		transform: rotate(180deg);
	}

	.menu {
		position: fixed;
		inset: auto;
		box-sizing: border-box;
		margin: 0;
		padding: 8px 0;
		overflow: auto;
		border: 0;
		color: var(--md-on-surface);
	}

	.menu-item:focus-visible,
	.icon-btn:focus-visible {
		outline: 2px solid var(--md-primary);
		outline-offset: -2px;
	}

	.head {
		font-weight: 600;
		color: var(--md-primary);
	}

	.menu-item[aria-checked='true'] {
		font-weight: 600;
		color: var(--md-on-secondary-container);
		background: var(--md-secondary-container);
	}

	.name {
		flex: 1;
	}

	.value {
		font-size: 14px;
		color: var(--md-on-surface-variant);
	}

	.tick {
		display: grid;
		flex: none;
		place-items: center;
		width: 20px;
		height: 20px;
	}

	/* Un genere: la voce occupa la riga, matita e cestino compaiono a destra al passaggio. */
	.row {
		position: relative;
	}

	.row .menu-item {
		padding-right: 96px;
	}

	.row:hover .menu-item::before {
		opacity: 0.08;
	}

	.tools {
		position: absolute;
		top: 4px;
		right: 8px;
		display: flex;
		opacity: 0;
		transition: opacity var(--md-duration-state) var(--md-ease-effects);
	}

	.row:hover .tools,
	.row:focus-within .tools {
		opacity: 1;
	}

	/* Senza mouse (touch) non c'è passaggio: si vedono sempre. */
	@media (hover: none) {
		.tools {
			opacity: 1;
		}
	}

	.tools .danger {
		color: var(--md-error);
	}

	.add,
	.add :global(svg) {
		color: var(--md-primary);
	}
</style>
