<!-- Lingua e tema, nel pannello del profilo e sotto l'accesso. -->
<script lang="ts">
	import Language from '~icons/material-symbols/language';
	import Palette from '~icons/material-symbols/palette-outline';
	import { invalidate } from '$app/navigation';
	import { lang, t } from '#lib/i18n/index.ts';
	import type { Lang } from '#lib/i18n/translate.ts';
	import { LANG_COOKIE, PREFERENCES, THEME_COOKIE, type Theme } from '#lib/library/preferences.ts';
	import { remember, repaint } from '#lib/repaint.ts';
	import Choice from './Choice.svelte';

	let { theme }: { theme: Theme } = $props();

	function chooseTheme(next: Theme): void {
		remember(THEME_COOKIE, next);
		void repaint(() => {
			document.documentElement.dataset['theme'] = next;
		}).then(() => invalidate(PREFERENCES));
	}

	function chooseLang(next: Lang): void {
		remember(LANG_COOKIE, next);
		void repaint(() => invalidate(PREFERENCES));
	}
</script>

<Choice
	icon={Language}
	label={t('Lingua')}
	value={lang()}
	options={[
		{ value: 'it', label: 'Italiano' },
		{ value: 'en', label: 'English' }
	]}
	onchoose={chooseLang}
/>
<Choice
	icon={Palette}
	label={t('Tema')}
	value={theme}
	options={[
		{ value: 'system', label: t('Sistema') },
		{ value: 'light', label: t('Chiaro') },
		{ value: 'dark', label: t('Scuro') }
	]}
	onchoose={chooseTheme}
/>
