<script lang="ts">
	import { PHONE } from '#lib/text.ts';

	interface Props {
		/** On the front of the shelf. */
		engraved?: boolean;
		/** The 3D shelf already carries the letters: here only the link and the words for screen readers remain. */
		carved?: boolean;
	}

	let { engraved = false, carved = false }: Props = $props();
</script>

<footer class={{ engraved, carved }}>
	<span class="brand ink">
		<svg aria-hidden="true" viewBox="0 0 96 96" fill="currentColor">
			<path d="M0 0h18v96H0zM28 78h68v18H28zM28 60h8v8h-8z" />
		</svg>Bookshelf
	</span>
	<a
		class="author"
		href="https://www.linkedin.com/in/khovakrishnapilato/"
		target="_blank"
		rel="author noopener noreferrer"
	>
		<span class="ink">Khova Krishna Pilato</span>
	</a>
	{#if PHONE}<a href="tel:{PHONE.e164}">{PHONE.label}</a>{/if}
</footer>

<style>
	footer,
	.brand {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 7px;
	}

	footer {
		color: var(--md-on-surface-variant);
		font-size: 12px;
		white-space: nowrap;
		line-height: 1;
	}

	.brand {
		font-size: 14px;
		font-weight: 760;
		letter-spacing: 0.025em;
	}

	svg {
		width: 1em;
		height: 1em;
	}

	a {
		display: grid;
		place-items: center;
		min-height: 36px;
		color: inherit;
		text-decoration: none;
		padding: 0 6px;
		transition: color var(--md-duration-state);
	}

	a:hover,
	a:focus-visible {
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.engraved {
		position: absolute;
		inset: 25px 0 auto;
		z-index: 3;
		justify-content: flex-end;
		height: 36px;
		font-size: 14px;
		font-weight: 620;
		color: #462710;
	}

	/* Over the carved words, which stand at fixed distances from the middle of the board (blender/plank.py). */
	.engraved :is(.brand, .author) {
		position: absolute;
		left: calc(50% - 151px);
	}

	.engraved .author {
		left: calc(50% - 27px);
		right: max(0px, calc(50% - 157px));
	}

	.carved .ink {
		opacity: 0;
	}

	@media (height <= 500px) {
		footer:not(.engraved) {
			display: none;
		}
	}
</style>
