<!--
  La barra di ricerca a pillola dell'app, centrata: al focus diventa bianca e si solleva, come in Drive.
  Dentro, in fondo a destra, l'azione principale della pagina.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import Search from '~icons/material-symbols/search-rounded';
	import Close from '~icons/material-symbols/close-rounded';

	interface Props {
		value: string;
		action: Snippet;
		label?: string;
		placeholder?: string;
	}

	let {
		value = $bindable(),
		action,
		label = 'Cerca per titolo, autore o nome di chi ha il libro',
		placeholder = 'Cerca nella biblioteca'
	}: Props = $props();
</script>

<div class="search enter">
	<Search class="icon" aria-hidden="true" />
	<input
		type="search"
		id="ricerca"
		name="q"
		bind:value
		aria-label={label}
		{placeholder}
		autocomplete="off"
		spellcheck="false"
		maxlength="80"
	/>
	{#if value}
		<button
			type="button"
			class="icon-btn"
			aria-label="Cancella la ricerca"
			onclick={() => {
				value = '';
			}}
		>
			<Close aria-hidden="true" />
		</button>
	{/if}
	{@render action()}
</div>

<style>
	.search {
		position: relative;
		display: flex;
		gap: 4px;
		align-items: center;
		width: 100%;
		max-width: 720px;
		height: 56px;
		margin: 0 auto;
		padding: 0 6px 0 20px;
		box-sizing: border-box;
		border-radius: var(--md-shape-full);
		background: var(--md-surface-container-high);
		transition:
			background-color var(--md-duration-effects) var(--md-ease-effects),
			box-shadow var(--md-duration-effects) var(--md-ease-effects);
	}

	.search:hover {
		background: var(--md-surface-container-highest);
	}

	.search:focus-within {
		background: var(--md-surface-container-lowest);
		box-shadow: var(--md-elevation-2);
	}

	.search :global(.icon) {
		flex: none;
		width: 24px;
		height: 24px;
		color: var(--md-on-surface-variant);
	}

	input {
		flex: 1;
		min-width: 0;
		height: 100%;
		padding: 0 8px 0 12px;
		border: 0;
		font-size: 16px;
		background: transparent;
		outline: none;
	}

	input::placeholder {
		color: var(--md-on-surface-variant);
	}

	input::-webkit-search-cancel-button {
		display: none;
	}
</style>
