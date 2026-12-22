<!-- Chi ha il libro: un riquadro per ogni copia in prestito. -->
<script lang="ts">
	import { slide } from 'svelte/transition';
	import { t, tAny } from '#lib/i18n/index.ts';
	import type { FieldErrors } from '#lib/library/forms.ts';
	import type { Book, LoanView } from '#lib/library/types.ts';
	import { effects, ms } from '#lib/motion.ts';
	import LoanCard from './LoanCard.svelte';

	interface Props {
		book: Book;
		loans: LoanView[];
		today: string;
		errors: FieldErrors;
		onreturned: () => void;
	}

	let { book, loans, today, errors, onreturned }: Props = $props();
</script>

<aside class="panel" aria-label={t('Prestiti')}>
	<h3>{loans.length === 1 ? t('In prestito') : t('{n} copie in prestito', { n: loans.length })}</h3>
	{#each loans as view (view.loan.id)}
		<section class="panel-item" transition:slide={{ duration: ms(500), easing: effects }}>
			<LoanCard {book} {view} {today} {onreturned} />
		</section>
	{/each}
	{#if errors['form']}<p class="error" role="alert">{tAny(errors['form'])}</p>{/if}
</aside>

<style>
	.error {
		margin: 0;
		color: var(--md-error);
	}
</style>
