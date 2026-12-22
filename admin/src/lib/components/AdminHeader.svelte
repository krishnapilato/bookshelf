<!--
  Barra in alto come nelle app web di Google: logo e nome a sinistra, cerchio con le iniziali a destra. Il cerchio
  apre il profilo: il saluto, chi è entrato, poi le voci in schede bianche.
-->
<script lang="ts">
	import { tick } from 'svelte';
	import { fade, scale } from 'svelte/transition';
	import { applyAction, enhance } from '$app/forms';
	import { fromAction } from 'svelte/attachments';
	import { onClickOutside } from 'runed';
	import Close from '~icons/material-symbols/close-rounded';
	import Logout from '~icons/material-symbols/logout-rounded';
	import Passkey from '~icons/material-symbols/passkey-outline-rounded';
	import Phone from '~icons/material-symbols/phone-android-outline-rounded';
	import { version } from '../../../package.json';
	import { t } from '#lib/i18n/index.ts';
	import { ms, spatial } from '#lib/motion.ts';
	import type { Theme } from '#lib/library/preferences.ts';
	import type { FieldErrors } from '#lib/library/forms.ts';
	import type { Staff } from '#lib/server/session.ts';
	import type { Device } from '#lib/server/store.ts';
	import DevicesDialog from './DevicesDialog.svelte';
	import Mark from './Mark.svelte';
	import PasskeyDialog from './PasskeyDialog.svelte';
	import Settings from './Settings.svelte';

	interface Props {
		staff: Staff;
		theme: Theme;
		devices: Device[];
		/** Il QR appena creato da "Associa un telefono": tiene aperta la finestra dei telefoni. */
		pairing: { code: string; name: string } | null;
		errors: FieldErrors;
		/** Chiusa la finestra con il QR: il codice non deve restare nella pagina. */
		onpaired: () => void;
	}

	let { staff, theme, devices, pairing, errors, onpaired }: Props = $props();

	let devicesOpen = $state(false);
	/** Uscita in corso: la pagina sfuma sotto la striscia di avanzamento, poi compare l'accesso. */
	let signingOut = $state(false);
	let passkeysOpen = $state(false);

	let open = $state(false);
	/** "Ciao, Krishna!": solo il nome, come nel menu degli account Google. */
	const firstName = $derived(staff.name.split(/\s+/)[0] ?? staff.name);
	let box: HTMLElement | undefined = $state();

	onClickOutside(
		() => box,
		() => {
			open = false;
		}
	);

	/** "Esci" chiede conferma sul pannello stesso; il focus va su "Annulla", la scelta che non fa danni. */
	let leaving = $state(false);
	let stay: HTMLButtonElement | undefined = $state();

	async function askToLeave(): Promise<void> {
		leaving = true;
		await tick();
		stay?.focus();
	}

	$effect(() => {
		if (!open) leaving = false;
	});

	function closeOnEscape(event: KeyboardEvent): void {
		if (event.key !== 'Escape') return;
		// Esc prima annulla la domanda, poi chiude il pannello.
		if (leaving) leaving = false;
		else open = false;
	}
</script>

<svelte:window onkeydown={closeOnEscape} />

<header>
	<div class="brand">
		<Mark size={20} />
		<span class="name">Bookshelf<span class="sr-only">, {t('Gestionale')}</span></span>
	</div>

	<div class="profile" bind:this={box}>
		<button
			type="button"
			class="avatar"
			aria-haspopup="true"
			aria-expanded={open}
			aria-controls="profilo"
			aria-label="{staff.initials}, {t('profilo di {name}', { name: staff.name })}"
			onclick={() => {
				open = !open;
			}}
		>
			{staff.initials}
		</button>

		{#if open}
			<div
				id="profilo"
				class="account"
				role="dialog"
				aria-label={t('Profilo di {name}', { name: staff.name })}
				transition:scale={{ start: 0.9, duration: ms(500), easing: spatial }}
			>
				<div class="who">
					<span class="avatar big" aria-hidden="true">{staff.initials}</span>
					<p class="hello">{t('Ciao, {name}!', { name: firstName })}</p>
					<p class="email">{staff.email ?? t('Prova locale, senza accesso')}</p>
					<button
						type="button"
						class="icon-btn close"
						aria-label={t('Chiudi')}
						onclick={() => {
							open = false;
						}}
					>
						<Close aria-hidden="true" />
					</button>
				</div>

				<div class="card"><Settings {theme} /></div>
				<div class="card">
					{#if staff.signedIn}
						<button
							type="button"
							class="line"
							onclick={() => {
								open = false;
								passkeysOpen = true;
							}}
						>
							<Passkey aria-hidden="true" />{t('Gestisci le passkey')}
						</button>
					{/if}
					<button
						type="button"
						class="line"
						onclick={() => {
							open = false;
							devicesOpen = true;
						}}
					>
						<Phone aria-hidden="true" />{t('Telefoni')}
					</button>
				</div>

				<!-- "Esci" chiede conferma lì dov'è, senza aprire nulla di nuovo. -->
				<div class="card">
					{#if leaving}
						<form
							method="POST"
							action="/accesso?/esci"
							class="line question"
							role="group"
							aria-labelledby="esci-domanda"
							{@attach fromAction(enhance, () => () => {
								open = false;
								signingOut = true;
								return async ({ result }) => {
									await new Promise((done) => setTimeout(done, ms(450)));
									await applyAction(result);
								};
							})}
						>
							<Logout aria-hidden="true" />
							<span id="esci-domanda" class="pop">{t('Vuoi uscire?')}</span>
							<div class="answers pop">
								<button
									bind:this={stay}
									type="button"
									class="btn text"
									onclick={(event) => {
										// Il pulsante sparisce con la domanda: non deve sembrare un clic fuori dal pannello.
										event.stopPropagation();
										leaving = false;
									}}
								>
									{t('Annulla')}
								</button>
								<button type="submit" class="btn exit" disabled={!staff.signedIn}>{t('Esci')}</button>
							</div>
						</form>
					{:else}
						<button type="button" class="line" onclick={() => void askToLeave()}>
							<Logout aria-hidden="true" />{t('Esci')}
						</button>
					{/if}
				</div>

				<!-- Chi l'ha fatto e la versione: prima in fondo alla pagina, ora qui dove si cerca chi sei. -->
				<p class="foot">
					<a
						href="https://www.linkedin.com/in/khovakrishnapilato/"
						target="_blank"
						rel="author noopener noreferrer"
					>
						Khova Krishna Pilato
					</a>
					· v{version}
				</p>
			</div>
		{/if}
	</div>
</header>

{#if signingOut}
	<div class="signing-out" transition:fade={{ duration: ms(400) }}>
		<span class="linear-progress" role="progressbar" aria-label={t('Uscita in corso')}></span>
	</div>
{/if}

{#if passkeysOpen}
	<PasskeyDialog
		onclose={() => {
			passkeysOpen = false;
		}}
	/>
{/if}

{#if devicesOpen || pairing}
	<DevicesDialog
		{devices}
		{pairing}
		{errors}
		onclose={() => {
			devicesOpen = false;
			if (pairing) onpaired();
		}}
	/>
{/if}

<style>
	.signing-out {
		position: fixed;
		inset: 0;
		z-index: 100;
		background: var(--md-surface);
	}

	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		min-height: 64px;
		padding: 0 24px;
	}

	.brand {
		display: flex;
		gap: 10px;
		align-items: center;
	}

	.brand .name {
		font-size: 18px;
		font-stretch: 112%;
		font-weight: 500;
		line-height: 24px;
		color: var(--md-on-surface-variant);
	}

	.profile {
		position: relative;
	}

	.avatar {
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		font-size: 14px;
		font-weight: 600;
		color: var(--md-on-primary);
		background: var(--md-primary);
		cursor: pointer;
		transition: box-shadow var(--md-duration-effects) var(--md-ease-effects);
	}

	.avatar.big {
		width: 56px;
		height: 56px;
		margin: 0 auto 8px;
		font-size: 22px;
		cursor: default;
	}

	button.avatar:hover,
	button.avatar[aria-expanded='true'] {
		box-shadow: 0 0 0 4px var(--md-surface-container-highest);
	}

	/* Il pannello degli account: un foglio chiaro dagli angoli larghi, con dentro le azioni su fondo bianco. */
	.account {
		position: absolute;
		top: calc(100% + 8px);
		right: -8px;
		z-index: 30;
		box-sizing: border-box;
		width: min(360px, calc(100vw - 16px));
		max-height: calc(100dvh - 72px);
		padding: 12px;
		overflow-y: auto;
		border-radius: 28px;
		color: var(--md-on-surface);
		background: var(--md-surface-container-high);
		box-shadow: var(--md-elevation-3);
		transform-origin: top right;
	}

	.who {
		position: relative;
		padding: 8px 44px 16px;
		text-align: center;
	}

	.who p {
		margin: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.who .hello {
		font-size: 22px;
		line-height: 28px;
	}

	.who .email {
		font-size: 13px;
		line-height: 18px;
		color: var(--md-on-surface-variant);
	}

	.close {
		position: absolute;
		top: 0;
		right: 0;
	}

	/* Le schede di Google: righe bianche quasi unite, tonde solo agli estremi. */
	.card {
		display: grid;
		gap: 2px;
		margin-bottom: 8px;
	}

	.card :global(.line) {
		background: var(--md-surface-container-lowest);
		border-radius: 4px;
	}

	.card :global(.line:first-child) {
		border-top-left-radius: 20px;
		border-top-right-radius: 20px;
	}

	.card :global(.line:last-child) {
		border-bottom-right-radius: 20px;
		border-bottom-left-radius: 20px;
	}

	.card :global(.pick) {
		margin: 0 -8px 0 auto;
	}

	/* La domanda sta nella riga stessa, senza cambiarne l'altezza. */
	.answers {
		display: flex;
		gap: 4px;
		margin: 0 -8px 0 auto;
	}

	.answers .btn {
		min-height: 32px;
		padding: 0 12px;
	}

	/* L'uscita vera: il rosso tenue dell'elimina dell'app. */
	.btn.exit {
		color: var(--md-on-error-container);
		background: var(--md-error-container);
	}

	.foot {
		margin: 12px 0 4px;
		font-size: 12px;
		text-align: center;
		line-height: 16px;
		color: var(--md-on-surface-variant);
	}

	.foot a {
		color: inherit;
	}
</style>
