<!-- Un indirizzo sbagliato o un guasto: gli stessi libri dell'accesso, cosa è successo e la via per tornare. -->
<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import BooksFromAbove from '#lib/components/BooksFromAbove.svelte';
	import Mark from '#lib/components/Mark.svelte';
	import { t } from '#lib/i18n/index.ts';

	const missing = $derived(page.status === 404);
	const title = $derived(missing ? t('Questa pagina non c’è') : t('Qualcosa è andato storto'));
</script>

<svelte:head>
	<title>{title} — Bookshelf</title>
</svelte:head>

<main>
	<BooksFromAbove />
	<div class="message enter">
		<Mark size={40} />
		<h1>{title}</h1>
		<p>
			{missing
				? t('L’indirizzo è sbagliato, o la pagina è stata spostata.')
				: t('Riprova tra poco: i libri e i prestiti sono al sicuro.')}
		</p>
		<!-- Dopo un guasto si ricarica tutto, non solo la pagina. -->
		<a class="btn filled" href={resolve('/')} data-sveltekit-reload>{t('Torna ai libri')}</a>
	</div>
</main>

<style>
	:global(html:has(.message)) {
		scrollbar-gutter: auto;
	}

	main {
		display: grid;
		place-items: center;
		box-sizing: border-box;
		min-height: 100dvh;
		padding: 24px;
	}

	.message {
		position: relative;
		display: grid;
		justify-items: center;
		box-sizing: border-box;
		width: min(480px, 100%);
		padding: 40px;
		border-radius: var(--md-shape-l);
		text-align: center;
		background: var(--md-surface-container-lowest);
		box-shadow: 0 16px 48px rgb(0 0 0 / 36%);
	}

	h1 {
		margin: 24px 0 8px;
		font-size: 28px;
		font-weight: 400;
		line-height: 36px;
	}

	p {
		margin: 0 0 32px;
		color: var(--md-on-surface-variant);
	}
</style>
