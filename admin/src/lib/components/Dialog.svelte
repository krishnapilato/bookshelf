<!-- Le finestre del profilo, tutte uguali: titolo, una riga che dice a che serve, chiusura; poi il contenuto. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import Close from '~icons/material-symbols/close-rounded';

	interface Props {
		title: string;
		hint: string;
		onclose: () => void;
		children: Snippet<[close: () => void]>;
	}

	let { title, hint, onclose, children }: Props = $props();

	const id = $props.id();
	let dialog: HTMLDialogElement | undefined = $state();

	$effect(() => {
		dialog?.showModal();
	});

	function close(): void {
		dialog?.close();
	}
</script>

<dialog bind:this={dialog} aria-labelledby="{id}-title" aria-describedby="{id}-hint" {onclose}>
	<header>
		<div>
			<h2 id="{id}-title">{title}</h2>
			<p id="{id}-hint">{hint}</p>
		</div>
		<button type="button" class="icon-btn" aria-label="Chiudi" onclick={close}>
			<Close aria-hidden="true" />
		</button>
	</header>
	<div class="body">{@render children(close)}</div>
</dialog>

<style>
	dialog {
		box-sizing: border-box;
		width: min(480px, calc(100vw - 32px));
		max-height: calc(100dvh - 32px);
		padding: 24px;
		border: 0;
		border-radius: var(--md-shape-xl);
		color: var(--md-on-surface);
		background: var(--md-surface-container-lowest);
		box-shadow: var(--md-elevation-2);
	}

	dialog::backdrop {
		background: color-mix(in srgb, var(--md-surface) 70%, transparent);
		backdrop-filter: blur(8px) saturate(0.8);
	}

	header {
		display: flex;
		gap: 16px;
		align-items: flex-start;
		justify-content: space-between;
		margin-bottom: 20px;
	}

	h2 {
		margin: 0;
		font-size: 24px;
		font-weight: 500;
		line-height: 32px;
	}

	p {
		margin: 2px 0 0;
		color: var(--md-on-surface-variant);
	}

	.icon-btn {
		margin: -4px -8px 0 0;
	}

	.body {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
</style>
