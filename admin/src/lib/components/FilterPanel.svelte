<!--
  Il chip "Filtri" con il suo menu Material: prima scegli il filtro, poi il valore. I due pannelli scorrono
  di lato e il menu cambia altezza con la stessa molla dell'app.
-->
<script lang="ts">
	import { tick } from 'svelte';
	import { onClickOutside } from 'runed';
	import { t } from '#lib/i18n/index.ts';
	import Tune from '~icons/material-symbols/tune-rounded';
	import ArrowDown from '~icons/material-symbols/arrow-drop-down-rounded';
	import Next from '~icons/material-symbols/chevron-right-rounded';
	import Back from '~icons/material-symbols/arrow-back-rounded';
	import Check from '~icons/material-symbols/check-rounded';
	import type { Text } from '#lib/i18n/translate.ts';
	import {
		activeFilters,
		defaultCriteria,
		LETTERS,
		STATUS_FILTERS,
		type Criteria
	} from '#lib/library/criteria.ts';

	interface Props {
		criteria: Criteria;
		/** Iniziali dei cognomi presenti in catalogo: le altre lettere sono spente. */
		letters: string[];
		/** I generi presenti in catalogo: il filtro propone solo quelli. */
		genres: string[];
		open: boolean;
		onchange: (criteria: Criteria) => void;
	}

	let { criteria, letters, genres, open = $bindable(), onchange }: Props = $props();

	type Key = 'status' | 'genre' | 'letter' | 'recent';
	interface Option {
		label: string;
		changes: Partial<Criteria>;
		selected: boolean;
		dot?: string;
	}

	const KEYS: Key[] = ['status', 'genre', 'letter', 'recent'];
	const TITLE: Record<Key, Text> = {
		status: 'Stato',
		genre: 'Genere',
		letter: 'Lettera dell’autore',
		recent: 'Arrivo'
	};
	// Gli stessi colori delle pillole di stato nella tabella.
	const STATUS_DOT: Record<Criteria['status'], string | undefined> = {
		all: undefined,
		available: 'var(--md-success)',
		loan: 'var(--md-secondary)',
		late: 'var(--md-error)'
	};
	const ITEM_HEIGHT = 56;
	const OPTION_HEIGHT = 48;
	const PANE_CHROME = 64;
	const LETTER_GRID_HEIGHT = 232;

	let box: HTMLElement | undefined = $state();
	let openKey: Key | null = $state(null);
	let track: HTMLElement | undefined = $state();
	/** Resta valorizzato mentre il pannello scorre indietro, così non si svuota a metà animazione. */
	let shownKey: Key = $state('status');

	const count = $derived(activeFilters(criteria));
	const options = $derived(optionsFor(shownKey));
	const menuHeight = $derived.by(() => {
		if (!openKey) return 16 + KEYS.length * ITEM_HEIGHT + (count > 0 ? 57 : 0);
		if (shownKey === 'letter') return PANE_CHROME + OPTION_HEIGHT + LETTER_GRID_HEIGHT;
		return PANE_CHROME + options.length * OPTION_HEIGHT;
	});

	onClickOutside(
		() => box,
		() => {
			open = false;
		}
	);

	function optionsFor(key: Key): Option[] {
		switch (key) {
			case 'status':
				return STATUS_FILTERS.map(({ value, label }) => ({
					label: t(label),
					changes: { status: value },
					selected: criteria.status === value,
					...(STATUS_DOT[value] ? { dot: STATUS_DOT[value] } : {})
				}));
			case 'genre':
				return ['all', ...genres].map((genre) => ({
					label: genre === 'all' ? t('Tutti') : genre,
					changes: { genre },
					selected: criteria.genre === genre
				}));
			case 'letter':
				return [];
			case 'recent':
				return [
					{ label: t('Sempre'), changes: { recent: false }, selected: !criteria.recent },
					{ label: t('Ultimi 30 giorni'), changes: { recent: true }, selected: criteria.recent }
				];
		}
	}

	function valueOf(key: Key): string {
		if (key === 'letter') return criteria.letter ?? t('Tutte');
		return optionsFor(key).find((option) => option.selected)?.label ?? '';
	}

	function isSet(key: Key): boolean {
		return key === 'letter' ? criteria.letter !== null : !(optionsFor(key)[0]?.selected ?? true);
	}

	/**
	 * Si riapre sempre dal primo livello: il menu ci torna mentre è ancora chiuso e invisibile, senza
	 * animazione, e solo dopo compare. Così non si vede mai scorrere indietro dal sottomenu.
	 */
	async function toggle(): Promise<void> {
		if (!open) {
			openKey = null;
			await tick();
			// Il browser deve registrare il primo livello prima dell'apertura, o anima i due passaggi insieme.
			track?.getBoundingClientRect();
		}
		open = !open;
	}

	function showOptions(key: Key): void {
		openKey = key;
		shownKey = key;
	}

	function apply(changes: Partial<Criteria>): void {
		onchange({ ...criteria, ...changes });
		openKey = null;
		open = false;
	}

	function reset(): void {
		const { query, group } = criteria;
		onchange({ ...defaultCriteria(), query, group });
		open = false;
	}
</script>

<span class="box" bind:this={box}>
	<button
		type="button"
		class="chip"
		onclick={() => void toggle()}
		aria-haspopup="menu"
		aria-expanded={open}
		aria-pressed={count > 0}
		aria-label={count > 0 ? t('Filtri {n} attivi', { n: count }) : t('Filtri')}
	>
		<Tune aria-hidden="true" />
		{t('Filtri')}
		{#if count > 0}<span class="badge" aria-hidden="true">{count}</span>{/if}
		<span class={['arrow', { flipped: open }]}><ArrowDown aria-hidden="true" /></span>
	</button>

	<span
		class={['menu menu-surface', { open }]}
		role="menu"
		aria-label={t('Filtri')}
		style:height="{menuHeight}px"
		inert={!open}
	>
		<span class={['track', { 'showing-options': openKey !== null }]} bind:this={track}>
			<span class="pane" inert={openKey !== null}>
				{#each KEYS as key (key)}
					<button
						type="button"
						role="menuitem"
						class="menu-item two-lines"
						onclick={() => {
							showOptions(key);
						}}
					>
						<span class="text">
							<span class="label">{t(TITLE[key])}</span>
							<span class={['value', { set: isSet(key) }]}>{valueOf(key)}</span>
						</span>
						<Next aria-hidden="true" />
					</button>
				{/each}
				{#if count > 0}
					<button type="button" role="menuitem" class="menu-item reset" onclick={reset}>
						{t('Azzera filtri')}
					</button>
				{/if}
			</span>

			<span class="pane" inert={openKey === null}>
				<button
					type="button"
					role="menuitem"
					class="menu-item back"
					onclick={() => {
						openKey = null;
					}}
				>
					<Back aria-hidden="true" />
					{t(TITLE[shownKey])}
				</button>
				{#if shownKey === 'letter'}
					<button
						type="button"
						role="menuitemradio"
						aria-checked={criteria.letter === null}
						class={['menu-item option', { selected: criteria.letter === null }]}
						onclick={() => {
							apply({ letter: null });
						}}
					>
						<span class="text">{t('Tutte le lettere')}</span>
						{#if criteria.letter === null}<Check aria-hidden="true" />{/if}
					</button>
					<span class="letters">
						{#each LETTERS as letter (letter)}
							<button
								type="button"
								role="menuitemradio"
								aria-checked={criteria.letter === letter}
								aria-label={t('Autori con il cognome in {letter}', { letter })}
								class={['letter', { selected: criteria.letter === letter }]}
								disabled={!letters.includes(letter)}
								onclick={() => {
									apply({ letter });
								}}
							>
								{letter}
							</button>
						{/each}
					</span>
				{:else}
					{#each options as option (option.label)}
						<button
							type="button"
							role="menuitemradio"
							aria-checked={option.selected}
							class={['menu-item option', { selected: option.selected }]}
							onclick={() => {
								apply(option.changes);
							}}
						>
							<span class="text">
								{#if option.dot}
									<span class="dot" aria-hidden="true" style:background={option.dot}></span>
								{/if}
								{option.label}
							</span>
							{#if option.selected}<Check aria-hidden="true" />{/if}
						</button>
					{/each}
				{/if}
			</span>
		</span>
	</span>
</span>

<style>
	.box {
		position: relative;
		display: inline-flex;
	}

	.badge {
		display: inline-grid;
		place-items: center;
		min-width: 20px;
		height: 20px;
		padding: 0 6px;
		box-sizing: border-box;
		border-radius: var(--md-shape-full);
		font-size: 12px;
		font-weight: 700;
		color: var(--md-on-primary);
		background: var(--md-primary);
	}

	.arrow {
		display: flex;
		margin-right: -8px;
		transition: transform var(--md-duration-spatial) var(--md-spring-spatial);
	}

	.arrow.flipped {
		transform: rotate(180deg);
	}

	.menu {
		position: absolute;
		top: calc(100% + 8px);
		left: 0;
		z-index: 20;
		width: 288px;
		visibility: hidden;
		opacity: 0;
		transform: translateY(-8px) scale(0.96);
		transform-origin: top left;
		transition:
			opacity var(--md-duration-effects) var(--md-ease-effects),
			transform var(--md-duration-spatial) var(--md-spring-spatial),
			height var(--md-duration-spatial) var(--md-spring-spatial),
			visibility 0s linear var(--md-duration-effects);
	}

	.menu.open {
		visibility: visible;
		opacity: 1;
		transform: none;
		transition-delay: 0s;
	}

	.track {
		display: flex;
		align-items: flex-start;
		width: 200%;
		transition: transform var(--md-duration-spatial) var(--md-spring-spatial);
	}

	.track.showing-options {
		transform: translateX(-50%);
	}

	/* Da chiuso niente altezza né scorrimento animati: il ritorno al primo livello resta invisibile. */
	.menu:not(.open) {
		transition-property: opacity, transform, visibility;
	}

	.menu:not(.open) .track {
		transition: none;
	}

	.pane {
		display: flex;
		flex-direction: column;
		width: 50%;
		padding: 8px 0;
	}

	.two-lines {
		min-height: 56px;
	}

	.text {
		display: flex;
		flex: 1;
		flex-direction: column;
		line-height: 20px;
	}

	.label {
		font-weight: 600;
	}

	.value {
		font-size: 13px;
		color: var(--md-on-surface-variant);
	}

	.value.set {
		color: var(--md-primary);
	}

	.reset {
		margin-top: 8px;
		border-top: 1px solid var(--md-outline-variant);
		font-weight: 600;
		color: var(--md-primary);
	}

	.back {
		margin-bottom: 8px;
		border-bottom: 1px solid var(--md-outline-variant);
		font-weight: 600;
		color: var(--md-on-surface-variant);
	}

	.option .text {
		flex-direction: row;
		gap: 12px;
		align-items: center;
	}

	.option.selected {
		font-weight: 600;
		color: var(--md-on-secondary-container);
		background: var(--md-secondary-container);
	}

	.option.selected :global(svg) {
		color: var(--md-on-secondary-container);
	}

	.dot {
		flex: none;
		width: 10px;
		height: 10px;
		border-radius: 50%;
	}

	.letters {
		display: grid;
		grid-template-columns: repeat(6, 1fr);
		gap: 4px;
		padding: 8px 12px;
	}

	.letter {
		height: 40px;
		padding: 0;
		border: 0;
		border-radius: var(--md-shape-full);
		font-size: 14px;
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

	.letter:hover:not(:disabled) {
		background: color-mix(in srgb, var(--md-on-surface) 8%, transparent);
	}

	.letter.selected {
		border-radius: var(--md-shape-s);
		color: var(--md-on-primary);
		background: var(--md-primary);
	}
</style>
