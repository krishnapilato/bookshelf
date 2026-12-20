<!-- "Nuovo prestito": a chi si dà il libro. Nome e telefono e basta; confermato, il prestito è già partito. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { fromAction } from 'svelte/attachments';
	import HandOver from '~icons/material-symbols/output-rounded';
	import { action } from '#lib/library/action.ts';
	import { onlyPerson, onlyPhone, type FieldErrors } from '#lib/library/forms.ts';

	interface Props {
		bookId: string;
		errors: FieldErrors;
		onlent: () => void;
	}

	let { bookId, errors, onlent }: Props = $props();

	let name = $state('');
	let phone = $state('');
	let saving = $state(false);
	let nameInput: HTMLInputElement | undefined = $state();
	const ready = $derived(name.trim().length >= 3 && phone.replace(/\D/g, '').length >= 9);

	onMount(() => {
		nameInput?.focus({ preventScroll: true });
	});
</script>

<aside class="panel" aria-label="Nuovo prestito">
	<form
		method="POST"
		action={action('presta')}
		class="lend"
		{@attach fromAction(enhance, () => () => {
			saving = true;
			return async ({ result, update }) => {
				await update({ reset: false });
				saving = false;
				if (result.type === 'success') onlent();
			};
		})}
	>
		<h3>A chi lo dai?</h3>
		<input type="hidden" name="id" value={bookId} />
		<label class="field">
			Nome e cognome
			<input
				bind:this={nameInput}
				name="name"
				bind:value={() => name, (text: string) => (name = onlyPerson(text))}
				autocomplete="off"
				placeholder="Maria Rossi"
				maxlength="80"
				aria-invalid={errors['name'] ? 'true' : undefined}
			/>
			{#if errors['name']}<span class="error">{errors['name']}</span>{/if}
		</label>
		<label class="field">
			Telefono
			<input
				name="phone"
				type="tel"
				inputmode="tel"
				bind:value={() => phone, (text: string) => (phone = onlyPhone(text))}
				autocomplete="off"
				placeholder="3331234567"
				maxlength="24"
				aria-invalid={errors['phone'] ? 'true' : undefined}
			/>
			{#if errors['phone']}<span class="error">{errors['phone']}</span>{/if}
		</label>
		<button type="submit" class="btn filled" disabled={!ready || saving}>
			{#if saving}
				<span class="loading-indicator small on-primary" aria-hidden="true"></span>
			{:else}
				<HandOver aria-hidden="true" />
			{/if}
			Presta per 30 giorni
		</button>
	</form>
	{#if errors['form']}<p class="error" role="alert">{errors['form']}</p>{/if}
</aside>

<style>
	.lend {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.field input {
		background: var(--md-surface-container-lowest);
	}

	.error {
		margin: 0;
		color: var(--md-error);
	}

	.loading-indicator.on-primary {
		background: var(--md-on-primary);
	}
</style>
