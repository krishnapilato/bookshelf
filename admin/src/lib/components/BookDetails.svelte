<!-- Il corpo della scheda: i dati del libro e, solo se qualcuno lo ha, accanto chi e fino a quando. -->
<script lang="ts">
	import type { FieldErrors } from '#lib/library/forms.ts';
	import type { Entry, GenreList } from '#lib/library/types.ts';
	import { foldAside } from '#lib/motion.ts';
	import BookEditor from './BookEditor.svelte';
	import LendPanel from './LendPanel.svelte';
	import LoansPanel from './LoansPanel.svelte';

	interface Props {
		entry: Entry;
		/** "Nuovo prestito": si dà il libro a qualcuno e basta. */
		lending: boolean;
		genreList: GenreList;
		today: string;
		errorsFor: (id: string, actions: string[]) => FieldErrors;
		onclose: () => void;
		onlent: () => void;
	}

	let { entry, lending, genreList, today, errorsFor, onclose, onlent }: Props = $props();

	let lent = $state(false);
	const asking = $derived(lending && !lent && entry.loans.length < entry.book.copies);
</script>

<div class="sheet-body">
	{#if !lending}
		<BookEditor
			book={entry.book}
			{genreList}
			errors={errorsFor(entry.book.id, ['salva', 'rimuovi'])}
			ondone={onclose}
			oncancel={onclose}
		/>
	{/if}
	{#if asking}
		<LendPanel
			bookId={entry.book.id}
			{today}
			errors={errorsFor(entry.book.id, ['presta'])}
			onlent={() => {
				lent = true;
				onlent();
			}}
		/>
	{:else if entry.loans.length > 0}
		<!-- Anche da "Nuovo prestito": appena dato, si vede chi lo ha e fino a quando. -->
		<div class={lending ? 'contents' : 'sheet-side'} out:foldAside>
			<LoansPanel
				book={entry.book}
				loans={entry.loans}
				{today}
				errors={errorsFor('', ['restituito', 'rinnova', 'sollecitato'])}
				onreturned={() => {
					// Da "Nuovo prestito" c'è solo questo riquadro: senza, la finestra resterebbe vuota.
					if (lending && entry.loans.length === 1) onclose();
				}}
			/>
		</div>
	{/if}
</div>
