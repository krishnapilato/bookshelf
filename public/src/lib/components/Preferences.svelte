<script lang="ts">
	import { onMount } from 'svelte';
	import { setLanguage, type Language } from '#lib/text.ts';
	import Settings from '~icons/material-symbols/tune-rounded';
	import { onClickOutside } from 'runed';

	let open = $state(false);
	let root: HTMLElement;
	let dark = $state(false);
	let language = $state<Language>('it');
	const languages = [
		{ value: 'it', label: 'Italiano' },
		{ value: 'en', label: 'English' }
	] as const;
	const preferencesLabel = $derived(language === 'it' ? 'Preferenze' : 'Preferences');
	const languageLabel = $derived(language === 'it' ? 'Lingua' : 'Language');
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
		document.documentElement.lang = language;
		applyTheme(dark);
	});

	function applyTheme(next: boolean): void {
		dark = next;
		localStorage.setItem('bookshelf-theme', next ? 'dark' : 'light');
		document.documentElement.dataset['theme'] = next ? 'dark' : 'light';
	}

	function chooseLanguage(next: Language): void {
		language = next;
		localStorage.setItem('bookshelf-language', next);
		setLanguage(next);
		document.documentElement.lang = next;
	}
</script>

<div class="preferences" bind:this={root}>
	<button
		class="icon-btn"
		type="button"
		aria-label={preferencesLabel}
		aria-expanded={open}
		onclick={() => (open = !open)}
	>
		<Settings aria-hidden="true" />
	</button>
	{#if open}
		<div
			class="panel enter"
			role="dialog"
			tabindex="-1"
			aria-label={preferencesLabel}
			onkeydown={(event) => {
				if (event.key === 'Escape') open = false;
			}}
		>
			<p>{language === 'it' ? 'Aspetto' : 'Appearance'}</p>
			<div class="choices" role="group" aria-label={language === 'it' ? 'Tema' : 'Theme'}>
				<button
					class={{ chosen: !dark }}
					aria-pressed={!dark}
					onclick={() => {
						applyTheme(false);
					}}
				>
					{language === 'it' ? 'Chiaro' : 'Light'}
				</button>
				<button
					class={{ chosen: dark }}
					aria-pressed={dark}
					onclick={() => {
						applyTheme(true);
					}}
				>
					{language === 'it' ? 'Scuro' : 'Dark'}
				</button>
			</div>
			<p>{languageLabel}</p>
			<div class="choices" role="group" aria-label={languageLabel}>
				{#each languages as { value, label } (value)}
					<button
						class={{ chosen: language === value }}
						aria-pressed={language === value}
						onclick={() => {
							chooseLanguage(value);
						}}
					>
						{label}
					</button>
				{/each}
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
		border-radius: var(--md-shape-m);
		color: var(--md-on-secondary-container);
		background: var(--md-secondary-container);
		box-shadow: var(--md-elevation-2);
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

	@media (width <= 560px), (height <= 500px) {
		.preferences {
			right: max(16px, env(safe-area-inset-right));
			bottom: max(12px, env(safe-area-inset-bottom));
		}

		.icon-btn {
			width: 48px;
			height: 48px;
		}
	}

	.panel {
		position: absolute;
		bottom: calc(100% + 12px);
		right: 0;
		box-sizing: border-box;
		width: min(324px, calc(100vw - 32px));
		padding: 16px;
		border: 1px solid var(--md-outline-variant);
		border-radius: var(--md-shape-l);
		background: var(--md-surface-container-lowest);
		box-shadow: var(--md-elevation-2);
		animation-duration: var(--md-duration-effects);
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
		border: 0;
		border-radius: var(--md-shape-s);
		color: var(--md-on-surface);
		background: var(--md-surface-container-low);
		cursor: pointer;
	}

	.choices button.chosen {
		color: var(--md-on-secondary-container);
		background: var(--md-secondary-container);
	}
</style>
