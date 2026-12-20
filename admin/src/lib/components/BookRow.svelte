<!--
  Un libro: la scheda bianca dell'app con il suo dorso. È un link alla sua scheda, così funziona anche
  con un clic arrivato prima che la pagina sia pronta, su un computer lento.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import Next from '~icons/material-symbols/chevron-right-rounded';
	import Spine from './Spine.svelte';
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

	const note = $derived(statusNote(entry, today));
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
		<span class="byline">{entry.book.author || 'Autore da completare'}</span>
	</span>
	<span class="year">{entry.book.year ?? ''}</span>
	{#if entry.book.state !== 'completing'}
		<span class="genre">{entry.book.genres.join(' · ') || '—'}</span>
	{:else}
		<!-- Appena registrato dall'app: il proxy completa i dati. -->
		<span class="state-pill">In arrivo…</span>
	{/if}
	<span class="status">
		<span class="status-pill {entry.status}">{STATUS_LABEL[entry.status]}</span>
		{#if note}
			<!-- Prima chi o che cosa, in evidenza; sotto, quando. -->
			<span class={['note', { urgent: note.urgent }]}>
				{#if note.who}<strong>{note.who}</strong>{/if}
				<span>{note.when}</span>
			</span>
		{/if}
	</span>
	<Next class="next" aria-hidden="true" />
</a>

<style>
	.row {
		position: relative;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) 48px 120px 320px 24px;
		gap: 20px;
		align-items: center;
		width: 100%;
		padding: 10px 16px 10px 20px;
		overflow: hidden;
		border: 0;
		box-sizing: border-box;
		color: var(--md-on-surface);
		text-align: left;
		text-decoration: none;
		cursor: pointer;
		transition:
			box-shadow var(--md-duration-effects) var(--md-ease-effects),
			border-radius var(--md-duration-spatial) var(--md-spring-spatial);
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

	.row:active {
		border-radius: var(--md-shape-m);
	}

	.row.open {
		box-shadow: inset 0 0 0 2px var(--md-primary);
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
		font-weight: 600;
		line-height: 24px;
		text-overflow: ellipsis;
		white-space: nowrap;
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
		justify-self: start;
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
		width: 24px;
		height: 24px;
		color: var(--md-on-surface-variant);
		transition: transform var(--md-duration-spatial) var(--md-spring-spatial);
	}

	.row:hover :global(.next) {
		transform: translateX(4px);
	}

	/* Finestra stretta o zoom al 200%: prima il titolo; l'anno si legge nella scheda, la nota va sotto lo stato. */
	@media (width <= 900px) {
		.row {
			grid-template-columns: auto minmax(0, 1fr) 80px 150px 24px;
			gap: 12px;
		}

		.year {
			display: none;
		}

		.status {
			flex-direction: column;
			gap: 2px;
			align-items: flex-start;
		}

		.note {
			max-width: 100%;
		}
	}
</style>
