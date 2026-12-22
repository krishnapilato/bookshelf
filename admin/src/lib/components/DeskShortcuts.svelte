<!-- Cosa è fuori e chi richiamare: icona, colore dello stato e numero; il nome intero compare al passaggio. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { defaultCriteria, writeCriteria, type Criteria } from '#lib/library/criteria.ts';
	import { deskShortcuts } from '#lib/library/format.ts';
	import { lang } from '#lib/i18n/index.ts';
	import OnLoan from '~icons/material-symbols/local-library-outline-rounded';
	import Late from '~icons/material-symbols/alarm-outline-rounded';

	interface Props {
		summary: { onLoan: number; late: number };
		criteria: Criteria;
		/** Lo stato appena chiesto, anche se il server non ha ancora risposto. */
		status: Criteria['status'];
	}

	let { summary, criteria, status }: Props = $props();

	const ICONS = { loan: OnLoan, late: Late };
	const shortcuts = $derived(deskShortcuts(summary, lang()));
</script>

{#each shortcuts as shortcut (shortcut.status)}
	{const active = $derived(status === shortcut.status)}
	{const Icon = $derived(ICONS[shortcut.status])}
	<!-- Toccata di nuovo, la scorciatoia attiva toglie il suo filtro; ricerca e altri filtri restano. -->
	<a
		class="chip {shortcut.status}"
		aria-label={shortcut.label}
		title={shortcut.label}
		href={resolve(
			`/?${writeCriteria(active ? { ...criteria, status: 'all' } : { ...defaultCriteria(), status: shortcut.status }).toString()}`
		)}
		aria-current={active ? 'true' : undefined}
	>
		<Icon aria-hidden="true" />
		{shortcut.count}
	</a>
{/each}

<style>
	/* Il grigio degli altri chip con una punta del colore dello stato, che resta pieno solo nell'icona. */
	a:not([aria-current]) {
		background: color-mix(in srgb, var(--tone) 10%, var(--md-surface-container-high));
	}

	a:not([aria-current]) :global(svg) {
		color: var(--tone);
	}

	.loan {
		--tone: var(--md-primary);
	}

	.late {
		--tone: var(--md-error);
	}
</style>
