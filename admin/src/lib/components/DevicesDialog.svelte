<!--
  I telefoni con l'app Bookshelf. "Associa un telefono" mostra un QR monouso: il telefono lo inquadra e da lì
  registra libri senza password né chiavi. Un telefono perso si revoca qui.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { scale } from 'svelte/transition';
	import { enhance } from '$app/forms';
	import { fromAction } from 'svelte/attachments';
	import Check from '~icons/material-symbols/check-rounded';
	import { formatInstant } from '#lib/i18n/translate.ts';
	import { lang, t, tAny } from '#lib/i18n/index.ts';
	import { ms, spatial } from '#lib/motion.ts';
	import { PROXY_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '$app/env/public';
	import Phone from '~icons/material-symbols/phone-android-outline-rounded';
	import Add from '~icons/material-symbols/add-rounded';
	import { action } from '#lib/library/action.ts';
	import type { FieldErrors } from '#lib/library/forms.ts';
	import type { Device } from '#lib/server/store.ts';
	import Dialog from './Dialog.svelte';
	import QrCode from './QrCode.svelte';

	interface Props {
		devices: Device[];
		/** Il codice appena creato: c'è solo nella risposta che l'ha creato. */
		pairing: { code: string; name: string } | null;
		errors: FieldErrors;
		onclose: () => void;
	}

	let { devices, pairing, errors, onclose }: Props = $props();

	let busy = $state(false);
	let adding = $state(false);
	/** Il telefono di cui si sta chiedendo conferma prima di revocarlo. */
	let revoking: string | null = $state(null);
	const when = (instant: string) =>
		formatInstant(lang(), instant, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

	/** Tutto quello che serve al telefono, nel QR: nessun indirizzo scritto dentro l'app. */
	const payload = $derived(
		pairing
			? JSON.stringify({
					v: 1,
					proxy: PROXY_URL ?? '',
					url: SUPABASE_URL ?? '',
					key: SUPABASE_PUBLISHABLE_KEY ?? '',
					code: pairing.code
				})
			: ''
	);

	/** Quando è comparso il QR: un telefono con quel nome associato da allora è quello appena inquadrato. */
	const shownAt = untrack(() => Date.now());
	/** Arriva in tempo reale (vedi LiveUpdates): il telefono ha inquadrato il QR e il proxy l'ha associato. */
	const paired = $derived(
		pairing
			? devices.find(
					(device) => device.name === pairing.name && Date.parse(device.createdAt) >= shownAt - 60_000
				)
			: undefined
	);
</script>

<Dialog title={t('Telefoni')} hint={t('Registrano i libri con l’app Bookshelf, senza password.')} {onclose}>
	{#snippet icon()}<Phone />{/snippet}
	{#snippet children(close: () => void)}
		{#if pairing && paired}
			<div class="pairing" role="status">
				<span class="check" in:scale={{ start: 0.4, duration: ms(600), easing: spatial }}>
					<Check aria-hidden="true" />
				</span>
				<p><strong>{paired.name}</strong> {t('è associato.')}</p>
				<p class="hint">{t('Da ora registra i libri, che compaiono qui da soli.')}</p>
				<button type="button" class="btn filled" onclick={close}>{t('Fatto')}</button>
			</div>
		{:else if pairing}
			<!-- Con il QR a schermo si fa una cosa sola: inquadrarlo. -->
			<div class="pairing">
				<QrCode text={payload} label={t('Codice per associare {name}', { name: pairing.name })} />
				<p><strong>{pairing.name}</strong></p>
				<p>{t('Apri l’app Bookshelf su questo telefono e inquadra il codice.')}</p>
				<p class="hint">{t('Vale 10 minuti e una volta sola.')}</p>
				{#if !PROXY_URL}
					<p class="error">
						{t('Manca l’indirizzo del proxy (PROXY_URL): il telefono non saprà dove registrare i libri.')}
					</p>
				{/if}
			</div>
		{:else}
			{#if devices.length > 0}
				<ul class="items">
					{#each devices as device (device.id)}
						<li>
							<Phone aria-hidden="true" />
							<span class="item">
								<strong>{device.name}</strong>
								<span>
									{device.lastSeenAt
										? t('usato il {day}', { day: when(device.lastSeenAt) })
										: t('associato il {day}', { day: when(device.createdAt) })}
								</span>
							</span>
							{#if revoking === device.id}
								<form method="POST" action={action('revoca')} {@attach fromAction(enhance)}>
									<input type="hidden" name="device" value={device.id} />
									<button type="submit" class="btn filled remove">{t('Revoca')}</button>
								</form>
								<button type="button" class="btn text" onclick={() => (revoking = null)}>
									{t('Annulla')}
								</button>
							{:else}
								<button type="button" class="btn text" onclick={() => (revoking = device.id)}>
									{t('Revoca')}
								</button>
							{/if}
						</li>
					{/each}
				</ul>
				{#if revoking}<p class="hint">{t('Per usarlo di nuovo andrà associato da capo.')}</p>{/if}
			{/if}

			{#if adding || devices.length === 0 || errors['name']}
				<form
					method="POST"
					action={action('associa')}
					class="add"
					novalidate
					{@attach fromAction(enhance, () => () => {
						busy = true;
						return async ({ update }) => {
							await update({ reset: false });
							busy = false;
						};
					})}
				>
					<label class="field">
						<span class="label">{t('Come lo chiami?')}</span>
						<!-- svelte-ignore a11y_autofocus -->
						<input
							name="name"
							maxlength="40"
							placeholder={t('Telefono del banco')}
							required
							autofocus
							autocomplete="off"
							aria-invalid={errors['name'] ? 'true' : undefined}
						/>
						{#if errors['name']}<span class="error">{tAny(errors['name'])}</span>{/if}
					</label>
					<button type="submit" class="btn filled" disabled={busy}>
						<Add aria-hidden="true" />
						{t('Associa un telefono')}
					</button>
				</form>
			{:else}
				<button type="button" class="btn filled" onclick={() => (adding = true)}>
					<Add aria-hidden="true" />
					{t('Associa un telefono')}
				</button>
			{/if}
		{/if}
	{/snippet}
</Dialog>

<style>
	p {
		margin: 0;
	}

	.pairing,
	.add {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.add {
		padding-top: 8px;
	}

	.pairing {
		align-items: center;
		text-align: center;
		padding: 20px 16px;
		border-radius: var(--md-shape-m);
		background: var(--md-surface-container-lowest);
	}

	.check {
		display: grid;
		place-items: center;
		width: 96px;
		height: 96px;
		border-radius: 50%;
		color: var(--md-on-primary);
		background: var(--md-primary);
	}

	.check :global(svg) {
		width: 56px;
		height: 56px;
	}

	.hint {
		color: var(--md-on-surface-variant);
	}

	/* Rosso tenue, come l'elimina dell'app: una conferma, non un allarme. */
	.remove {
		color: var(--md-on-error-container);
		background: var(--md-error-container);
	}
</style>
