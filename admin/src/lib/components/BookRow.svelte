<!--
  Un libro: la scheda bianca dell'app con il suo dorso. È un link alla sua scheda, così funziona anche
  con un clic arrivato prima che la pagina sia pronta, su un computer lento.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import Next from '~icons/material-symbols/chevron-right-rounded';
	import Spine from './Spine.svelte';
	import { lang, t } from '#lib/i18n/index.ts';
	import { STATUS_LABEL, statusNote } from '#lib/library/format.ts';
	import type { Entry } from '#lib/library/types.ts';

	interface Props {
		entry: Entry;
		today: string;
		/** I parametri dell'indirizzo con la scheda di questo libro aperta. */
		query: string;
		open: boolean;
		onopen: () => void;
	}

	let { entry, today, query, open, onopen }: Props = $props();

	const note = $derived(statusNote(entry, today, lang()));
</script>

<a
	href={resolve(`/?${query}`)}
	id="riga-{entry.book.id}"
	class={['row card', { open }]}
	aria-haspopup="dialog"
	data-sveltekit-reset="false"
	data-sveltekit-replacestate
	onclick={onopen}
>
	<Spine book={entry.book} />
	<span class="book">
		<span class="title">{entry.book.title}</span>
		<span class="byline">{entry.book.author || t('Autore da completare')}</span>
	</span>
	{#if entry.status !== 'available'}
		<span class="status">
			{#if note}
				<!-- Prima chi, in evidenza; sotto, quando. -->
				<span class={['note', { urgent: note.urgent }]}>
					{#if note.who}<strong>{note.who}</strong>{/if}
					<span>{note.when}</span>
				</span>
			{/if}
			<span class="status-pill {entry.status}">{t(STATUS_LABEL[entry.status])}</span>
		</span>
	{:else}
		<!-- Sullo scaffale è la norma: si dice solo a chi ascolta. -->
		<span class="sr-only">{t('Disponibile')}</span>
	{/if}
	{#if entry.book.state === 'completing'}
		<!-- Appena registrato dall'app: il proxy completa i dati. -->
		<span class="meta"><span class="state-pill">{t('In arrivo…')}</span></span>
	{:else}
		<span class="meta">
			<span class="genre">{entry.book.genres.join(' · ')}</span>
			<span class="year">{entry.book.year ?? ''}</span>
		</span>
	{/if}
	<Next class="next" aria-hidden="true" />
</a>

<style>
	.row {
		position: relative;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto 132px 24px;
		gap: 20px;
		align-items: center;
		width: 100%;
		height: 100%;
		min-height: 60px;
		padding: 0 16px 0 20px;
		overflow: hidden;
		border: 0;
		box-sizing: border-box;
		color: var(--md-on-surface);
		text-align: left;
		text-decoration: none;
		cursor: pointer;
		transition:
			box-shadow var(--md-duration-effects) var(--md-ease-effects),
			scale var(--md-duration-spatial) var(--md-spring-touch);
	}

	/* Coperta per metà, di una scheda in pila resta solo il bordo. */
	.row > :global(*) {
		opacity: calc(2 - 2 * var(--deep, 0));
	}

	.row::before {
		position: absolute;
		inset: 0;
		content: '';
		background: var(--md-on-surface);
		opacity: 0;
		transition: opacity var(--md-duration-state) var(--md-ease-effects);
	}

	.row:hover {
		box-shadow: var(--md-elevation-1);
	}

	.row:hover::before {
		opacity: 0.04;
	}

	/* Cede un poco sotto il dito e torna su, come nell'app. */
	.row:active {
		scale: 0.98;
	}

	.row.open {
		box-shadow: inset 0 0 0 2px var(--md-primary);
	}

	.row :global(.place) {
		transition: transform var(--md-duration-spatial) var(--md-spring-spatial);
	}

	/* Il dorso si sporge dallo scaffale. */
	.row:hover :global(.place) {
		transform: translateY(-3px) rotate(-3deg);
	}

	.book {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.title {
		overflow: hidden;
		font-size: 16px;
		font-weight: 500;
		line-height: 24px;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	/* Genere e anno, uno sotto l'altro: i due dati con cui si riconosce un'edizione. */
	.meta {
		display: flex;
		grid-column: 4;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
		text-align: right;
	}

	.year {
		font-variant-numeric: tabular-nums;
	}

	.byline,
	.year,
	.genre {
		overflow: hidden;
		font-size: 14px;
		color: var(--md-on-surface-variant);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.state-pill {
		align-self: end;
		padding: 2px 10px;
		border-radius: var(--md-shape-full);
		font-size: 12px;
		font-weight: 600;
		line-height: 20px;
		white-space: nowrap;
		color: var(--md-on-primary-container);
		background: var(--md-primary-container);
		animation: breathe-text 1.6s var(--md-ease-effects) infinite alternate;
	}

	@keyframes breathe-text {
		to {
			opacity: 0.55;
		}
	}

	.status {
		display: flex;
		gap: 14px;
		align-items: center;
		min-width: 0;
	}

	.note {
		display: flex;
		flex-direction: column;
		min-width: 0;
		max-width: 220px;
		text-align: right;
		font-size: 13px;
		line-height: 18px;
		color: var(--md-on-surface-variant);
	}

	.note strong,
	.note span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.note strong {
		font-size: 14px;
		font-weight: 600;
		line-height: 20px;
		color: var(--md-on-surface);
	}

	.note.urgent span {
		font-weight: 600;
		color: var(--md-error);
	}

	.row :global(.next) {
		grid-column: 5;
		width: 24px;
		height: 24px;
		color: var(--md-on-surface-variant);
		transition: transform var(--md-duration-spatial) var(--md-spring-spatial);
	}

	.row:hover :global(.next) {
		transform: translateX(4px);
	}

	/* Finestra stretta o zoom al 200%: prima il titolo; quando torna si legge nella scheda. */
	@media (width <= 900px) {
		.row {
			grid-template-columns: auto minmax(0, 1fr) auto 96px 24px;
			gap: 12px;
		}

		.note {
			display: none;
		}
	}

	@media (width <= 560px) {
		.meta {
			display: none;
		}

		.row {
			grid-template-columns: auto minmax(0, 1fr) auto 0 24px;
			gap: 8px;
		}
	}
</style>
