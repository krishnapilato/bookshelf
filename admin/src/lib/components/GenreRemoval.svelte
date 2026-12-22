<!--
  Togliere un genere, sulla sua riga del menu: la domanda, quanti libri restano senza genere, poi la scelta.
  Il focus parte da "Annulla"; Esc lascia stare.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { t, tAny } from '#lib/i18n/index.ts';
	import Delete from '~icons/material-symbols/delete-outline-rounded';

	interface Props {
		genre: string;
		/** Quanti libri hanno questo genere. */
		books: number;
		busy: boolean;
		problem: string | undefined;
		onconfirm: () => void;
		oncancel: () => void;
	}

	let { genre, books, busy, problem, onconfirm, oncancel }: Props = $props();

	const id = $props.id();
	let keep: HTMLButtonElement | undefined = $state();

	const usage = $derived(
		books === 0
			? t('Nessun libro lo usa.')
			: books === 1
				? t('Un libro resterà senza genere.')
				: t('{n} libri resteranno senza genere.', { n: books })
	);

	onMount(() => {
		keep?.focus();
	});

	function onkeydown(event: KeyboardEvent): void {
		if (event.key !== 'Escape') return;
		event.preventDefault();
		event.stopPropagation();
		oncancel();
	}
</script>

<div class="confirm" role="group" aria-labelledby="{id}-question">
	<p id="{id}-question">
		<strong>{t('Togli «{name}»?', { name: genre })}</strong>
		<span>{usage}</span>
	</p>
	{#if problem}<p class="problem" role="alert">{tAny(problem)}</p>{/if}
	<div class="actions">
		<button
			bind:this={keep}
			type="button"
			class="btn text"
			data-item
			disabled={busy}
			onclick={oncancel}
			{onkeydown}
		>
			{t('Annulla')}
		</button>
		<button type="button" class="btn text danger" data-item disabled={busy} onclick={onconfirm} {onkeydown}>
			{#if busy}
				<span class="loading-indicator small" aria-hidden="true"></span>
			{:else}
				<Delete aria-hidden="true" />
			{/if}
			{t('Togli')}
		</button>
	</div>
</div>

<style>
	.confirm {
		padding: 8px 8px 4px 16px;
		background: var(--md-error-container);
	}

	p {
		display: flex;
		flex-direction: column;
		gap: 2px;
		margin: 0;
		font-size: 14px;
		color: var(--md-on-surface);
	}

	p span {
		font-size: 13px;
		color: var(--md-on-surface-variant);
	}

	.problem {
		padding-top: 4px;
		font-size: 12px;
		color: var(--md-error);
	}

	.actions {
		display: flex;
		gap: 4px;
		justify-content: flex-end;
	}

	.btn:focus-visible {
		outline-offset: -2px;
	}
</style>
