<!-- L'accesso del personale: email e password, oppure la passkey registrata su questo computer. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { applyAction, enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import Fingerprint from '~icons/material-symbols/fingerprint-rounded';
	import Login from '~icons/material-symbols/login-rounded';
	import Mark from '#lib/components/Mark.svelte';
	import { isCancelled, passkeyMessage } from '#lib/library/passkey.ts';
	import { browserClient } from '#lib/supabase.ts';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();

	let busy = $state(false);
	/** Accesso riuscito: il contenuto scivola via prima di aprire il gestionale, come nell'accesso di Google. */
	let leaving = $state(false);
	const LEAVE_MS = 350;

	function leave(): Promise<void> {
		leaving = true;
		const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
		return new Promise((done) => setTimeout(done, reduced ? 0 : LEAVE_MS));
	}
	let passkeyError = $state('');
	const errors = $derived<Partial<Record<string, string>>>(form?.errors ?? {});

	// Il client già pronto: Safari e Firefox vogliono la richiesta della passkey subito dopo il clic.
	onMount(() => void browserClient());

	async function signInWithPasskey(): Promise<void> {
		const supabase = await browserClient();
		if (!supabase) return;
		busy = true;
		passkeyError = '';
		const { error } = await supabase.auth.signInWithPasskey().catch((cause: unknown) => ({
			error: cause instanceof Error ? cause : new Error('errore')
		}));
		if (error) {
			busy = false;
			passkeyError = isCancelled(error)
				? 'Nessuna passkey usata. Se non l’hai ancora, entra con la password e aggiungila dal tuo profilo.'
				: passkeyMessage(error);
			return;
		}
		await leave();
		await goto(resolve('/'), { refreshAll: true });
	}
</script>

<svelte:head>
	<title>Accesso — Gestionale</title>
</svelte:head>

<main>
	<div class="card login enter" class:busy class:leaving style:--i={0} aria-busy={busy}>
		{#if busy}<span class="linear-progress" role="progressbar" aria-label="Accesso in corso"></span>{/if}
		<div class="mark"><Mark size={32} /></div>
		<h1>Gestionale</h1>
		<p class="subtitle">Bookshelf · il catalogo della biblioteca</p>

		<form
			method="POST"
			action="?/entra"
			novalidate
			use:enhance={() => {
				busy = true;
				return async ({ result, update }) => {
					if (result.type === 'redirect') {
						await leave();
						await applyAction(result);
						return;
					}
					await update({ reset: false });
					busy = false;
				};
			}}
		>
			<label class="field">
				Email
				<input
					type="email"
					name="email"
					autocomplete="username webauthn"
					value={form?.email ?? ''}
					required
					aria-invalid={errors['email'] ? 'true' : undefined}
					aria-describedby={errors['email'] ? 'email-error' : undefined}
				/>
				{#if errors['email']}<span class="error" id="email-error">{errors['email']}</span>{/if}
			</label>
			<label class="field">
				Password
				<input
					type="password"
					name="password"
					autocomplete="current-password"
					required
					aria-invalid={errors['password'] ? 'true' : undefined}
					aria-describedby={errors['password'] ? 'password-error' : undefined}
				/>
				{#if errors['password']}<span class="error" id="password-error">{errors['password']}</span>{/if}
			</label>
			{#if errors['form']}<p class="error" role="alert">{errors['form']}</p>{/if}
			<button type="submit" class="btn filled" disabled={busy}>
				<Login aria-hidden="true" />
				Entra
			</button>
		</form>

		<div class="or" aria-hidden="true"><span>oppure</span></div>

		<button type="button" class="btn outlined" disabled={busy} onclick={() => void signInWithPasskey()}>
			<Fingerprint aria-hidden="true" />
			Entra con la passkey
		</button>
		{#if passkeyError}<p class="error" role="alert">{passkeyError}</p>{/if}
	</div>
</main>

<style>
	main {
		display: grid;
		place-items: center;
		min-height: 100dvh;
		padding: 24px;
		box-sizing: border-box;
	}

	.login {
		position: relative;
		overflow: hidden;
		display: flex;
		flex-direction: column;
		gap: 16px;
		width: min(400px, 100%);
		padding: 40px 36px 32px;
		box-sizing: border-box;
		border-radius: var(--md-shape-xl);
	}

	/* Mentre si entra il modulo resta visibile ma spento, sotto la striscia che corre. */
	.login > :not(.linear-progress) {
		transition:
			opacity var(--md-duration-effects) var(--md-ease-effects),
			transform var(--md-duration-spatial) var(--md-spring-spatial);
	}

	.login.busy > :not(.linear-progress) {
		opacity: 0.5;
		pointer-events: none;
	}

	.login.leaving > :not(.linear-progress) {
		opacity: 0;
		transform: translateX(-32px);
	}

	.mark {
		margin: 0 auto;
	}

	h1 {
		margin: 0;
		font-size: 28px;
		font-weight: 500;
		text-align: center;
	}

	.subtitle {
		margin: -8px 0 8px;
		color: var(--md-on-surface-variant);
		text-align: center;
	}

	form {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.btn {
		justify-content: center;
		width: 100%;
	}

	.or {
		display: flex;
		gap: 12px;
		align-items: center;
		font-size: 13px;
		color: var(--md-on-surface-variant);
	}

	.or::before,
	.or::after {
		flex: 1;
		height: 1px;
		content: '';
		background: var(--md-outline-variant);
	}

	.error {
		margin: 0;
	}
</style>
