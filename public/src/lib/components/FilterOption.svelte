<!-- Una voce del menu dei filtri: scelta, con la spunta. -->
<script lang="ts">
	import Check from '~icons/material-symbols/check-rounded';

	interface Props {
		option: string;
		selected: boolean;

		onchoose: () => void;
	}

	let { option, selected, onchoose }: Props = $props();
</script>

<button type="button" role="menuitemradio" aria-checked={selected} class={{ selected }} onclick={onchoose}>
	{option}
	{#if selected}<Check aria-hidden="true" />{/if}
</button>

<style>
	button {
		display: flex;
		flex: none;
		gap: 24px;
		align-items: center;
		justify-content: space-between;
		min-height: 52px;
		padding: 0 20px;
		border: 0;
		font-size: calc(18px * var(--ui-scale));
		font-weight: 400;
		text-align: left;
		overflow-wrap: anywhere;
		color: var(--md-on-surface);
		background: transparent;
		cursor: pointer;
		transition: background-color var(--md-duration-state) var(--md-ease-effects);
	}

	button :global(svg) {
		flex: none;
		width: 20px;
		height: 20px;
	}

	button:not(.selected):hover {
		background: color-mix(in srgb, var(--md-on-surface) 8%, transparent);
	}

	button.selected {
		font-weight: 600;
		color: var(--md-on-secondary-container);
		background: var(--md-secondary-container);
	}
</style>
