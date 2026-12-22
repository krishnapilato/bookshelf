<!--
  Sollecitare un lettore con il messaggio già scritto: WhatsApp, SMS o una telefonata. Il link apre l'app
  giusta; intanto il modulo nascosto registra il sollecito, così la scheda smette di chiederlo.
-->
<script lang="ts">
	import { enhance } from '$app/forms';
	import { fromAction } from 'svelte/attachments';
	import Chat from '~icons/material-symbols/chat-outline-rounded';
	import Sms from '~icons/material-symbols/sms-outline-rounded';
	import Call from '~icons/material-symbols/call-outline-rounded';
	import { t } from '#lib/i18n/index.ts';
	import { action } from '#lib/library/action.ts';
	import { internationalNumber } from '#lib/library/messages.ts';

	interface Props {
		phone: string | null;
		text: string;
		/** L'azione che registra il sollecito, con i suoi campi nascosti. */
		record: { name: string; fields: Record<string, string> };
	}

	let { phone, text, record }: Props = $props();

	let form: HTMLFormElement | undefined = $state();

	/** Il link si apre normalmente; il modulo parte subito dopo, senza portare via la pagina. */
	function recordContact(): void {
		form?.requestSubmit();
	}
</script>

<div class="contact">
	{#if phone}
		<a
			class="btn tonal"
			href={`https://wa.me/${internationalNumber(phone).slice(1)}?text=${encodeURIComponent(text)}`}
			target="_blank"
			rel="noopener noreferrer"
			onclick={recordContact}
		>
			<Chat aria-hidden="true" />
			WhatsApp
		</a>
		<a
			class="btn tonal"
			href={`sms:${internationalNumber(phone)}?body=${encodeURIComponent(text)}`}
			onclick={recordContact}
		>
			<Sms aria-hidden="true" />
			SMS
		</a>
		<a class="btn tonal" href={`tel:${internationalNumber(phone)}`} onclick={recordContact}>
			<Call aria-hidden="true" />
			{t('Chiama')}
		</a>
	{/if}
</div>

<form method="POST" action={action(record.name)} bind:this={form} {@attach fromAction(enhance)} hidden>
	{#each Object.entries(record.fields) as [name, value] (name)}
		<input type="hidden" {name} {value} />
	{/each}
</form>

<style>
	/* WhatsApp, il più usato, su tutta la riga; sotto, a metà, gli altri due. */
	.contact {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 8px;
	}

	.contact .btn {
		min-width: 0;
		padding: 0 12px;
	}

	.contact .btn:first-child {
		grid-column: 1 / -1;
	}
</style>
