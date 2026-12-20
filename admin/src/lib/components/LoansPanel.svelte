<!-- Chi ha il libro, fino a quando, e cosa si può fare: segnarlo restituito, rinnovarlo, sollecitarlo. -->
<script lang="ts">
	import { slide } from 'svelte/transition';
	import { enhance } from '$app/forms';
	import { fromAction } from 'svelte/attachments';
	import Renew from '~icons/material-symbols/autorenew-rounded';
	import Returned from '~icons/material-symbols/assignment-return-outline-rounded';
	import { dueNote, formatDay } from '#lib/library/format.ts';
	import { reminderMessage } from '#lib/library/messages.ts';
	import { action } from '#lib/library/action.ts';
	import type { FieldErrors } from '#lib/library/forms.ts';
	import { MAX_RENEWALS, type Book, type LoanView } from '#lib/library/types.ts';
	import { effects } from '#lib/motion.ts';
	import ContactLinks from './ContactLinks.svelte';

	interface Props {
		book: Book;
		loans: LoanView[];
		today: string;
		errors: FieldErrors;
	}

	let { book, loans, today, errors }: Props = $props();
</script>

<aside class="panel" aria-label="Prestiti">
	<h3>{loans.length === 1 ? 'In prestito' : `${String(loans.length)} copie in prestito`}</h3>
	{#each loans as { loan, reader } (loan.id)}
		<section class="panel-item" transition:slide={{ duration: 500, easing: effects }}>
			<div class="person">
				<strong>{reader?.name ?? 'Nome non più registrato'}</strong>
				{#if reader?.phone}<span>{reader.phone}</span>{/if}
			</div>
			<p class={['when', { urgent: loan.dueOn < today }]}>
				{dueNote(loan.dueOn, today)}
				{#if loan.renewals > 0}· rinnovato {loan.renewals === 1 ? 'una volta' : 'due volte'}{/if}
			</p>
			{#if loan.dueOn < today && reader}
				{#if loan.remindedOn}
					<p class="meta">Sollecitato il {formatDay(loan.remindedOn)}</p>
				{:else}
					<ContactLinks
						phone={reader.phone}
						text={reminderMessage(reader.name, book.title, loan.dueOn)}
						record={{ name: 'sollecitato', fields: { loan: loan.id } }}
					/>
				{/if}
			{/if}
			<form method="POST" action={action('restituito')} {@attach fromAction(enhance)}>
				<input type="hidden" name="loan" value={loan.id} />
				<button type="submit" class="btn filled">
					<Returned aria-hidden="true" />
					Restituito
				</button>
			</form>
			<form method="POST" action={action('rinnova')} {@attach fromAction(enhance)}>
				<input type="hidden" name="loan" value={loan.id} />
				<button
					type="submit"
					class="btn text"
					disabled={loan.renewals >= MAX_RENEWALS}
					title={loan.renewals >= MAX_RENEWALS ? 'Già rinnovato due volte' : undefined}
				>
					<Renew aria-hidden="true" />
					Rinnova di 30 giorni
				</button>
			</form>
		</section>
	{/each}
	{#if errors['form']}<p class="error" role="alert">{errors['form']}</p>{/if}
</aside>

<style>
	.error {
		margin: 0;
		color: var(--md-error);
	}
</style>
