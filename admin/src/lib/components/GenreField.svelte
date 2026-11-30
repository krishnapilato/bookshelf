<!--
  Il genere del libro, in due passi come il menu Filtri: prima la famiglia, poi il genere. Si apre già sulla
  famiglia del genere scelto. Il menu sta nel "top layer" (popover), così la scheda che scorre non lo taglia.
-->
<script lang="ts">
	import { tick } from 'svelte';
	import ArrowDown from '~icons/material-symbols/arrow-drop-down-rounded';
	import Back from '~icons/material-symbols/arrow-back-rounded';
	import Check from '~icons/material-symbols/check-rounded';
	import Next from '~icons/material-symbols/chevron-right-rounded';
	import { GENRE_FAMILIES, type Genre } from '#lib/library/types.ts';

	interface Props {
		value: string;
		error: string | undefined;
	}

	let { value = $bindable(), error }: Props = $props();

	const GAP = 4;
	const MAX_HEIGHT = 360;
	const id = $props.id();
	let button: HTMLButtonElement | undefined = $state();
	let menu: HTMLElement | undefined = $state();
	let open = $state(false);
	let family: string | null = $state(null);
	let place = $state({ left: 0, top: 'auto', bottom: 'auto', width: 0, height: 0 });

	const current = $derived(
		GENRE_FAMILIES.find(({ genres }) => (genres as readonly string[]).includes(value))?.name ?? null
	);
	const shown = $derived(GENRE_FAMILIES.find(({ name }) => name === family) ?? null);

	function items(): HTMLElement[] {
		return [...(menu?.querySelectorAll<HTMLElement>('button') ?? [])];
	}

	/** Dopo il disegno: il focus va sulla voce scelta, o sulla prima. */
	async function focusFirst(): Promise<void> {
		await tick();
		const all = items();
		(all.find((item) => item.dataset['current'] !== undefined) ?? all[0])?.focus();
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
		family = current;
		menu?.showPopover();
		void focusFirst();
	}

	function enter(name: string | null): void {
		family = name;
		void focusFirst();
	}

	function choose(genre: Genre | ''): void {
		value = genre;
		menu?.hidePopover();
		button?.focus();
	}

	function onkeydown(event: KeyboardEvent): void {
		const all = items();
		const at = all.indexOf(document.activeElement as HTMLElement);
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
		} else if (event.key === 'Tab') {
			menu?.hidePopover();
		}
	}
</script>

<div class="field">
	<span id="{id}-label">Genere</span>
	<input type="hidden" name="genre" {value} />
	<button
		bind:this={button}
		type="button"
		id="{id}-button"
		class="select"
		class:empty={value === ''}
		aria-labelledby="{id}-label {id}-button"
		aria-haspopup="menu"
		aria-expanded={open}
		aria-controls="{id}-menu"
		onclick={show}
	>
		{value || 'Nessuno'}
		<ArrowDown aria-hidden="true" />
	</button>
	{#if error}<span class="error">{error}</span>{/if}
</div>

<div
	bind:this={menu}
	id="{id}-menu"
	class="menu menu-surface"
	role="menu"
	tabindex="-1"
	aria-label={shown ? `Genere: ${shown.name}` : 'Genere'}
	popover="auto"
	style:left="{place.left}px"
	style:top={place.top}
	style:bottom={place.bottom}
	style:width="{place.width}px"
	style:max-height="{place.height}px"
	ontoggle={(event) => (open = event.newState === 'open')}
	{onkeydown}
>
	{#if shown}
		<button
			type="button"
			class="menu-item head"
			role="menuitem"
			onclick={() => {
				enter(null);
			}}
		>
			<Back aria-hidden="true" />
			{shown.name}
		</button>
		{#each shown.genres as genre (genre)}
			<button
				type="button"
				class="menu-item"
				role="menuitemradio"
				aria-checked={genre === value}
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
		{/each}
	{:else}
		<button
			type="button"
			class="menu-item"
			role="menuitemradio"
			aria-checked={value === ''}
			data-current={value === '' ? '' : undefined}
			onclick={() => {
				choose('');
			}}
		>
			<span class="tick">
				{#if value === ''}<Check aria-hidden="true" />{/if}
			</span>
			Nessuno
		</button>
		{#each GENRE_FAMILIES as { name } (name)}
			<button
				type="button"
				class="menu-item"
				role="menuitem"
				aria-haspopup="menu"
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
	.field {
		margin: 0;
	}

	.select {
		display: flex;
		gap: 12px;
		align-items: center;
		justify-content: space-between;
		box-sizing: border-box;
		width: 100%;
		min-height: 48px;
		padding: 0 12px 0 14px;
		border: 1px solid var(--md-outline);
		border-radius: var(--md-shape-s);
		font: inherit;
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

	.menu-item:focus-visible {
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
</style>
