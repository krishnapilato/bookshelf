<!-- Barra in alto come nelle app web di Google: logo e nome a sinistra, cerchio con le iniziali a destra. -->
<script lang="ts">
	import { fade, scale } from 'svelte/transition';
	import { applyAction, enhance } from '$app/forms';
	import { onClickOutside } from 'runed';
	import Logout from '~icons/material-symbols/logout-rounded';
	import Phone from '~icons/material-symbols/phone-android-outline-rounded';
	import Fingerprint from '~icons/material-symbols/fingerprint-rounded';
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
	let box: HTMLElement | undefined = $state();

	onClickOutside(
		() => box,
		() => {
			open = false;
		}
	);

	function closeOnEscape(event: KeyboardEvent): void {
		if (event.key === 'Escape') open = false;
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
				class="account menu-surface"
				transition:scale={{ start: 0.9, duration: 500, easing: spatial }}
			>
				<button
					type="button"
					class="menu-item"
					onclick={() => {
						open = false;
						devicesOpen = true;
					}}
				>
					<Phone aria-hidden="true" />
					Telefoni
				</button>
				<hr />
				{#if staff.signedIn}
					<button
						type="button"
						class="menu-item"
						onclick={() => {
							open = false;
							passkeysOpen = true;
						}}
					>
						<Fingerprint aria-hidden="true" />
						Passkey
					</button>
					<hr />
				{/if}
				<form
					method="POST"
					action="/accesso?/esci"
					class="logout"
					use:enhance={() => {
						open = false;
						signingOut = true;
						return async ({ result }) => {
							const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
							await new Promise((done) => setTimeout(done, reduced ? 0 : 450));
							await applyAction(result);
						};
					}}
				>
					<button type="submit" class="menu-item" disabled={!staff.signedIn}>
						<Logout aria-hidden="true" />
						Esci
					</button>
				</form>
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

	.account {
		position: absolute;
		top: calc(100% + 8px);
		right: 0;
		z-index: 30;
		min-width: 160px;
		padding: 4px 0;
		overflow: hidden;
		border-radius: var(--md-shape-m);
		transform-origin: top right;
	}

	.account .menu-item {
		gap: 12px;
	}

	hr {
		margin: 4px 0;
		border: 0;
		border-top: 1px solid var(--md-outline-variant);
	}

	.account .menu-item:disabled {
		opacity: 0.38;
		cursor: default;
	}
</style>
