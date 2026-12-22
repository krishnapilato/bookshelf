<!--
  Il nome di un genere, scritto sulla riga del menu: un genere nuovo o uno da rinominare. Invio salva, Esc lascia
  stare; il menu resta aperto in tutti e due i casi.
-->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { t, tAny } from '#lib/i18n/index.ts';
	import Check from '~icons/material-symbols/check-rounded';
	import Close from '~icons/material-symbols/close-rounded';

	interface Props {
		label: string;
		/** Il nome di partenza: vuoto per un genere nuovo. */
		initial: string;
		busy: boolean;
		problem: string | undefined;
		onconfirm: (name: string) => void;
		oncancel: () => void;
	}

	let { label, initial, busy, problem, onconfirm, oncancel }: Props = $props();

	const id = $props.id();
	let draft = $state(untrack(() => initial));
	let field: HTMLInputElement | undefined = $state();

	onMount(() => {
		field?.focus();
		field?.select();
	});

	$effect(() => {
		// Dopo un rifiuto si corregge subito, senza cercare il campo.
		if (problem && !busy) field?.focus();
	});

	function onkeydown(event: KeyboardEvent): void {
		if (event.key === 'Enter') {
			// Invio non deve mandare il modulo del libro, che sta intorno.
			event.preventDefault();
			onconfirm(draft);
		} else if (event.key === 'Escape') {
			event.preventDefault();
			event.stopPropagation();
			oncancel();
		} else if (event.key !== 'Tab') {
			// Le frecce muovono il cursore nel testo, non il focus del menu.
			event.stopPropagation();
		}
	}
</script>

<div class="inline" role="none">
	<input
		bind:this={field}
		bind:value={draft}
		data-item
		maxlength="40"
		aria-label={label}
		placeholder={initial || t('Nuovo genere')}
		readonly={busy}
		aria-invalid={problem ? 'true' : undefined}
		aria-describedby={problem ? `${id}-problem` : undefined}
		{onkeydown}
	/>
	<button
		type="button"
		class="icon-btn"
		aria-label={t('Salva')}
		disabled={busy}
		onclick={() => {
			onconfirm(draft);
		}}
	>
		{#if busy}
			<span class="loading-indicator small" aria-hidden="true"></span>
		{:else}
			<Check aria-hidden="true" />
		{/if}
	</button>
	<button type="button" class="icon-btn" aria-label={t('Annulla')} disabled={busy} onclick={oncancel}>
		<Close aria-hidden="true" />
	</button>
</div>
{#if problem}<p class="problem" id="{id}-problem" role="alert">{tAny(problem)}</p>{/if}

<style>
	.inline {
		display: flex;
		gap: 4px;
		align-items: center;
		min-height: 48px;
		padding: 0 8px 0 16px;
	}

	input {
		flex: 1;
		box-sizing: border-box;
		min-width: 0;
		height: 36px;
		padding: 0 10px;
		border: 1px solid var(--md-primary);
		border-radius: var(--md-shape-s);
		outline: 1px solid var(--md-primary);
		font-size: 14px;
		color: var(--md-on-surface);
		background: transparent;
	}

	input[aria-invalid='true'] {
		border-color: var(--md-error);
		outline-color: var(--md-error);
	}

	.icon-btn:focus-visible {
		outline-offset: -2px;
	}

	.problem {
		margin: 0;
		padding: 0 16px 8px;
		font-size: 12px;
		color: var(--md-error);
	}
</style>
