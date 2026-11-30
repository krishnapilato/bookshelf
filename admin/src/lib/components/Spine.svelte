<!-- Il libro in piedi sullo scaffale, in miniatura: lo stesso dorso del sito e dell'app. Solo decorativo. -->
<script lang="ts">
	import { spineFor } from '#lib/library/spine.ts';

	let { book }: { book: { id: string; title: string } } = $props();

	const spine = $derived(spineFor(book));
</script>

<span class="place" aria-hidden="true">
	<span
		class="spine"
		class:band={spine.band}
		class:rule={spine.rule}
		style:--thickness={spine.width}
		style:--cloth={spine.cloth}
		style:--accent={spine.accent}
	></span>
</span>

<style>
	/* Posto di larghezza fissa: i titoli restano allineati anche se i dorsi hanno spessori diversi. */
	.place {
		display: grid;
		flex: none;
		place-items: center;
		width: 16px;
	}

	.spine {
		position: relative;
		overflow: hidden;
		width: calc(var(--thickness) * 2.2px);
		height: 52px;
		border-radius: 2px;
		background: var(--cloth);
	}

	.spine.band::before,
	.spine.rule::before {
		position: absolute;
		right: 0;
		left: 0;
		content: '';
		background: var(--accent);
	}

	.spine.band::before {
		bottom: 0;
		height: 5px;
	}

	.spine.rule::before {
		top: 3px;
		height: 2px;
	}

	.spine::after {
		position: absolute;
		inset: 0;
		content: '';
		background: linear-gradient(
			90deg,
			rgb(0 0 0 / 12%) 0%,
			rgb(255 255 255 / 9%) 12%,
			rgb(255 255 255 / 0%) 38%,
			rgb(0 0 0 / 0%) 70%,
			rgb(0 0 0 / 12%) 100%
		);
	}
</style>
