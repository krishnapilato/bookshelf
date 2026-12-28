<!-- One choice at a time, with the current value and the command to go back. -->
<script lang="ts">
	import { tick } from 'svelte';
	import { onClickOutside } from 'runed';
	import Expand from '~icons/material-symbols/arrow-drop-down-rounded';
	import Back from '~icons/material-symbols/arrow-back-rounded';
	import Next from '~icons/material-symbols/chevron-right-rounded';
	import Tune from '~icons/material-symbols/tune-rounded';
	import {
		activeFilterLabels,
		ALL,
		FILTER_KEYS,
		FILTER_OPTIONS,
		LETTERS,
		noFilters,
		type FilterKey,
		type Filters
	} from '#lib/catalog/filters.ts';
	import { localizedText } from '#lib/text.ts';
	import FilterOption from './FilterOption.svelte';
	import { genreFamilies } from '#lib/catalog/genres.ts';

	interface Props {
		filters: Filters;
		open: boolean;
		/** Initials of the surnames in the catalog: the other letters are off. */
		letters: string[];
		/** Only the genres in the catalogue. */
		genres: string[];
		onchange: (filters: Filters) => void;
	}

	let { filters, open = $bindable(), letters, genres, onchange }: Props = $props();

	let box: HTMLElement | undefined = $state();
	let openKey: FilterKey | null = $state(null);
	/** The value panel: it flows on its own, and it always reopens from the beginning. */
	let values: HTMLElement | undefined = $state();
	let trigger: HTMLButtonElement | undefined = $state();
	let previous: HTMLButtonElement | undefined;
	const shownKey = $derived.by((): FilterKey => openKey ?? 'genre');
	const families = $derived(
		genreFamilies(genres)
			.map((family) => ({
				...family,
				genres: family.genres.filter((genre) => genres.includes(genre) && genre !== ALL)
			}))
			.filter((family) => family.genres.length > 0)
	);
	const active = $derived(activeFilterLabels(filters));
	/**
	 * For those who use a screen reader: which filters are active. In view there is always and only the name of
	 * the menu.
	 */
	const label = $derived(active.length === 0 ? $localizedText.filters.none : active.join(' · '));
	function back(): void {
		openKey = null;
		void tick().then(() => previous?.focus());
	}

	function keys(event: KeyboardEvent): void {
		if (!open) return;
		if (event.key === 'Escape') {
			event.preventDefault();
			event.stopPropagation();
			if (openKey) back();
			else {
				open = false;
				trigger?.focus();
			}
			return;
		}
		if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
		event.preventDefault();
		const buttons = [
			...(box?.querySelectorAll<HTMLButtonElement>('.pane:not([hidden]) button:enabled') ?? [])
		];
		const at = buttons.findIndex((button) => button === document.activeElement);
		const next =
			event.key === 'Home'
				? 0
				: event.key === 'End'
					? buttons.length - 1
					: at + (event.key === 'ArrowDown' ? 1 : -1);
		buttons[(next + buttons.length) % buttons.length]?.focus();
	}
	onClickOutside(
		() => box,
		() => {
			open = false;
		}
	);

	function toggle(): void {
		openKey = null;
		open = !open;
		if (open)
			void tick().then(() => box?.querySelector<HTMLButtonElement>('.item')?.focus({ preventScroll: true }));
	}

	function showOptions(key: FilterKey, button: HTMLButtonElement): void {
		previous = button;
		openKey = key;
		void tick().then(() => {
			values?.scrollTo({ top: 0 });
			values?.querySelector<HTMLButtonElement>('.back')?.focus({ preventScroll: true });
		});
	}

	function apply(next: Filters): void {
		trigger?.focus();
		onchange(next);
		openKey = null;
		open = false;
	}
</script>

{#snippet choice(option: string)}
	<FilterOption
		option={option === ALL
			? shownKey === 'genre'
				? $localizedText.filters.allGenres
				: $localizedText.filters.allYears
			: option}
		selected={filters[shownKey] === option}
		onchoose={() => {
			apply({ ...filters, [shownKey]: option });
		}}
	/>
{/snippet}

<svelte:window onkeydown={keys} />
<span
	class="box"
	bind:this={box}
	onfocusout={(event) => {
		if (event.relatedTarget instanceof Node && !box?.contains(event.relatedTarget)) open = false;
	}}
>
	<button
		type="button"
		class="trigger"
		bind:this={trigger}
		onclick={toggle}
		aria-haspopup="menu"
		aria-expanded={open}
		aria-label="{$localizedText.filters.name}: {label}"
	>
		<!-- The icon appears on the phone, where the commands are under the field. -->
		<Tune class="trigger-icon" aria-hidden="true" />
		<span class="trigger-label">{$localizedText.filters.name}</span>
		{#if active.length > 0}<span class="badge" aria-hidden="true">{active.length}</span>{/if}
		<span class={['chevron', { flipped: open }]}>
			<Expand aria-hidden="true" />
		</span>
	</button>

	<span class={['menu', { open }]} role="menu" aria-label={$localizedText.filters.name} inert={!open}>
		<span class={['track', { 'showing-options': openKey !== null }]}>
			<span class="pane" hidden={openKey !== null}>
				{#each FILTER_KEYS as key (key)}
					<button
						type="button"
						role="menuitem"
						class="item"
						onclick={(event) => {
							showOptions(key, event.currentTarget);
						}}
					>
						<span class="item-text">
							<span class="item-label">{$localizedText.filters[key]}</span>
							<span class={['item-value', { set: filters[key] !== ALL }]}>
								{filters[key] === ALL ? $localizedText.filters.hints[key] : filters[key]}
							</span>
						</span>
						<Next aria-hidden="true" />
					</button>
				{/each}
				{#if active.length > 0}
					<button
						type="button"
						class="reset"
						onclick={() => {
							apply(noFilters());
						}}
					>
						{$localizedText.filters.reset}
					</button>
				{/if}
			</span>

			<span class="pane" hidden={openKey === null} bind:this={values}>
				<button type="button" class="back" onclick={back} aria-label={$localizedText.filters[shownKey]}>
					<Back aria-hidden="true" />
					{$localizedText.filters.back} <strong>{$localizedText.filters[shownKey]}</strong>
				</button>
				{#if shownKey === 'letter'}
					<FilterOption
						option={$localizedText.filters.allLetters}
						selected={filters.letter === ALL}
						onchoose={() => {
							apply({ ...filters, letter: ALL });
						}}
					/>
					<span class="letters">
						{#each LETTERS as letter (letter)}
							<button
								type="button"
								role="menuitemradio"
								aria-checked={filters.letter === letter}
								aria-label={$localizedText.filters.surnamesIn(letter)}
								class={['letter', { selected: filters.letter === letter }]}
								disabled={!letters.includes(letter)}
								onclick={() => {
									apply({ ...filters, letter });
								}}
							>
								{letter}
							</button>
						{/each}
					</span>
				{:else if shownKey === 'genre'}
					{@render choice(ALL)}
					{#each families as family (family.name)}
						<span class="family">{family.name}</span>
						{#each family.genres as genre (genre)}
							{@render choice(genre)}
						{/each}
					{/each}
				{:else}
					{#each FILTER_OPTIONS[shownKey] as option (option)}
						{@render choice(option)}
					{/each}
				{/if}
			</span>
		</span>
	</span>
</span>

<style>
	.box {
		position: relative;
		display: flex;
		align-items: center;
	}

	.trigger {
		position: relative;
		display: flex;
		gap: 4px;
		align-items: center;
		min-height: 48px;
		max-width: 220px;
		padding: 0 8px 0 16px;
		overflow: hidden;
		border: 0;
		border-radius: var(--md-shape-full);
		font-size: calc(16px * var(--ui-scale));
		font-weight: 600;
		white-space: nowrap;
		color: var(--md-on-surface);
		background: transparent;
		cursor: pointer;
		transition: background-color var(--md-duration-state) var(--md-ease-effects);
	}

	.trigger:hover,
	.trigger[aria-expanded='true'] {
		background: color-mix(in srgb, var(--md-on-surface) 8%, transparent);
	}

	.trigger-label {
		flex: 0 1 auto;
		min-width: 0;
		padding-right: 0.15em;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.trigger :global(.trigger-icon) {
		display: none;
		flex: none;
		width: 24px;
		height: 24px;
	}

	.badge {
		display: grid;
		place-items: center;
		min-width: 18px;
		height: 18px;
		padding: 0 5px;
		box-sizing: border-box;
		border-radius: var(--md-shape-full);
		font-size: 11px;
		font-weight: 700;
		color: var(--md-on-primary);
		background: var(--md-primary);
	}

	/* On the phone the commands have a line of them: the icon and the word, in a pill to touch. */
	@media (width <= 560px) and (height > 500px) {
		.trigger {
			gap: 8px;
			padding: 0 12px 0 16px;
			background: var(--md-surface-container-high);
		}

		.trigger :global(.trigger-icon) {
			display: block;
		}
	}

	.chevron {
		display: flex;
		flex: none;
		color: var(--md-on-surface-variant);
		transition: transform var(--md-duration-spatial) var(--md-spring-spatial);
	}

	.chevron :global(svg) {
		width: 24px;
		height: 24px;
	}

	.chevron.flipped {
		transform: rotate(180deg);
	}

	.menu {
		position: absolute;
		top: calc(100% + 14px);
		right: -10px;
		z-index: 20;
		width: min(370px, 100vw - 32px);
		overflow: clip;
		border-radius: var(--md-shape-m);
		background: var(--md-surface-container-lowest);
		box-shadow:
			0 10px 40px rgb(22 37 65 / 21%),
			0 0 0 1px var(--md-outline-variant);
		display: none;
	}

	.menu.open {
		display: block;
		isolation: isolate;
	}

	.pane:not([hidden]) {
		display: flex;
		flex-direction: column;
		max-height: min(480px, 60dvh, 100dvh - 200px);
		overflow: hidden auto;
		overscroll-behavior: contain;
		animation: reveal 160ms ease-out;
	}

	.pane > * {
		flex: none;
	}

	.pane :global(button:focus-visible) {
		outline-offset: -4px;
	}

	@keyframes reveal {
		from {
			opacity: 0.85;
			translate: 0 -4px;
		}
	}

	@media (height <= 500px) {
		.pane:not([hidden]) {
			max-height: calc(100dvh - 90px);
		}
	}

	@media (width <= 560px) and (height > 500px) {
		.menu {
			right: 0;
		}
	}

	.item,
	.back,
	.reset {
		position: relative;
		display: flex;
		align-items: center;
		padding: 0 20px;
		border: 0;
		text-align: left;
		color: var(--md-on-surface);
		background: transparent;
		cursor: pointer;
		transition: background-color var(--md-duration-state) var(--md-ease-effects);
	}

	.item :global(svg),
	.back :global(svg) {
		flex: none;
		width: 20px;
		height: 20px;
		color: var(--md-on-surface-variant);
	}

	.item {
		gap: 16px;
		min-height: 80px;
		border-bottom: 1px solid var(--md-outline-variant);
		font-size: calc(19px * var(--ui-scale));
	}

	.item-text {
		display: flex;
		flex: 1;
		flex-direction: column;
		line-height: 1.25;
	}

	.item-label {
		font-weight: 600;
	}

	.item-value {
		font-size: 16px;
		margin-top: 5px;
		overflow-wrap: anywhere;
		color: var(--md-on-surface-variant);
	}

	.item-value.set {
		color: var(--md-primary);
	}

	.reset {
		min-height: 52px;
		margin-top: 4px;
		border-top: 1px solid var(--md-outline-variant);
		font-size: calc(16px * var(--ui-scale));
		font-weight: 600;
		color: var(--md-primary);
	}

	.back {
		position: sticky;
		top: 0;
		justify-content: space-between;
		z-index: 1;
		gap: 10px;
		min-height: 52px;
		border-bottom: 1px solid var(--md-outline-variant);
		font-size: calc(16px * var(--ui-scale));
		font-weight: 600;
		color: var(--md-on-surface-variant);
	}

	.family {
		display: flex;
		align-items: end;
		min-height: 44px;
		padding: 0 20px 4px;
		box-sizing: border-box;
		font-size: calc(16px * var(--ui-scale));
		font-weight: 600;
		color: var(--md-primary);
	}

	.letters {
		display: grid;
		grid-template-columns: repeat(5, 1fr);
		gap: 4px;
		padding: 8px 14px 12px;
	}

	.letter {
		height: 48px;
		padding: 0;
		border: 0;
		border-radius: var(--md-shape-full);
		font-size: calc(19px * var(--ui-scale));
		font-weight: 600;
		color: var(--md-on-surface);
		background: transparent;
		cursor: pointer;
		transition:
			background-color var(--md-duration-state) var(--md-ease-effects),
			border-radius var(--md-duration-spatial) var(--md-spring-spatial);
	}

	.letter:disabled {
		color: color-mix(in srgb, var(--md-on-surface) 38%, transparent);
		cursor: default;
	}

	.item:hover,
	.letter:not(:disabled, .selected):hover,
	.reset:hover {
		background: color-mix(in srgb, var(--md-on-surface) 8%, transparent);
	}

	.letter.selected {
		border-radius: var(--md-shape-s);
		color: var(--md-on-primary);
		background: var(--md-primary);
	}

	.back,
	.back:hover {
		background: var(--md-surface-container);
	}

	.back:hover {
		color: var(--md-on-surface);
	}
</style>
