<script lang="ts">
	import { PHONE } from '#lib/text.ts';
	let { engraved = false }: { engraved?: boolean } = $props();
	const author = 'Khova Krishna Pilato';
</script>

{#snippet lettering(value: string)}
	{#if engraved}
		<span class="sr-only">{value}</span><span aria-hidden="true" class="cut">
			{#each Array.from(value) as char, i (i)}
				<span style:--n={Math.sin(17 * i + char.charCodeAt(0))} style:--h={Math.cos(5 * i + 2)}>{char}</span>
			{/each}
		</span>
	{:else}{value}{/if}
{/snippet}

<footer class={{ engraved }}>
	<span class="brand">
		<svg aria-hidden="true" viewBox="0 0 96 96" fill="currentColor">
			<path d="M0 0h18v96H0zM28 78h68v18H28zM28 60h8v8h-8z" />
		</svg>{@render lettering('Bookshelf')}
	</span>
	<a href="https://www.linkedin.com/in/khovakrishnapilato/" target="_blank" rel="author noopener noreferrer">
		{@render lettering(author)}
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

	.engraved {
		position: absolute;
		top: 21px;
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		gap: clamp(7px, 2vw, 24px);
		font-size: clamp(12px, 1.15vw, 15px);
		left: 0;
		right: 0;
		z-index: 3;
		font-weight: 620;
		color: #462710;
		text-shadow:
			0 1px 0 rgb(255 235 198 / 75%),
			0 -1px 1px rgb(52 25 7 / 30%);
	}

	.engraved .brand {
		grid-column: 2;
		position: relative;
		font-size: 1.16em;
	}

	.cut {
		display: flex;
		white-space: pre;
		letter-spacing: clamp(0.035em, 0.14vw, 0.13em);
	}

	.cut span {
		transform: translateY(calc(var(--h) * 0.55px)) rotate(calc(var(--n) * 3.8deg));
		opacity: calc(0.94 + var(--h) * 0.06);
		font-variation-settings: 'wdth' calc(97 + var(--n) * 5);
	}

	.engraved svg {
		position: absolute;
		right: calc(100% + 12px);
		transform: rotate(-2deg);
		filter: drop-shadow(0 1px 0 #f4d8ac);
	}

	a:hover,
	a:focus-visible {
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.engraved a {
		justify-self: start;
		margin-left: clamp(0px, 1vw, 20px);
	}

	.engraved a:hover {
		color: #211006;
	}

	@media (width <= 520px) {
		.engraved {
			top: 22px;
			gap: 0;
			display: flex;
			flex-direction: column;
			height: 36px;
			font-size: 11px;
		}

		.engraved a {
			margin: 0;
			min-height: 14px;
			position: relative;
		}

		.engraved a::after {
			content: '';
			position: absolute;
			inset: -6px;
		}

		.engraved .brand {
			font-size: 13px;
		}
	}

	@media (height <= 500px) {
		footer:not(.engraved) {
			display: none;
		}
	}
</style>
