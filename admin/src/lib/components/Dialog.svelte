<!--
  Le finestre del profilo, tutte uguali e come il pannello del profilo (e quello degli account Google): un foglio
  chiaro dagli angoli larghi, icona tonda, titolo e riga di spiegazione al centro, chiusura in alto a destra;
  sotto, le liste su schede bianche.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import Close from '~icons/material-symbols/close-rounded';

	interface Props {
		title: string;
		hint: string;
		/** L'icona della finestra, nel cerchio sopra il titolo. */
		icon: Snippet;
		onclose: () => void;
		children: Snippet<[close: () => void]>;
	}

	let { title, hint, icon, onclose, children }: Props = $props();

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
	<button type="button" class="icon-btn close" aria-label="Chiudi" onclick={close}>
		<Close aria-hidden="true" />
	</button>
	<header>
		<span class="badge" aria-hidden="true">{@render icon()}</span>
		<h2 id="{id}-title">{title}</h2>
		<p id="{id}-hint">{hint}</p>
	</header>
	<div class="body">{@render children(close)}</div>
</dialog>

<style>
	dialog {
		box-sizing: border-box;
		width: min(480px, calc(100vw - 32px));
		max-height: calc(100dvh - 32px);
		padding: 16px 16px 20px;
		border: 0;
		border-radius: var(--md-shape-l);
		color: var(--md-on-surface);
		background: var(--md-surface-container-high);
		box-shadow: var(--md-elevation-3);
	}

	dialog[open] {
		animation: rise var(--md-duration-spatial) var(--md-spring-spatial);
	}

	@keyframes rise {
		from {
			opacity: 0;
			transform: scale(0.94);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		dialog[open] {
			animation: none;
		}
	}

	dialog::backdrop {
		background: color-mix(in srgb, var(--md-surface) 70%, transparent);
		backdrop-filter: blur(8px) saturate(0.8);
	}

	.close {
		position: absolute;
		top: 12px;
		right: 12px;
	}

	.close:focus-visible {
		outline: 2px solid var(--md-primary);
		outline-offset: 2px;
	}

	header {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 16px 32px 20px;
		text-align: center;
	}

	.badge {
		display: grid;
		place-items: center;
		width: 56px;
		height: 56px;
		margin-bottom: 12px;
		border-radius: 50%;
		color: var(--md-on-primary-container);
		background: var(--md-primary-container);
	}

	.badge :global(svg) {
		width: 28px;
		height: 28px;
	}

	h2 {
		margin: 0;
		font-size: 22px;
		font-weight: 400;
		line-height: 28px;
	}

	p {
		margin: 4px 0 0;
		font-size: 14px;
		color: var(--md-on-surface-variant);
	}

	.body {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	/* Le righe come nelle impostazioni dell'account Google: schede bianche, la prima e l'ultima più tonde. */
	.body :global(.items) {
		gap: 3px;
		padding: 0;
		border-radius: 0;
		background: transparent;
	}

	.body :global(.items li) {
		padding: 8px 12px 8px 16px;
		border-top: 0;
		border-radius: 4px;
		background: var(--md-surface-container-lowest);
	}

	.body :global(.items li:first-child) {
		border-top-left-radius: var(--md-shape-m);
		border-top-right-radius: var(--md-shape-m);
	}

	.body :global(.items li:last-child) {
		border-bottom-right-radius: var(--md-shape-m);
		border-bottom-left-radius: var(--md-shape-m);
	}

	/* Il pulsante principale in fondo: una pillola piena, larga quanto il foglio. */
	.body > :global(.btn.filled),
	.body :global(form > .btn.filled) {
		align-self: stretch;
		min-height: 48px;
	}
</style>
