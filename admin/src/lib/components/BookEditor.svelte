<!--
  I dati del libro come in "Modifica il libro" dell'app: campi con l'etichetta sul bordo, in ordine di importanza;
  in fondo, su una riga, i dati brevi.
  Una sola azione principale; l'eliminazione chiede conferma in una finestra sua.
-->
<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { fromAction } from 'svelte/attachments';
	import Check from '~icons/material-symbols/check-rounded';
	import Delete from '~icons/material-symbols/delete-outline-rounded';
	import { action } from '#lib/library/action.ts';
	import { t, tAny } from '#lib/i18n/index.ts';
	import { onlyAuthors, onlyDigits, type FieldErrors } from '#lib/library/forms.ts';
	import type { Book, GenreList } from '#lib/library/types.ts';
	import { cascade, confirm, refuse } from '#lib/touch.ts';
	import DeleteBookDialog from './DeleteBookDialog.svelte';
	import GenreField from './GenreField.svelte';
	import StepperField from './StepperField.svelte';

	interface Props {
		book: Book;
		genreList: GenreList;
		errors: FieldErrors;
		/** Salvato o tolto dal catalogo: la scheda si può chiudere. */
		ondone: () => void;
		oncancel: () => void;
	}

	let { book, genreList, errors, ondone, oncancel }: Props = $props();

	const initial = untrack(() => book);
	let title = $state(initial.title);
	let author = $state(initial.author);
	let genre = $state(initial.genres[0] ?? '');
	let year = $state(initial.year === null ? '' : String(initial.year));
	let copies = $state(String(initial.copies));
	let deleting = $state(false);
	let saving = $state(false);
	let form: HTMLFormElement | undefined = $state();

	const id = $derived(book.id);

	onMount(() => {
		// Il focus entra nella scheda ma in nessun campo: un tasto premuto per sbaglio non cambia nulla.
		form?.closest<HTMLElement>('[role="dialog"]')?.focus({ preventScroll: true });
	});
</script>

<form
	bind:this={form}
	novalidate
	method="POST"
	action={action('salva')}
	class="editor"
	{@attach cascade}
	{@attach fromAction(enhance, () => () => {
		saving = true;
		return async ({ result, update }) => {
			await update({ reset: false });
			saving = false;
			if (result.type === 'success') {
				ondone();
				confirm(document.getElementById(`riga-${id}`));
				return;
			}
			// Il primo campo da correggere fa cenno di no, e lì si riparte a scrivere.
			const wrong = form?.querySelector<HTMLElement>('[aria-invalid="true"]');
			wrong?.focus();
			refuse(wrong?.closest('.field') ?? form);
		};
	})}
>
	<input type="hidden" name="id" value={id} />
	<label class="field">
		<span class="label">{t('Titolo')}</span>
		<input
			name="title"
			bind:value={title}
			maxlength="200"
			required
			aria-invalid={errors['title'] ? 'true' : undefined}
			aria-describedby={errors['title'] ? `${id}-title-error` : undefined}
		/>
		{#if errors['title']}<span class="error" id="{id}-title-error">{tAny(errors['title'])}</span>{/if}
	</label>
	<label class="field">
		<span class="label">{t('Autore')}</span>
		<input
			name="author"
			bind:value={() => author, (text: string) => (author = onlyAuthors(text))}
			maxlength="400"
			required
			aria-invalid={errors['author'] ? 'true' : undefined}
			aria-describedby={errors['author'] ? `${id}-author-error` : undefined}
		/>
		{#if errors['author']}
			<span class="error" id="{id}-author-error">{tAny(errors['author'])}</span>
		{:else}
			<span class="hint">{t('Se sono più di uno, separali con una virgola')}</span>
		{/if}
	</label>
	<GenreField bind:value={genre} list={genreList} error={errors['genre']} />

	<div class="short">
		<label class="field">
			<span class="label">{t('Anno di edizione')}</span>
			<input
				name="year"
				inputmode="numeric"
				bind:value={() => year, (text: string) => (year = onlyDigits(text))}
				maxlength="4"
				aria-invalid={errors['year'] ? 'true' : undefined}
				aria-describedby={errors['year'] ? `${id}-year-error` : undefined}
			/>
			{#if errors['year']}<span class="error" id="{id}-year-error">{tAny(errors['year'])}</span>{/if}
		</label>
		<!-- Le copie sono quasi sempre una o due: si contano con più e meno, o si scrivono. -->
		<StepperField
			name="copies"
			label={t('Copie')}
			bind:value={copies}
			max={99}
			less={t('Una copia in meno')}
			more={t('Una copia in più')}
			error={errors['copies'] ? tAny(errors['copies']) : undefined}
		/>
	</div>

	{#if errors['form']}<p class="error" role="alert">{tAny(errors['form'])}</p>{/if}

	<div class="actions">
		<button type="button" class="btn remove" onclick={() => (deleting = true)}>
			<Delete aria-hidden="true" />
			{t('Elimina')}
		</button>
		<span class="spacer"></span>
		<button type="button" class="btn text" onclick={oncancel}>{t('Annulla')}</button>
		<button type="submit" class="btn filled" disabled={saving}>
			{#if saving}
				<span class="loading-indicator small on-primary" aria-hidden="true"></span>
			{:else}
				<Check aria-hidden="true" />
			{/if}
			{t('Salva')}
		</button>
	</div>
</form>

{#if deleting}
	<DeleteBookDialog {book} onclose={() => (deleting = false)} {ondone} />
{/if}

<style>
	.editor {
		display: flex;
		flex: 3 1 0;
		flex-direction: column;
		gap: 24px;
		min-width: min(100%, 420px);
	}

	.short {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 16px;
	}

	p.error {
		margin: 0;
		color: var(--md-error);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		align-items: center;
	}

	.actions .btn {
		min-height: 48px;
	}

	.remove {
		color: var(--md-on-danger-container);
		background: var(--md-danger-container);
	}

	.actions .filled {
		min-width: 136px;
	}

	.spacer {
		flex: 1;
	}

	.loading-indicator.on-primary {
		background: var(--md-on-primary);
	}

	/* Zoom del browser al 200% su uno schermo da 1280 px: i campi vanno uno sotto l'altro. */
	@media (width <= 560px) {
		.short {
			grid-template-columns: 1fr;
		}
	}
</style>
