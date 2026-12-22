<!-- Un numero che di solito cambia di poco: si conta con meno e più, o si scrive. -->
<script lang="ts">
	import Less from '~icons/material-symbols/remove-rounded';
	import More from '~icons/material-symbols/add-rounded';
	import { onlyDigits } from '#lib/library/forms.ts';
	import { step } from '#lib/touch.ts';

	interface Props {
		name: string;
		label: string;
		value: string;
		max: number;
		/** Di quanto si va a ogni tocco, sempre sui multipli: da 30 a 35, da 32 a 35. */
		by?: number;
		less: string;
		more: string;
		hint?: string | undefined;
		error?: string | undefined;
	}

	let { name, label, value = $bindable(), max, by = 1, less, more, hint, error }: Props = $props();

	const id = $props.id();
	const number = $derived(Number(value) || 0);
	let input: HTMLInputElement | undefined = $state();

	function count(change: 1 | -1): void {
		const next = change > 0 ? Math.floor(number / by) + 1 : Math.ceil(number / by) - 1;
		value = String(Math.min(Math.max(next * by, 1), max));
		step(input, change > 0);
	}
</script>

<div class="field">
	<label class="label" for={id}>{label}</label>
	<button
		type="button"
		class="icon-btn"
		aria-label={less}
		disabled={number <= 1}
		onclick={() => {
			count(-1);
		}}
	>
		<Less aria-hidden="true" />
	</button>
	<input
		bind:this={input}
		{id}
		{name}
		inputmode="numeric"
		autocomplete="off"
		bind:value={() => value, (text: string) => (value = onlyDigits(text))}
		maxlength={String(max).length}
		required
		aria-invalid={error ? 'true' : undefined}
		aria-describedby={error || hint ? `${id}-note` : undefined}
	/>
	<button
		type="button"
		class="icon-btn"
		aria-label={more}
		disabled={number >= max}
		onclick={() => {
			count(1);
		}}
	>
		<More aria-hidden="true" />
	</button>
	{#if error}
		<span class="error" id="{id}-note">{error}</span>
	{:else if hint}
		<span class="hint" id="{id}-note">{hint}</span>
	{/if}
</div>

<style>
	input {
		padding: 0 56px;
		text-align: center;
		font-variant-numeric: tabular-nums;
	}

	.icon-btn {
		position: absolute;
		top: 8px;
		left: 8px;
		z-index: 1;
	}

	input + .icon-btn {
		right: 8px;
		left: auto;
	}

	.icon-btn:disabled {
		opacity: 0.38;
		cursor: default;
	}
</style>
