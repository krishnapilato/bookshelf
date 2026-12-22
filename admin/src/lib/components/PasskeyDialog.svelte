<!-- Le passkey di chi è entrato: quelle che ha, e una nuova per questo computer (impronta, volto o PIN). -->
<script lang="ts">
	import { onMount } from 'svelte';
	import Fingerprint from '~icons/material-symbols/fingerprint-rounded';
	import { formatInstant } from '#lib/i18n/translate.ts';
	import { lang, t } from '#lib/i18n/index.ts';
	import { passkeyMessage } from '#lib/library/passkey.ts';
	import { browserClient } from '#lib/supabase.ts';
	import Dialog from './Dialog.svelte';

	interface Passkey {
		id: string;
		friendly_name?: string;
		created_at: string;
		last_used_at?: string;
	}

	let { onclose }: { onclose: () => void } = $props();

	let passkeys: Passkey[] | null = $state(null);
	let busy = $state(false);
	let note = $state('');
	let failure = $state('');
	/** La passkey di cui si sta chiedendo conferma prima di toglierla. */
	let removing: string | null = $state(null);
	const when = (instant: string) =>
		formatInstant(lang(), instant, { day: 'numeric', month: 'long', year: 'numeric' });

	/** Anche per avere il client già pronto: al clic il browser vuole la passkey subito, senza attese. */
	async function load(): Promise<void> {
		const supabase = await browserClient();
		const { data, error } = (await supabase?.auth.passkey.list()) ?? { data: [], error: null };
		if (error) failure = passkeyMessage(error, lang());
		passkeys = data ?? [];
	}

	onMount(() => void load());

	async function add(): Promise<void> {
		busy = true;
		note = '';
		failure = '';
		try {
			const supabase = await browserClient();
			if (!supabase) return;
			const { error } = await supabase.auth.registerPasskey();
			if (error) failure = passkeyMessage(error, lang());
			else note = t('Fatto: la prossima volta entri senza password.');
			await load();
		} catch (error) {
			failure = passkeyMessage(error instanceof Error ? error : { message: 'errore' }, lang());
		} finally {
			busy = false;
		}
	}

	async function remove(id: string): Promise<void> {
		busy = true;
		note = '';
		failure = '';
		const supabase = await browserClient();
		const { error } = (await supabase?.auth.passkey.delete({ passkeyId: id })) ?? { error: null };
		if (error) failure = passkeyMessage(error, lang());
		removing = null;
		await load();
		busy = false;
	}
</script>

<Dialog
	title="Passkey"
	hint={t('Entra con impronta, volto o PIN di questo computer, senza password.')}
	{onclose}
>
	{#snippet icon()}<Fingerprint />{/snippet}
	{#if passkeys === null}
		<span class="loading-indicator small" role="progressbar" aria-label={t('Carico le passkey')}></span>
	{:else if passkeys.length > 0}
		<ul class="items">
			{#each passkeys as passkey (passkey.id)}
				<li>
					<Fingerprint aria-hidden="true" />
					<span class="item">
						<strong>{passkey.friendly_name ?? 'Passkey'}</strong>
						<span>
							{passkey.last_used_at
								? t('usata il {day}', { day: when(passkey.last_used_at) })
								: t('aggiunta il {day}', { day: when(passkey.created_at) })}
						</span>
					</span>
					{#if removing === passkey.id}
						<button
							type="button"
							class="btn filled remove"
							disabled={busy}
							onclick={() => void remove(passkey.id)}
						>
							{t('Togli')}
						</button>
						<button type="button" class="btn text" onclick={() => (removing = null)}>{t('Annulla')}</button>
					{:else}
						<button type="button" class="btn text" onclick={() => (removing = passkey.id)}>
							{t('Togli')}
						</button>
					{/if}
				</li>
			{/each}
		</ul>
	{:else}
		<p class="empty">{t('Non ne hai ancora nessuna.')}</p>
	{/if}

	{#if failure}<p class="error" role="alert">{failure}</p>{/if}
	{#if note}<p class="note" role="status">{note}</p>{/if}

	<button type="button" class="btn filled" disabled={busy || passkeys === null} onclick={() => void add()}>
		{#if busy}
			<span class="loading-indicator small" aria-hidden="true"></span>
		{:else}
			<Fingerprint aria-hidden="true" />
		{/if}
		{t('Aggiungi una passkey')}
	</button>
</Dialog>

<style>
	p {
		margin: 0;
	}

	.empty {
		color: var(--md-on-surface-variant);
		padding: 16px;
		border-radius: var(--md-shape-m);
		text-align: center;
		background: var(--md-surface-container-lowest);
	}

	.error {
		color: var(--md-error);
	}

	.note {
		color: var(--md-success);
	}

	/* Rosso tenue, come l'elimina dell'app: una conferma, non un allarme. */
	.remove {
		color: var(--md-on-error-container);
		background: var(--md-error-container);
	}
</style>
