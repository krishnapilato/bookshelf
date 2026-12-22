<!--
  Intestazione, ricerca e chip restano fermi in cima mentre i libri scorrono sotto. "Torna su" compare solo quando è chiaro che si vuole tornare in cima: uno schermo intero
  risalito, o un colpo deciso; se ne va scendendo, o dopo un po' di riposo.
-->
<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { fly } from 'svelte/transition';
	import gsap from 'gsap';
	import Up from '~icons/material-symbols/arrow-upward-rounded';
	import { t } from '#lib/i18n/index.ts';
	import { calm, spatial } from '#lib/motion.ts';
	import { glideTo } from '#lib/scroll.ts';

	interface Props {
		/** Il gruppo aperto: "Torna su" riporta al suo titolo. */
		section: { id: string; label: string } | null;
		held: boolean;
		children: Snippet;
	}

	let { section, held, children }: Props = $props();

	/** Meno di così non è un gesto: è l'ultimo assestamento dello scorrimento. */
	const STILL_PX = 3;
	const FLICK_PX = 90;
	const REST_MS = 3000;

	let bar: HTMLElement | undefined = $state();
	let wantsTop = $state(false);
	let last = 0;
	let climbed = 0;
	let rest: ReturnType<typeof setTimeout> | undefined;

	function forget(): void {
		climbed = 0;
		wantsTop = false;
	}

	function follow(): void {
		const moved = scrollY - last;
		if (Math.abs(moved) < STILL_PX) return;
		last = scrollY;
		if (moved > 0) {
			forget();
			return;
		}
		climbed -= moved;
		const far = scrollY > innerHeight * 1.5;
		wantsTop = far && (wantsTop || climbed > innerHeight || -moved > FLICK_PX);
		clearTimeout(rest);
		rest = setTimeout(forget, REST_MS);
	}

	onMount(() => {
		last = scrollY;
		gsap.ticker.add(follow);
		return () => {
			clearTimeout(rest);
			gsap.ticker.remove(follow);
		};
	});

	function backUp(): void {
		const head = section ? document.getElementById(section.id) : null;
		const top = head ? head.getBoundingClientRect().top + scrollY - (bar?.offsetHeight ?? 0) - 12 : 0;
		forget();
		// Già sopra il gruppo: si va in cima.
		glideTo(top < scrollY - 1 ? top : 0);
	}
</script>

<div class="bar" id="testata" bind:this={bar} inert={held}>
	{@render children()}
	{#if wantsTop && !held}
		<div class="up" transition:fly={{ y: -48, duration: calm() ? 0 : 600, easing: spatial }}>
			<button type="button" class="btn" onclick={backUp}>
				<Up aria-hidden="true" />
				{section ? t('Torna a «{name}»', { name: section.label }) : t('Torna su')}
			</button>
		</div>
	{/if}
</div>

<style>
	.bar {
		position: sticky;
		top: 0;
		z-index: 4;
		background: var(--md-surface);
	}

	.up {
		position: absolute;
		top: calc(100% + 8px);
		right: 0;
		left: 0;
		z-index: -1;
		display: grid;
		justify-items: center;
		pointer-events: none;
	}

	.up .btn {
		pointer-events: auto;
		min-height: 44px;
		padding: 0 20px 0 16px;
		color: var(--md-on-primary-container);
		background: var(--md-primary-container);
		box-shadow: var(--md-elevation-2);
	}

	/* In una finestra bassa, o con lo zoom al 200%, la barra ferma coprirebbe quasi tutti i libri. */
	@media (height <= 600px) {
		.bar {
			position: relative;
		}

		.up {
			position: fixed;
			top: 12px;
		}
	}
</style>
