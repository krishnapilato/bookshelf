<script lang="ts">
	// Flex robot with all axes, such as management and Android app.
	import '@fontsource-variable/roboto-flex/full.css';
	import '#lib/styles/material.css';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	/** No right-click menu, except in the fields: there it serves to paste and correct. */
	function blockMenu(event: MouseEvent): void {
		if (event.target instanceof Element && event.target.closest('input, textarea')) return;
		event.preventDefault();
	}
</script>

<svelte:document oncontextmenu={blockMenu} />

{@render children()}
