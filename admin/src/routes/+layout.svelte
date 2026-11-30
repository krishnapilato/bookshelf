<script lang="ts">
	// Roboto Flex con tutti gli assi (peso, larghezza, dimensione ottica), come nell'app Android.
	import '@fontsource-variable/roboto-flex/full.css';
	import '#lib/styles/index.css';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	/**
	 * Esperienza da app, come il sito pubblico: niente menu del tasto destro. Nei campi resta, perché lì
	 * serve per incollare un nome o un numero di telefono.
	 */
	function blockContextMenu(event: MouseEvent): void {
		const target = event.target;
		if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
		event.preventDefault();
	}
</script>

<svelte:head>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<svelte:window oncontextmenu={blockContextMenu} />

{@render children()}
