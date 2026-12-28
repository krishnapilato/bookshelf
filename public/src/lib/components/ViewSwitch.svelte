<!--
  Un'icona sola, dentro la barra di ricerca accanto ai filtri: porta all'altra vista e si trasforma nella
  prossima. È un link, perché la vista sta nell'URL come ricerca e filtri.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import ListIcon from '~icons/material-symbols/format-list-bulleted-rounded';
	import ShelfIcon from '~icons/material-symbols/shelves-rounded';
	import { writeCriteria, type Criteria } from '#lib/catalog/criteria.ts';

	import { getText, locale } from '#lib/text.ts';

	let text = $derived.by(() => {
		$locale;
		return getText();
	});
	interface Props {
		criteria: Criteria;
		/** Il clic semplice passa di qui, per animare il cambio; con Ctrl o da tasto centrale resta un link. */
		onswitch: () => void;
	}

	let { criteria, onswitch }: Props = $props();

	const list = $derived(criteria.view === 'list');
	const label = $derived(list ? text.showShelf : text.showList);
	const href = $derived.by(() => {
		const params = writeCriteria({ ...criteria, view: list ? 'shelf' : 'list' }).toString();
		return params ? resolve(`/?${params}`) : resolve('/');
	});
</script>

<a
	{href}
	class={['icon-btn', { list }]}
	aria-label={label}
	title={label}
	onclick={(event: MouseEvent) => {
		if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		onswitch();
	}}
>
	<span class="to-list"><ListIcon aria-hidden="true" /></span>
	<span class="to-shelf"><ShelfIcon aria-hidden="true" /></span>
	<span class="view-label">{list ? text.shelf : text.list}</span>
</a>

<style>
	span {
		display: flex;
		grid-area: 1 / 1;
		transition:
			opacity var(--md-duration-effects) var(--md-ease-effects),
			transform var(--md-duration-spatial) var(--md-spring-spatial);
	}

	.icon-btn :global(svg) {
		width: 26px;
		height: 26px;
	}

	.icon-btn:is(:hover, :focus-visible) {
		color: var(--md-primary);
	}

	.to-shelf {
		opacity: 0;
		transform: rotate(-90deg) scale(0.4);
	}

	.list .to-shelf {
		opacity: 1;
		transform: none;
	}

	.list .to-list {
		opacity: 0;
		transform: rotate(90deg) scale(0.4);
	}

	.view-label {
		display: none;
	}

	@media (width <= 560px) and (height > 500px) {
		.icon-btn {
			width: auto;
			grid-template-columns: 28px auto;
			gap: 6px;
			padding: 0 16px 0 10px;
			background: var(--md-surface-container-high);
			font-size: 16px;
			font-weight: 600;
			color: var(--md-on-surface);
		}

		.view-label {
			display: block;
			grid-area: 1 / 2;
		}
	}
</style>
