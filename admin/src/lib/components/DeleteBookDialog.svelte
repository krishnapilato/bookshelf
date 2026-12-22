<!-- Eliminare un libro non si può annullare: si chiede sempre, con le stesse parole dell'app Android. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { fromAction } from 'svelte/attachments';
	import Delete from '~icons/material-symbols/delete-outline-rounded';
	import { t } from '#lib/i18n/index.ts';
	import { action } from '#lib/library/action.ts';
	import type { Book } from '#lib/library/types.ts';

	interface Props {
		book: Pick<Book, 'id' | 'title'>;
		onclose: () => void;
		ondone: () => void;
	}

	let { book, onclose, ondone }: Props = $props();

	const id = $props.id();
	let dialog: HTMLDialogElement | undefined = $state();
	let busy = $state(false);

	$effect(() => {
		dialog?.showModal();
	});
</script>

<dialog
	bind:this={dialog}
	role="alertdialog"
	aria-labelledby="{id}-title"
	aria-describedby="{id}-text"
	{onclose}
	onkeydown={(event) => {
		// Esc chiude questa finestra, non la scheda sotto.
		if (event.key === 'Escape') event.stopPropagation();
	}}
>
	<Delete aria-hidden="true" />
	<h2 id="{id}-title">{t('Eliminare «{title}»?', { title: book.title })}</h2>
	<p id="{id}-text">
		{t('Il libro sparisce dal catalogo, dall’app e dal sito.')}<br />{t('Non si può annullare.')}
	</p>
	<form
		method="POST"
		action={action('rimuovi')}
		{@attach fromAction(enhance, () => () => {
			busy = true;
			return async ({ result, update }) => {
				await update({ reset: false });
				busy = false;
				dialog?.close();
				if (result.type === 'success') ondone();
			};
		})}
	>
		<input type="hidden" name="id" value={book.id} />
		<button type="button" class="btn text" onclick={() => dialog?.close()}>{t('Non eliminare')}</button>
		<button type="submit" class="btn filled delete" disabled={busy}>{t('Elimina')}</button>
	</form>
</dialog>

<style>
	dialog {
		box-sizing: border-box;
		width: min(420px, calc(100vw - 32px));
		padding: 24px;
		border: 0;
		border-radius: var(--md-shape-xl);
		text-align: center;
		color: var(--md-on-surface);
		background: var(--md-surface-container-lowest);
		box-shadow: var(--md-elevation-3);
	}

	dialog::backdrop {
		background: rgb(0 0 0 / 32%);
	}

	dialog > :global(svg) {
		width: 28px;
		height: 28px;
		color: var(--md-danger);
	}

	h2 {
		margin: 12px 0 8px;
		font-size: 22px;
		font-weight: 500;
		line-height: 28px;
		text-wrap: balance;
		overflow-wrap: anywhere;
	}

	p {
		margin: 0;
		text-wrap: balance;
		color: var(--md-on-surface-variant);
	}

	form {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		justify-content: flex-end;
		margin-top: 24px;
	}

	.delete {
		color: var(--md-on-danger);
		background: var(--md-danger);
	}
</style>
