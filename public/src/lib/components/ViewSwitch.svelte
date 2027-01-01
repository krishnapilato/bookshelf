<!--
  A single icon, inside the search bar next to the filters: it leads to the other view and turns into the next
  one. It is a link, because the view lies in the URL as a search and filters.
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { writeCriteria, type Criteria } from '#lib/catalog/criteria.ts';

	import { TEXT } from '#lib/text.ts';

	interface Props {
		criteria: Criteria;
		/** The simple click passes here, to animate the change; with Ctrl or from central key remains a link. */
		onswitch: () => void;
	}

	let { criteria, onswitch }: Props = $props();

	const list = $derived(criteria.view === 'list');
	const label = $derived(list ? TEXT.showShelf : TEXT.showList);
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
	<span class="to-list"></span>
	<span class="to-shelf"></span>
	<span class="view-label">{list ? TEXT.shelf : TEXT.list}</span>
</a>

<style>
	span {
		display: flex;
		grid-area: 1 / 1;
		transition:
			opacity var(--md-duration-effects) var(--md-ease-effects),
			transform var(--md-duration-spatial) var(--md-spring-spatial);
	}

	.to-list,
	.to-shelf {
		background: currentcolor;
		mask: url('./icons/format-list-bulleted-rounded.svg?no-inline') center / contain no-repeat;
		width: 22px;
		height: 22px;
	}

	.icon-btn:is(:hover, :focus-visible) {
		color: var(--md-primary);
	}

	.to-shelf {
		mask-image: url('./icons/shelves-rounded.svg?no-inline');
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
