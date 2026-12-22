<!--
  L'accesso del personale, come quello di Google: un foglio bianco su due colonne, prima l'email e poi la password,
  con "Avanti" in basso a destra. Dietro, i libri sul tavolo con cui si apre anche l'app. La passkey resta a un clic, accanto. Gli errori sono note sotto il campo, mai
  allarmi: dicono cosa fare.
-->
<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { fly } from 'svelte/transition';
	import { applyAction, enhance } from '$app/forms';
	import { fromAction } from 'svelte/attachments';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Account from '~icons/material-symbols/account-circle-outline';
	import Expand from '~icons/material-symbols/expand-more-rounded';
	import Info from '~icons/material-symbols/info-outline-rounded';
	import Shown from '~icons/material-symbols/visibility-outline-rounded';
	import Hidden from '~icons/material-symbols/visibility-off-outline-rounded';
	import Mark from '#lib/components/Mark.svelte';
	import Settings from '#lib/components/Settings.svelte';
	import BooksFromAbove from '#lib/components/BooksFromAbove.svelte';
	import { lang, t, tAny } from '#lib/i18n/index.ts';
	import { ms, spatial } from '#lib/motion.ts';
	import { refuse } from '#lib/touch.ts';
	import { isCancelled, passkeyMessage } from '#lib/library/passkey.ts';
	import { browserClient } from '#lib/supabase.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const LEAVE_MS = 350;
	const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

	const errors = $derived<Partial<Record<string, string>>>(form?.errors ?? {});
	/** Dopo un rifiuto del server si torna al passo giusto: l'email se non andava, altrimenti la password. */
	const initial = untrack(() => form);
	const initialErrors: Partial<Record<string, string>> = initial?.errors ?? {};
	let step = $state<'email' | 'password'>(initial?.email && !initialErrors['email'] ? 'password' : 'email');
	let email = $state(initial?.email ?? '');
	let password = $state('');
	let revealed = $state(false);
	let emailNote = $state('');
	let busy = $state(false);
	/** Accesso riuscito: il contenuto scivola via prima di aprire il gestionale, come nell'accesso di Google. */
	let leaving = $state(false);
	let passkeyNote = $state('');
	let emailField: HTMLInputElement | undefined = $state();
	let passwordField: HTMLInputElement | undefined = $state();

	const emailError = $derived(emailNote || errors['email']);
	const passwordError = $derived(errors['password'] ?? errors['form']);

	function leave(): Promise<void> {
		leaving = true;
		return new Promise((done) => setTimeout(done, ms(LEAVE_MS)));
	}

	// Il client già pronto: Safari e Firefox vogliono la richiesta della passkey subito dopo il clic.
	onMount(() => {
		void browserClient();
		(step === 'email' ? emailField : passwordField)?.focus();
	});

	/** Primo passo: un'email che sembri tale, poi la password. Il server controlla comunque tutto. */
	async function next(): Promise<void> {
		email = email.trim();
		if (email === '') {
			emailNote = t('Scrivi l’email con cui entri nel gestionale.');
		} else if (!EMAIL.test(email)) {
			emailNote = t('Manca qualcosa nell’indirizzo: di solito è come nome@biblioteca.it.');
		} else {
			emailNote = '';
			step = 'password';
			await tick();
			passwordField?.focus();
			return;
		}
		emailField?.focus();
		refuse(emailField?.parentElement);
	}

	async function back(): Promise<void> {
		step = 'email';
		password = '';
		revealed = false;
		await tick();
		emailField?.focus();
	}

	async function signInWithPasskey(): Promise<void> {
		const supabase = await browserClient();
		if (!supabase) {
			passkeyNote = t('Nella prova locale non c’è un accesso vero: la passkey funziona online.');
			return;
		}
		busy = true;
		passkeyNote = '';
		const { error } = await supabase.auth.signInWithPasskey().catch((cause: unknown) => ({
			error: cause instanceof Error ? cause : new Error('errore')
		}));
		if (error) {
			busy = false;
			passkeyNote = isCancelled(error)
				? t('Nessuna passkey usata. Se non l’hai ancora, entra con la password e aggiungila dal tuo profilo.')
				: passkeyMessage(error, lang());
			return;
		}
		await leave();
		await goto(resolve('/'), { refreshAll: true });
	}
</script>

<svelte:head>
	<title>{t('Accesso')} — {t('Gestionale')}</title>
</svelte:head>

{#snippet note(id: string, text: string | undefined)}
	{#if text}
		<p class="note" {id} role="status">
			<Info aria-hidden="true" />
			{tAny(text)}
		</p>
	{/if}
{/snippet}

<main>
	<BooksFromAbove />
	<div class={['signin', { busy, leaving }]} aria-busy={busy}>
		{#if busy}<span class="linear-progress" role="progressbar" aria-label={t('Accesso in corso')}></span>{/if}

		<form
			method="POST"
			action="?/entra"
			novalidate
			{@attach fromAction(enhance, () => ({ cancel }) => {
				if (step === 'email') {
					cancel();
					void next();
					return;
				}
				busy = true;
				return async ({ result, update }) => {
					if (result.type === 'redirect') {
						await leave();
						await applyAction(result);
						return;
					}
					await update({ reset: false });
					busy = false;
					password = '';
					if (errors['email']) step = 'email';
					if (step === 'email') await tick().then(() => emailField?.focus());
					else passwordField?.focus();
					refuse((step === 'email' ? emailField : passwordField)?.parentElement);
				};
			})}
		>
			{#key step}
				<div class="columns" in:fly={{ x: 40, duration: ms(450), easing: spatial }}>
					<div class="intro">
						<Mark size={40} />
						{#if step === 'email'}
							<h1>{t('Accedi')}</h1>
							<p>{t('Usa l’account del gestionale di Bookshelf')}</p>
						{:else}
							<h1>{t('Ciao!')}</h1>
							<button
								type="button"
								class="chip"
								aria-label="{t('Cambia email')}: {email}"
								onclick={() => void back()}
							>
								<Account aria-hidden="true" />
								<span>{email}</span>
								<Expand aria-hidden="true" />
							</button>
						{/if}
					</div>

					<div class="fields">
						{#if step === 'email'}
							<div class={['outlined', { filled: email !== '', noted: Boolean(emailError) }]}>
								<input
									bind:this={emailField}
									bind:value={email}
									id="email"
									type="email"
									name="email"
									autocomplete="username webauthn"
									placeholder="nome@biblioteca.it"
									maxlength="254"
									required
									oninput={() => (emailNote = '')}
									aria-invalid={emailError ? 'true' : undefined}
									aria-describedby={emailError ? 'email-note' : undefined}
								/>
								<label for="email">Email</label>
							</div>
							{@render note('email-note', emailError)}
						{:else}
							<!-- L'email resta nel modulo, per il server e per i gestori di password. -->
							<input
								class="sr-only"
								type="email"
								name="email"
								value={email}
								autocomplete="username"
								tabindex="-1"
								aria-hidden="true"
							/>
							<div class={['outlined', { filled: password !== '', noted: Boolean(passwordError) }]}>
								<input
									bind:this={passwordField}
									bind:value={password}
									id="password"
									type={revealed ? 'text' : 'password'}
									name="password"
									autocomplete="current-password"
									placeholder={t('La tua password')}
									maxlength="200"
									required
									aria-invalid={passwordError ? 'true' : undefined}
									aria-describedby={passwordError ? 'password-note' : undefined}
								/>
								<label for="password">Password</label>
								<button
									type="button"
									class="icon-btn reveal"
									aria-label={revealed ? t('Nascondi la password') : t('Mostra la password')}
									aria-pressed={revealed}
									aria-controls="password"
									onclick={() => {
										revealed = !revealed;
										passwordField?.focus();
									}}
								>
									{#if revealed}<Hidden aria-hidden="true" />{:else}<Shown aria-hidden="true" />{/if}
								</button>
							</div>
							{@render note('password-note', passwordError)}
						{/if}
						{@render note('passkey-note', passkeyNote)}

						<div class="actions">
							<button type="button" class="btn text" disabled={busy} onclick={() => void signInWithPasskey()}>
								{t('Usa una passkey')}
							</button>
							<button type="submit" class="btn filled" disabled={busy}>{t('Avanti')}</button>
						</div>
					</div>
				</div>
			{/key}
		</form>
	</div>
	<div class="preferences">
		<Settings theme={data.theme} />
	</div>
</main>

<style>
	/* Qui non si scorre: i libri arrivano fino al bordo, senza lo spazio per la barra. */
	:global(html:has(.signin)) {
		scrollbar-gutter: auto;
	}

	main {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		box-sizing: border-box;
		min-height: 100dvh;
		padding: 24px;
	}

	.signin {
		position: relative;
		box-sizing: border-box;
		width: min(920px, 100%);
		padding: 40px;
		overflow: hidden;
		border-radius: var(--md-shape-l);
		background: var(--md-surface-container-lowest);
		box-shadow: 0 16px 48px rgb(0 0 0 / 36%);
	}

	/* Come sotto l'accesso di Google: la lingua a sinistra, il resto a destra. Un fondo pieno, sopra i libri. */
	.preferences {
		position: relative;
		display: flex;
		justify-content: space-between;
		width: min(920px, 100%);
		margin-top: 12px;
	}

	.preferences :global(.line) {
		gap: 0;
		width: auto;
		min-height: 40px;
		padding: 0 4px;
		border-radius: var(--md-shape-full);
		background: var(--md-surface-container-lowest);
	}

	.preferences :global(.line > svg) {
		display: none;
	}

	/* Il valore si spiega da sé: "Italiano". */
	.preferences :global(.line:first-child .name) {
		position: absolute;
		clip-path: inset(50%);
	}

	.preferences :global(.line:last-child) {
		padding-left: 16px;
	}

	.linear-progress {
		position: absolute;
		inset: 0 0 auto;
	}

	/* Mentre si entra il modulo resta visibile ma spento, sotto la striscia che corre. */
	form {
		transition:
			opacity var(--md-duration-effects) var(--md-ease-effects),
			transform var(--md-duration-spatial) var(--md-spring-spatial);
	}

	.busy form {
		opacity: 0.5;
		pointer-events: none;
	}

	.leaving form {
		opacity: 0;
		transform: translateX(-32px);
	}

	.columns {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 24px 48px;
		min-height: 260px;
	}

	.intro {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 16px;
	}

	h1 {
		margin: 8px 0 0;
		font-size: 36px;
		font-stretch: 112%;
		font-weight: 500;
		line-height: 44px;
		letter-spacing: -0.4px;
	}

	.intro p {
		margin: 0;
		font-size: 16px;
		color: var(--md-on-surface);
	}

	/* L'email scelta, come la pillola di Google: un clic per tornare a cambiarla. */
	.chip {
		position: relative;
		display: inline-flex;
		gap: 8px;
		align-items: center;
		max-width: 100%;
		min-height: 34px;
		padding: 0 8px 0 6px;
		overflow: hidden;
		border: 1px solid var(--md-outline);
		border-radius: var(--md-shape-full);
		font-size: 14px;
		font-weight: 500;
		color: var(--md-on-surface);
		background: transparent;
		cursor: pointer;
	}

	.chip span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.chip::before {
		position: absolute;
		inset: 0;
		content: '';
		background: currentcolor;
		opacity: 0;
		transition: opacity var(--md-duration-state) var(--md-ease-effects);
	}

	.chip:hover::before {
		opacity: 0.08;
	}

	.chip :global(svg) {
		flex: none;
		width: 20px;
		height: 20px;
	}

	.fields {
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding-top: 24px;
	}

	/* Il campo con l'etichetta dentro, che sale sul bordo quando si scrive. */
	.outlined {
		position: relative;
	}

	.outlined input {
		box-sizing: border-box;
		width: 100%;
		height: 56px;
		padding: 0 15px;
		border: 1px solid var(--md-outline);
		border-radius: var(--md-shape-s);
		font-size: 16px;
		color: var(--md-on-surface);
		background: transparent;
		outline: none;
	}

	.outlined:has(.reveal) input {
		padding-right: 56px;
	}

	.outlined input:hover {
		border-color: var(--md-on-surface);
	}

	.outlined input:focus {
		padding: 0 14px;
		border: 2px solid var(--md-primary);
	}

	.outlined:has(.reveal) input:focus {
		padding-right: 55px;
	}

	/* Il placeholder è un esempio: compare solo quando l'etichetta è salita. */
	.outlined input::placeholder {
		color: var(--md-on-surface-variant);
		opacity: 0;
		transition: opacity var(--md-duration-state) var(--md-ease-effects);
	}

	.outlined input:focus::placeholder {
		opacity: 0.7;
	}

	.outlined label {
		position: absolute;
		top: 28px;
		left: 11px;
		padding: 0 4px;
		font-size: 16px;
		line-height: 1;
		color: var(--md-on-surface-variant);
		background: var(--md-surface-container-lowest);
		transform: translateY(-50%);
		transition:
			top var(--md-duration-state) var(--md-ease-effects),
			font-size var(--md-duration-state) var(--md-ease-effects);
		pointer-events: none;
	}

	.outlined:focus-within label,
	.outlined.filled label {
		top: 0;
		font-size: 12px;
	}

	.outlined:focus-within label {
		color: var(--md-primary);
	}

	/* Una nota, non un allarme: il bordo si scalda appena, il testo resta sobrio. */
	.outlined.noted input:not(:focus) {
		border-color: var(--md-secondary);
	}

	.reveal {
		position: absolute;
		top: 8px;
		right: 8px;
	}

	.reveal:focus-visible {
		outline: 2px solid var(--md-primary);
		outline-offset: -2px;
	}

	.note {
		display: flex;
		gap: 8px;
		align-items: flex-start;
		margin: 0;
		font-size: 13px;
		line-height: 18px;
		color: var(--md-on-surface-variant);
	}

	.note :global(svg) {
		flex: none;
		width: 18px;
		height: 18px;
		color: var(--md-secondary);
	}

	.actions {
		display: flex;
		gap: 8px;
		align-items: center;
		justify-content: flex-end;
		margin-top: auto;
		padding-top: 32px;
	}

	.actions .filled {
		min-width: 88px;
	}

	/* Finestra stretta (o zoom al 200%): una colonna sola, e i libri intorno come sul telefono. */
	@media (width <= 840px) {
		main {
			padding: 16px;
		}

		.signin {
			max-width: 480px;
			padding: 24px;
		}

		.columns {
			grid-template-columns: 1fr;
		}

		.fields {
			padding-top: 0;
		}

		.preferences {
			max-width: 480px;
		}
	}
</style>
