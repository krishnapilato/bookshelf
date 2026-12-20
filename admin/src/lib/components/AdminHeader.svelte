<!--
  Barra in alto come nelle app web di Google: logo e nome a sinistra, cerchio con le iniziali a destra. Il cerchio
  apre il profilo come il pannello degli account Google: email in cima, iniziali grandi, saluto, poi le azioni.
-->
<script lang="ts">
	import { tick } from 'svelte';
	import { fade, fly, scale, slide } from 'svelte/transition';
	import { applyAction, enhance } from '$app/forms';
	import { fromAction } from 'svelte/attachments';
	import { onClickOutside } from 'runed';
	import Close from '~icons/material-symbols/close-rounded';
	import Logout from '~icons/material-symbols/logout-rounded';
	import Phone from '~icons/material-symbols/phone-android-outline-rounded';
	import Fingerprint from '~icons/material-symbols/fingerprint-rounded';
	import { version } from '../../../package.json';
	import { spatial } from '#lib/motion.ts';
	import type { FieldErrors } from '#lib/library/forms.ts';
	import type { Staff } from '#lib/server/session.ts';
	import type { Device } from '#lib/server/store.ts';
	import DevicesDialog from './DevicesDialog.svelte';
	import Mark from './Mark.svelte';
	import PasskeyDialog from './PasskeyDialog.svelte';

	interface Props {
		staff: Staff;
		devices: Device[];
		/** Il QR appena creato da "Associa un telefono": tiene aperta la finestra dei telefoni. */
		pairing: { code: string; name: string } | null;
		errors: FieldErrors;
		/** Chiusa la finestra con il QR: il codice non deve restare nella pagina. */
		onpaired: () => void;
	}

	let { staff, devices, pairing, errors, onpaired }: Props = $props();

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
		<Mark size={26} />
		<span class="name"><span class="sr-only">Bookshelf, </span>Gestionale</span>
	</div>

	<div class="profile" bind:this={box}>
		<button
			type="button"
			class="avatar"
			aria-haspopup="true"
			aria-expanded={open}
			aria-controls="profilo"
			aria-label="{staff.initials}, profilo di {staff.name}"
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
				aria-label="Profilo di {staff.name}"
				transition:scale={{ start: 0.9, duration: 500, easing: spatial }}
			>
				<div class="top">
					<span class="email">{staff.email ?? 'Prova locale, senza accesso'}</span>
					<button
						type="button"
						class="icon-btn close"
						aria-label="Chiudi"
						onclick={() => {
							open = false;
						}}
					>
						<Close aria-hidden="true" />
					</button>
				</div>
				<span class="big-avatar" aria-hidden="true">{staff.initials}</span>
				<p class="hello">Ciao, {firstName}!</p>
				{#if staff.signedIn}
					<button
						type="button"
						class="manage"
						onclick={() => {
							open = false;
							passkeysOpen = true;
						}}
					>
						<Fingerprint aria-hidden="true" />
						Gestisci le passkey
					</button>
				{/if}

				<!--
					"Esci" chiede conferma senza aprire nulla di nuovo: sopra scende la domanda, e le due metà della pillola
					restano dove sono ma cambiano, "Telefoni" in "Annulla" ed "Esci" nell'uscita vera.
				-->
				<div
					class="exit-area"
					role={leaving ? 'group' : undefined}
					aria-labelledby={leaving ? 'esci-domanda' : undefined}
				>
					{#if leaving}
						<div class="question" transition:slide={{ duration: 350, easing: spatial }}>
							<p id="esci-domanda"><strong>Vuoi uscire dal gestionale?</strong></p>
							<p class="hint">
								{staff.signedIn
									? 'Per rientrare ti serviranno email e password, o la passkey.'
									: 'Nella prova locale non sei entrato: non c’è da dove uscire.'}
							</p>
						</div>
					{/if}
					<form
						method="POST"
						action="/accesso?/esci"
						class="split"
						{@attach fromAction(enhance, () => () => {
							open = false;
							signingOut = true;
							return async ({ result }) => {
								const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
								await new Promise((done) => setTimeout(done, reduced ? 0 : 450));
								await applyAction(result);
							};
						})}
					>
						<button
							bind:this={stay}
							type="button"
							class="half"
							onclick={() => {
								if (leaving) {
									leaving = false;
									return;
								}
								open = false;
								devicesOpen = true;
							}}
						>
							{#key leaving}
								<span class="label" in:fly={{ y: 8, duration: 350, easing: spatial }}>
									{#if leaving}Annulla{:else}<Phone aria-hidden="true" />Telefoni{/if}
								</span>
							{/key}
						</button>
						<button
							type={leaving ? 'submit' : 'button'}
							class={['half end', { exit: leaving }]}
							disabled={leaving && !staff.signedIn}
							onclick={(event) => {
								if (leaving) return;
								event.preventDefault();
								void askToLeave();
							}}
						>
							{#key leaving}
								<span class="label" in:fly={{ y: 8, duration: 350, easing: spatial }}>
									<Logout aria-hidden="true" />Esci
								</span>
							{/key}
						</button>
					</form>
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
	<div class="signing-out" transition:fade={{ duration: 400 }}>
		<span class="linear-progress" role="progressbar" aria-label="Uscita in corso"></span>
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
		padding: 0 16px 0 24px;
	}

	.brand {
		display: flex;
		gap: 12px;
		align-items: center;
	}

	.name {
		font-size: 22px;
		font-weight: 400;
		line-height: 28px;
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
		display: flex;
		flex-direction: column;
		align-items: center;
		box-sizing: border-box;
		width: min(410px, calc(100vw - 16px));
		padding: 12px 16px 16px;
		border-radius: var(--md-shape-l);
		color: var(--md-on-surface);
		background: var(--md-surface-container-high);
		box-shadow: var(--md-elevation-3);
		transform-origin: top right;
	}

	.top {
		position: relative;
		display: grid;
		place-items: center;
		align-self: stretch;
		min-height: 40px;
	}

	.email {
		max-width: calc(100% - 96px);
		overflow: hidden;
		font-size: 14px;
		font-weight: 500;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.close {
		position: absolute;
		top: 0;
		right: -4px;
	}

	.big-avatar {
		display: grid;
		place-items: center;
		width: 80px;
		height: 80px;
		margin-top: 16px;
		border-radius: 50%;
		font-size: 32px;
		font-weight: 500;
		color: var(--md-on-primary);
		background: var(--md-primary);
	}

	.hello {
		margin: 12px 0 0;
		font-size: 22px;
		font-weight: 400;
		line-height: 28px;
	}

	.manage {
		position: relative;
		display: inline-flex;
		gap: 8px;
		align-items: center;
		min-height: 40px;
		margin-top: 16px;
		padding: 0 24px;
		overflow: hidden;
		border: 1px solid var(--md-outline);
		border-radius: var(--md-shape-full);
		font-size: 14px;
		font-weight: 500;
		color: var(--md-primary);
		background: transparent;
		cursor: pointer;
	}

	/* Due metà di una stessa pillola, come "Aggiungi account | Esci" negli account Google. */
	.split {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 3px;
		align-self: stretch;
	}

	.half {
		position: relative;
		display: flex;
		gap: 12px;
		align-items: center;
		justify-content: center;
		min-height: 56px;
		padding: 0 16px;
		overflow: hidden;
		border: 0;
		font-size: 14px;
		font-weight: 500;
		color: var(--md-on-surface);
		background: var(--md-surface-container-lowest);
		cursor: pointer;
		transition:
			background-color var(--md-duration-effects) var(--md-ease-effects),
			color var(--md-duration-effects) var(--md-ease-effects);
	}

	.half:first-child {
		border-radius: var(--md-shape-l) 4px 4px var(--md-shape-l);
	}

	.half.end {
		border-radius: 4px var(--md-shape-l) var(--md-shape-l) 4px;
	}

	.manage::before,
	.half::before {
		position: absolute;
		inset: 0;
		content: '';
		background: currentcolor;
		opacity: 0;
		transition: opacity var(--md-duration-state) var(--md-ease-effects);
	}

	.manage:hover::before,
	.half:hover:not(:disabled)::before {
		opacity: 0.08;
	}

	.manage :global(svg),
	.half :global(svg) {
		flex: none;
		width: 20px;
		height: 20px;
	}

	.half :global(svg) {
		color: var(--md-on-surface-variant);
	}

	.manage:focus-visible,
	.half:focus-visible,
	.close:focus-visible {
		outline: 2px solid var(--md-primary);
		outline-offset: 2px;
	}

	.exit-area {
		display: flex;
		flex-direction: column;
		align-self: stretch;
		margin-top: 20px;
	}

	.question {
		padding: 0 8px 12px;
		text-align: center;
	}

	.question p {
		margin: 0;
		font-size: 14px;
	}

	.question .hint {
		margin-top: 2px;
		color: var(--md-on-surface-variant);
	}

	/* Il clic arriva sempre al pulsante: l'etichetta cambia sotto il dito e non deve sembrare un clic fuori. */
	.label {
		display: inline-flex;
		gap: 12px;
		align-items: center;
		pointer-events: none;
	}

	/* L'uscita vera: la metà destra si scalda nel rosso tenue dell'elimina dell'app. */
	.half.exit {
		color: var(--md-on-error-container);
		background: var(--md-error-container);
	}

	.half.exit :global(svg) {
		color: inherit;
	}

	.half:disabled {
		opacity: 0.6;
		cursor: default;
	}

	.foot {
		margin: 16px 0 0;
		font-size: 12px;
		line-height: 16px;
		color: var(--md-on-surface-variant);
	}

	.foot a {
		color: inherit;
	}
</style>
