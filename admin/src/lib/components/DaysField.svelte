<!-- Per quanti giorni: trenta sono la proposta, la decisione è di chi sta al banco. Sotto, il giorno del rientro. -->
<script lang="ts">
	import { lang, t } from '#lib/i18n/index.ts';
	import { addDays, formatDate } from '#lib/library/format.ts';
	import { MAX_LOAN_DAYS } from '#lib/library/types.ts';
	import StepperField from './StepperField.svelte';

	interface Props {
		label: string;
		value: string;
		/** Il giorno da cui si conta. */
		from: string;
	}

	let { label, value = $bindable(), from }: Props = $props();

	const days = $derived(Number(value));
	const valid = $derived(days >= 1 && days <= MAX_LOAN_DAYS);
</script>

<StepperField
	name="days"
	{label}
	bind:value
	max={MAX_LOAN_DAYS}
	by={5}
	less={t('Meno giorni')}
	more={t('Più giorni')}
	hint={valid ? t('Rientro: {day}', { day: formatDate(addDays(from, days), lang()) }) : undefined}
	error={valid ? undefined : t('Da 1 a {n} giorni.', { n: MAX_LOAN_DAYS })}
/>
