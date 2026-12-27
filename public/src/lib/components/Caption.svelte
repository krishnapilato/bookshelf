<script lang="ts">
	import type { CaptionOf } from '#lib/catalog/shelf.ts';

	let { of, hidden }: { of: CaptionOf | null; hidden: boolean } = $props();
</script>

<div class={['caption', { visible: of?.visible && !hidden }]} style:left="{of?.x ?? 0}px" aria-hidden="true">
	{#if of}
		<span class="caption-title">{of.book.title}</span>
		<span class="caption-meta">{of.book.author}</span>
	{/if}
</div>

<style>
	/*
	 * Il "rich tooltip" di Material: un riquadro arrotondato e appena sollevato, senza punta, come nelle app
	 * di Google. Compare sopra il libro piegato e lo segue scivolando da un dorso all'altro.
	 */
	.caption {
		position: absolute;
		top: -104px;
		z-index: 3;
		display: flex;
		flex-direction: column;
		gap: 2px;
		align-items: center;
		padding: 10px 18px 12px;
		border-radius: var(--md-shape-s);
		font-size: calc(17px * var(--ui-scale));
		line-height: 1.3;
		white-space: nowrap;
		background: var(--md-surface-container);
		box-shadow: var(--md-elevation-2);
		pointer-events: none;
		opacity: 0;
		transform: translate(-50%, 8px) scale(0.96);
		transform-origin: bottom center;
		transition:
			opacity var(--md-duration-state) var(--md-ease-effects),
			transform var(--md-duration-effects) var(--md-spring-spatial),
			left 190ms var(--md-ease-effects);
		max-width: min(310px, 80vw);
	}

	.caption.visible {
		opacity: 1;
		transform: translate(-50%, 0);
	}

	.caption:not(.visible) {
		transition-property: opacity, transform;
	}

	.caption span {
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.caption-title {
		font-weight: 600;
	}

	.caption-meta {
		font-size: 0.82em;
		color: var(--md-on-surface-variant);
	}

	/* Telefoni, piccoli o di traverso: con il dito non c'è passaggio, e lo spazio serve ai libri. */
	@media (hover: none), (height <= 500px), ((width <= 560px) and (height < 700px)) {
		.caption {
			display: none;
		}
	}
</style>
