<script lang="ts">
	import { onMount } from 'svelte';
	import { setLanguage, type Language } from '#lib/text.ts';
	import Settings from '~icons/material-symbols/tune-rounded';
	import Light from '~icons/material-symbols/light-mode-rounded';
	import Dark from '~icons/material-symbols/dark-mode-rounded';
	import { onClickOutside } from 'runed';

	let open = $state(false);
	let root: HTMLElement;
	let dark = $state(false);
	let language = $state<Language>('it');
	onClickOutside(
		() => root,
		() => {
			open = false;
		}
	);

	onMount(() => {
		language = localStorage.getItem('bookshelf-language') === 'en' ? 'en' : 'it';
		dark = localStorage.getItem('bookshelf-theme') === 'dark';
		setLanguage(language);
		applyTheme(dark);
	});

	function animate(change: () => void): void {
		change();
	}

	function applyTheme(next: boolean): void {
		dark = next;
		localStorage.setItem('bookshelf-theme', next ? 'dark' : 'light');
		animate(() => (document.documentElement.dataset['theme'] = next ? 'dark' : 'light'));
	}

	function chooseLanguage(next: Language): void {
		language = next;
		localStorage.setItem('bookshelf-language', next);
		animate(() => {
			setLanguage(next);
			document.documentElement.lang = next;
		});
	}
</script>

<div class="preferences" bind:this={root}>
	<button
		class="icon-btn"
		type="button"
		aria-label={language === 'it' ? 'Preferenze' : 'Preferences'}
		aria-expanded={open}
		onclick={() => (open = !open)}
	>
		<Settings aria-hidden="true" />
	</button>
	{#if open}
		<div
			class="panel"
			role="dialog"
			tabindex="-1"
			aria-label={language === 'it' ? 'Preferenze' : 'Preferences'}
			onkeydown={(event) => {
				if (event.key === 'Escape') open = false;
			}}
		>
			<p>{language === 'it' ? 'Aspetto' : 'Appearance'}</p>
			<div class="choices" role="group" aria-label={language === 'it' ? 'Tema' : 'Theme'}>
				<button class={{ chosen: !dark }} aria-pressed={!dark} onclick={() => applyTheme(false)}>
					<Light />{language === 'it' ? 'Chiaro' : 'Light'}
				</button>
				<button class={{ chosen: dark }} aria-pressed={dark} onclick={() => applyTheme(true)}>
					<Dark />{language === 'it' ? 'Scuro' : 'Dark'}
				</button>
			</div>
			<p>{language === 'it' ? 'Lingua' : 'Language'}</p>
			<div class="choices" role="group" aria-label={language === 'it' ? 'Lingua' : 'Language'}>
				<button
					class={{ chosen: language === 'it' }}
					aria-pressed={language === 'it'}
					onclick={() => chooseLanguage('it')}
				>
					Italiano
				</button>
				<button
					class={{ chosen: language === 'en' }}
					aria-pressed={language === 'en'}
					onclick={() => chooseLanguage('en')}
				>
					English
				</button>
			</div>
		</div>
	{/if}
</div>

<style>
	.preferences {
		position: fixed;
		z-index: 50;
		right: max(24px, env(safe-area-inset-right));
		bottom: max(24px, env(safe-area-inset-bottom));
	}
	.icon-btn {
		width: 60px;
		height: 60px;
		display: grid;
		place-items: center;
		border: 1px solid color-mix(in srgb, var(--md-primary) 20%, transparent);
		border-radius: 22px;
		color: var(--md-on-secondary-container);
		background: var(--md-secondary-container);
		cursor: pointer;
		box-shadow: 0 5px 16px rgb(22 34 50 / 18%);
		transition:
			transform 220ms cubic-bezier(0.2, 0, 0, 1),
			box-shadow 220ms ease;
	}
	.icon-btn:hover {
		transform: translateY(-2px);
		box-shadow: 0 8px 20px rgb(22 34 50 / 22%);
	}
	.icon-btn:hover,
	.icon-btn[aria-expanded='true'] {
		color: var(--md-primary);
		background: var(--md-surface-container-high);
	}
	.icon-btn :global(svg) {
		width: 27px;
		height: 27px;
	}
	.panel {
		position: absolute;
		z-index: 20;
		bottom: calc(100% + 12px);
		right: 0;
		width: min(290px, calc(100vw - 32px));
		padding: 16px;
		border: 1px solid var(--md-outline-variant);
		border-radius: 24px;
		color: var(--md-on-surface);
		background: var(--md-surface-container-lowest);
		box-shadow: 0 12px 32px rgb(22 34 50 / 18%);
		animation: preferences-in 220ms cubic-bezier(0.2, 0, 0, 1) both;
	}
	p {
		margin: 4px 4px 10px;
		font-size: 14px;
		font-weight: 600;
	}
	.choices {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 8px;
		margin-bottom: 16px;
	}
	.choices:last-child {
		margin-bottom: 0;
	}
	.choices button {
		min-height: 42px;
		display: flex;
		gap: 7px;
		align-items: center;
		justify-content: center;
		border: 1px solid var(--md-outline-variant);
		border-radius: 15px;
		color: var(--md-on-surface);
		background: var(--md-surface-container-low);
		cursor: pointer;
	}
	.choices button.chosen {
		color: var(--md-on-secondary-container);
		background: var(--md-secondary-container);
		border-color: transparent;
	}
	.choices :global(svg) {
		width: 18px;
		height: 18px;
	}
	@keyframes preferences-in {
		from {
			opacity: 0;
			transform: translateY(8px) scale(0.98);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.icon-btn,
		.panel {
			transition: none;
			animation: none;
		}
	}
</style>
