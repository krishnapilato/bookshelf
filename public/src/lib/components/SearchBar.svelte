<!-- The leading search icon doubles as the submit button. -->
<script lang="ts">
	import type { Snippet } from 'svelte';

	import { TEXT } from '#lib/text.ts';
	import Enter from '~icons/material-symbols/keyboard-return-rounded';
	import Search from '~icons/material-symbols/search-rounded';

	interface Props {
		value: string;
		/** A null count announces an empty search only to screen readers. */
		resultText: string | null;
		/** Only form submission applies the current query. */
		onsearch: () => void;
		/** The filter menu, shown right inside the field. */
		filter?: Snippet;
	}

	let { value = $bindable(), resultText, onsearch, filter }: Props = $props();

	let sideWidth = $state(0);
</script>

<div class="search enter">
	<!-- The text stops before the filter menu, whatever its width (change with active filters). -->
	<div class="field" style:--side-space={sideWidth > 0 ? `${sideWidth + 20}px` : undefined}>
		<form
			role="search"
			onsubmit={(event) => {
				event.preventDefault();
				onsearch();
			}}
		>
			<input
				type="text"
				role="searchbox"
				enterkeyhint="search"
				name="q"
				bind:value
				aria-label={TEXT.search.label}
				placeholder={TEXT.search.placeholder}
				autocomplete="off"
				spellcheck="false"
				maxlength="80"
			/>
			<button
				type="submit"
				class="submit icon-btn"
				aria-label={TEXT.search.submit}
				title={TEXT.search.submit}
			>
				<Search class="magnifier" aria-hidden="true" />
				<Enter class="return" aria-hidden="true" />
			</button>
		</form>
		{#if filter}
			<span class="side" bind:clientWidth={sideWidth}>
				<span class="divider" aria-hidden="true"></span>
				{@render filter()}
			</span>
		{/if}
	</div>
	<p class="sr-only" aria-live="polite">{resultText ?? TEXT.results.none}</p>
</div>

<style>
	.search {
		position: relative;
		z-index: 10;
		box-sizing: border-box;
		width: 100%;
		max-width: 760px;
		margin: 0 auto;
		padding: 0 24px;
		display: flex;
		flex-direction: column;
		align-items: center;
	}

	.field {
		position: relative;
		display: block;
		width: 100%;
	}

	/* Material's tonal container, just transparent; the focus becomes white and rises, as in Google. */
	input {
		box-sizing: border-box;
		width: 100%;
		height: 64px;
		padding: 0 var(--side-space, 0) 0 60px;
		border: 0;
		border-radius: var(--md-shape-full);
		font-size: calc(18px * var(--ui-scale));
		font-weight: 400;
		color: var(--md-on-surface);
		background: color-mix(in srgb, var(--md-surface-container-lowest) 82%, transparent);
		box-shadow:
			0 2px 6px rgb(34 54 74 / 8%),
			0 0 0 1px rgb(49 69 92 / 10%);
		backdrop-filter: blur(14px) saturate(1.4);
		outline: none;
		transition:
			background-color var(--md-duration-effects) var(--md-ease-effects),
			box-shadow var(--md-duration-effects) var(--md-ease-effects);
	}

	input:hover {
		background: color-mix(in srgb, var(--md-surface-container-lowest) 96%, transparent);
	}

	input:focus {
		outline: 2px solid var(--md-primary);
		background: color-mix(in srgb, var(--md-surface-container-lowest) 92%, transparent);
		box-shadow: var(--md-elevation-2);
	}

	input::placeholder {
		color: var(--md-on-surface-variant);
	}

	.side {
		position: absolute;
		top: 50%;
		right: 12px;
		display: flex;
		gap: 8px;
		align-items: center;
		transform: translateY(-50%);
	}

	.divider {
		width: 1px;
		height: 28px;
		background: var(--md-outline-variant);
	}

	form {
		position: relative;
	}

	.submit {
		position: absolute;
		left: 8px;
		top: 50%;
		translate: 0 -50%;
	}

	.submit :global(svg) {
		grid-area: 1/1;
		width: 24px;
		height: 24px;
		transition:
			opacity 160ms,
			transform 200ms var(--md-ease-effects);
	}

	.submit :global(.return),
	form:focus-within .submit :global(.magnifier) {
		opacity: 0;
		transform: scale(0.7);
	}

	form:focus-within .submit :global(.return) {
		opacity: 1;
		transform: none;
		color: var(--md-primary);
	}

	/*
	 * Phone: the field is all to write, and the commands descend into a row of them, as big as a finger. The
	 * character remains from 16 px: smaller, iOS enlarges the page as soon as you touch the field.
	 */
	@media (width <= 560px) and (height > 500px) {
		.search {
			padding: 0 16px;
		}

		input {
			height: 56px;
			padding: 0 20px 0 56px;
			font-size: 16px;
		}

		.submit {
			left: 4px;
		}

		.side {
			position: static;
			gap: 4px;
			justify-content: space-between;
			margin-top: 8px;
			transform: none;
		}

		.divider {
			display: none;
		}
	}

	@media (height <= 500px) {
		.search {
			padding: 0 16px;
		}

		input {
			height: 48px;
			padding-left: 50px;
			font-size: 16px;
		}

		.submit {
			left: 0;
		}
	}
</style>
