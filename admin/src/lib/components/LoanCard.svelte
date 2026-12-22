<!-- Un prestito in corso: chi ha il libro, fino a quando, e cosa si può fare. Ogni gesto riuscito si vede. -->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { fromAction } from 'svelte/attachments';
	import { slide } from 'svelte/transition';
	import Check from '~icons/material-symbols/check-rounded';
	import Renew from '~icons/material-symbols/autorenew-rounded';
	import Returned from '~icons/material-symbols/assignment-return-outline-rounded';
	import { lang, t } from '#lib/i18n/index.ts';
	import { action } from '#lib/library/action.ts';
	import { dueNote, formatDay } from '#lib/library/format.ts';
	import { reminderMessage } from '#lib/library/messages.ts';
	import { LOAN_DAYS, MAX_LOAN_DAYS, type Book, type LoanView } from '#lib/library/types.ts';
	import { effects, ms } from '#lib/motion.ts';
	import { confirm, refuse, step } from '#lib/touch.ts';
	import ContactLinks from './ContactLinks.svelte';
	import DaysField from './DaysField.svelte';

	interface Props {
		book: Book;
		view: LoanView;
		today: string;
		/** Restituito, e la conferma si è vista. */
		onreturned: () => void;
	}

	type Submit = NonNullable<Parameters<typeof enhance>[1]>;

	let { book, view, today, onreturned }: Props = $props();

	const loan = $derived(view.loan);
	const reader = $derived(view.reader);

	let days = $state(String(LOAN_DAYS));
	const valid = $derived(Number(days) >= 1 && Number(days) <= MAX_LOAN_DAYS);
	/** Il gesto in corso; `done` finché si mostra che è riuscito. */
	let gesture = $state.raw<{ name: 'restituito' | 'rinnova'; done: boolean } | null>(null);
	let returnButton: HTMLButtonElement | undefined = $state();
	let renewButton: HTMLButtonElement | undefined = $state();
	let when: HTMLElement | undefined = $state();

	const returned = $derived(gesture?.name === 'restituito');
	const renewed = $derived(gesture?.name === 'rinnova');
	const seen = (time: number) => new Promise((resolve) => setTimeout(resolve, time));

	/** Mentre si mostra «Rinnovato» si può già fare altro; un libro restituito, invece, non ha più nulla da fare. */
	const busy = () => gesture !== null && (!gesture.done || gesture.name === 'restituito');

	const giveBack: Submit = ({ cancel }) => {
		if (busy()) {
			cancel();
			return;
		}
		gesture = { name: 'restituito', done: false };
		return async ({ result, update }) => {
			if (result.type === 'success') {
				// Prima la conferma, poi il riquadro se ne va: insieme, la conferma non la vedrebbe nessuno.
				gesture = { name: 'restituito', done: true };
				confirm(returnButton);
				await seen(900);
				onreturned();
			} else refuse(returnButton);
			await update({ reset: false });
			gesture = null;
		};
	};

	const renew: Submit = ({ cancel }) => {
		if (busy()) {
			cancel();
			return;
		}
		gesture = { name: 'rinnova', done: false };
		return async ({ result, update }) => {
			await update({ reset: false });
			if (result.type === 'success') {
				const shown = { name: 'rinnova', done: true } as const;
				gesture = shown;
				days = String(LOAN_DAYS);
				confirm(renewButton);
				step(when, true);
				await seen(1600);
				// Nel frattempo può essere partito un altro gesto: quello resta.
				if (gesture === shown) gesture = null;
			} else {
				refuse(renewButton);
				gesture = null;
			}
		};
	};
</script>

<div class="person">
	<strong>{reader?.name ?? t('Nome non più registrato')}</strong>
	{#if reader?.phone}<span>{reader.phone}</span>{/if}
</div>
<p bind:this={when} class={['when', { urgent: loan.dueOn < today }]}>
	{dueNote(loan.dueOn, today, lang())}
</p>
{#if loan.renewals > 0}
	<p class="meta">
		{loan.renewals === 1 ? t('rinnovato una volta') : t('rinnovato {n} volte', { n: loan.renewals })}
	</p>
{/if}
{#if loan.dueOn < today && reader}
	{#if loan.remindedOn}
		<p class="meta">{t('Sollecitato il {day}', { day: formatDay(loan.remindedOn, lang()) })}</p>
	{:else}
		<div transition:slide={{ duration: ms(500), easing: effects }}>
			<ContactLinks
				phone={reader.phone}
				text={reminderMessage(reader.name, book.title, loan.dueOn)}
				record={{ name: 'sollecitato', fields: { loan: loan.id } }}
			/>
		</div>
	{/if}
{/if}
<form method="POST" action={action('restituito')} {@attach fromAction(enhance, () => giveBack)}>
	<input type="hidden" name="loan" value={loan.id} />
	<button bind:this={returnButton} type="submit" class="btn filled">
		{#if returned && gesture?.done}
			<Check class="pop" aria-hidden="true" />
			{t('Di nuovo in biblioteca')}
		{:else}
			{#if returned}
				<span class="loading-indicator small on-primary" aria-hidden="true"></span>
			{:else}
				<Returned aria-hidden="true" />
			{/if}
			{t('Restituito')}
		{/if}
	</button>
</form>
<form class="renew" method="POST" action={action('rinnova')} {@attach fromAction(enhance, () => renew)}>
	<input type="hidden" name="loan" value={loan.id} />
	<DaysField label={t('Altri giorni')} bind:value={days} from={loan.dueOn > today ? loan.dueOn : today} />
	<button bind:this={renewButton} type="submit" class="btn tonal" disabled={!valid}>
		{#if renewed && gesture?.done}
			<Check class="pop" aria-hidden="true" />
			{t('Rinnovato')}
		{:else}
			<Renew class={renewed ? 'turning' : ''} aria-hidden="true" />
			{t('Rinnova')}
		{/if}
	</button>
</form>
<span class="sr-only" role="status">
	{#if gesture?.done}{returned ? t('Di nuovo in biblioteca') : t('Rinnovato')}{/if}
</span>

<style>
	.renew {
		display: flex;
		flex-direction: column;
		gap: 12px;
		margin-top: 12px;
	}

	.loading-indicator.on-primary {
		background: var(--md-on-primary);
	}

	.renew :global(.turning) {
		animation: turn 0.8s linear infinite;
	}

	@keyframes turn {
		to {
			rotate: 360deg;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.renew :global(.turning) {
			animation: none;
		}
	}
</style>
