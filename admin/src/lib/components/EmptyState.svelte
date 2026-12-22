<!-- Quando la tabella è vuota: il primo giorno (scaffale vuoto) o una ricerca senza risultati. -->
<script lang="ts">
	import { t } from '#lib/i18n/index.ts';
	import SearchOff from '~icons/material-symbols/search-off-rounded';
	import Shelves from '~icons/material-symbols/shelves-outline-rounded';

	/** `large`: da solo al centro della pagina, il primo giorno. */
	let { catalogEmpty, large = false }: { catalogEmpty: boolean; large?: boolean } = $props();
</script>

{#snippet message()}
	<div class={['empty-state enter', { large }]} style:--i={2}>
		{#if catalogEmpty}
			<!-- Lo scaffale si riempie da solo mentre l'app registra i libri. -->
			<span class="empty-icon"><Shelves aria-hidden="true" /></span>
			<p class="empty-title">{t('Lo scaffale è vuoto')}</p>
			<p>
				{t('Inquadra il codice di un libro con l’app Bookshelf: comparirà qui da solo, in pochi secondi.')}
			</p>
		{:else}
			<span class="empty-icon"><SearchOff aria-hidden="true" /></span>
			<p class="empty-title">{t('Nessun libro con questi criteri')}</p>
			<p>{t('Prova a togliere un filtro o a cercare con meno parole.')}</p>
		{/if}
	</div>
{/snippet}

{#if large}
	<!-- Il primo giorno non c'è nulla da cercare né filtrare: solo il messaggio, finché arriva il primo libro. -->
	<main class="first-day">
		<h1 class="sr-only">{t('Catalogo e prestiti')}</h1>
		{@render message()}
	</main>
{:else}
	{@render message()}
{/if}

<style>
	.first-day {
		display: grid;
		flex: 1;
		place-items: center;
		padding-bottom: 64px;
	}

	.large {
		gap: 8px;
	}

	.large .empty-icon {
		width: 128px;
		height: 128px;
	}

	.large .empty-icon :global(svg) {
		width: 64px;
		height: 64px;
	}

	.large .empty-title {
		font-size: 32px;
		line-height: 40px;
	}

	.large p:last-child {
		max-width: 420px;
		font-size: 18px;
		line-height: 28px;
	}
</style>
