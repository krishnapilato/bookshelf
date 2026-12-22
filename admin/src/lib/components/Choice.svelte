<!-- Una scelta come la lingua nell'accesso di Google: il valore di adesso e una freccia, il menu ha lo stile dell'app. -->
<script lang="ts" generics="Value extends string">
	import type { Component } from 'svelte';
	import Expand from '~icons/material-symbols/arrow-drop-down-rounded';

	interface Props {
		icon: Component;
		label: string;
		value: Value;
		options: { value: Value; label: string }[];
		onchoose: (value: Value) => void;
	}

	let { icon: Icon, label, value, options, onchoose }: Props = $props();
</script>

<label class="line">
	<Icon aria-hidden="true" />
	<span class="name">{label}</span>
	<span class="pick">
		<select
			aria-label={label}
			{value}
			onchange={({ currentTarget }) => {
				const chosen = options.find((option) => option.value === currentTarget.value);
				if (chosen) onchoose(chosen.value);
			}}
		>
			{#each options as option (option.value)}
				<option value={option.value}>{option.label}</option>
			{/each}
		</select>
		<Expand aria-hidden="true" />
	</span>
</label>

<style>
	.pick {
		position: relative;
		display: inline-flex;
		align-items: center;
	}

	select {
		appearance: none;
		min-height: 32px;
		padding: 0 28px 0 12px;
		border: 0;
		border-radius: var(--md-shape-s);
		font-size: 13px;
		background: transparent;
		cursor: pointer;
		transition: background-color var(--md-duration-effects) var(--md-ease-effects);
	}

	select:hover {
		background: var(--md-surface-container-highest);
	}

	/* shortcut: dove il browser non sa ancora vestire la tendina resta la sua, che funziona uguale; un menu nostro
	   solo se il personale usa quei browser. */
	@supports (appearance: base-select) {
		select,
		select::picker(select) {
			appearance: base-select;
		}

		/* Così vestito il testo starebbe in alto. */
		select {
			display: inline-flex;
			align-items: center;
		}

		select::picker-icon {
			display: none;
		}

		/* Come gli altri menu (.menu-surface, .menu-item). */
		select::picker(select) {
			position-area: block-end span-inline-start;
			position-try-fallbacks: flip-block, flip-inline;
			min-width: 160px;
			margin: 4px 0;
			padding: 8px;
			border: 0;
			border-radius: var(--md-shape-m);
			background: var(--md-surface-container);
			box-shadow: var(--md-elevation-2);
			opacity: 0;
			transform: translateY(-8px);
			transition:
				opacity var(--md-duration-effects) var(--md-ease-effects),
				transform var(--md-duration-spatial) var(--md-spring-spatial),
				display var(--md-duration-effects) allow-discrete,
				overlay var(--md-duration-effects) allow-discrete;
		}

		select:open::picker(select) {
			opacity: 1;
			transform: none;
		}

		@starting-style {
			select:open::picker(select) {
				opacity: 0;
				transform: translateY(-8px);
			}
		}

		option {
			gap: 12px;
			align-items: center;
			min-height: 40px;
			padding: 0 12px;
			border-radius: var(--md-shape-s);
			font-size: 14px;
			background: transparent;
			cursor: pointer;
		}

		option:hover,
		option:focus-visible {
			outline: none;
			background: var(--md-surface-container-highest);
		}

		option:checked {
			color: var(--md-on-primary-container);
			background: var(--md-primary-container);
		}

		option::checkmark {
			order: 1;
			margin-left: auto;
		}
	}

	.pick :global(svg) {
		position: absolute;
		right: 4px;
		width: 20px;
		height: 20px;
		color: var(--md-on-surface-variant);
		pointer-events: none;
	}
</style>
