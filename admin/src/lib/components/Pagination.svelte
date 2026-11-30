<!-- Quanti libri a sinistra, le pagine a destra come pulsanti a cerchio di Material. Sempre 20 per pagina. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import Previous from '~icons/material-symbols/chevron-left-rounded';
	import Next from '~icons/material-symbols/chevron-right-rounded';
	import { PAGE_SIZE, writeCriteria, type Criteria } from '#lib/library/criteria.ts';

	interface Props {
		criteria: Criteria;
		page: number;
		pages: number;
		total: number;
		shown: number;
	}

	let { criteria, page, pages, total, shown }: Props = $props();

	const number = new Intl.NumberFormat('it-IT');

	function query(changes: Partial<Criteria>): string {
		return writeCriteria({ ...criteria, ...changes }).toString();
	}

	/** Prima, ultima e le pagine vicine a quella attuale; i buchi diventano "…". */
	const visible = $derived(
		[...new Set([1, page - 1, page, page + 1, pages])]
			.filter((n) => n >= 1 && n <= pages)
			.toSorted((a, b) => a - b)
	);
	const from = $derived(total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1);
</script>

<nav aria-label="Pagine">
	<span class="range">
		{number.format(from)}–{number.format(from + Math.max(shown - 1, 0))} di {number.format(total)}
	</span>

	{#if pages > 1}
		<div class="pages">
			{#if page > 1}
				<a
					class="icon-btn"
					href={resolve(`/?${query({ page: page - 1 })}`)}
					aria-label="Pagina precedente"
					data-sveltekit-reset="false"
				>
					<Previous aria-hidden="true" />
				</a>
			{/if}
			{#each visible as n, index (n)}
				{#if index > 0 && n - (visible[index - 1] ?? n) > 1}<span class="gap" aria-hidden="true">…</span>{/if}
				<a
					class="icon-btn page"
					class:current={n === page}
					href={resolve(`/?${query({ page: n })}`)}
					aria-current={n === page ? 'page' : undefined}
					data-sveltekit-reset="false"
				>
					{number.format(n)}
				</a>
			{/each}
			{#if page < pages}
				<a
					class="icon-btn"
					href={resolve(`/?${query({ page: page + 1 })}`)}
					aria-label="Pagina successiva"
					data-sveltekit-reset="false"
				>
					<Next aria-hidden="true" />
				</a>
			{/if}
		</div>
	{/if}
</nav>

<style>
	nav {
		display: flex;
		gap: 12px 24px;
		align-items: center;
		justify-content: space-between;
		padding: 12px 4px 0;
	}

	.range {
		color: var(--md-on-surface-variant);
	}

	.pages {
		display: flex;
		gap: 4px;
		align-items: center;
	}

	.page {
		width: auto;
		min-width: 40px;
		padding: 0 8px;
		box-sizing: border-box;
		font-weight: 600;
		color: var(--md-on-surface);
		transition: border-radius var(--md-duration-spatial) var(--md-spring-spatial);
	}

	.page.current {
		border-radius: var(--md-shape-s);
		color: var(--md-on-primary);
		background: var(--md-primary);
	}

	.gap {
		width: 24px;
		text-align: center;
		color: var(--md-on-surface-variant);
	}
</style>
