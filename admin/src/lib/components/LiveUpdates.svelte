<!--
  Il catalogo si aggiorna da solo, come la lista dell'app Android: quando un telefono registra un libro o
  un collega presta, riceve o corregge qualcosa, la pagina si ricarica i dati. Più cambi ravvicinati
  (una scansione dopo l'altra) diventano un solo aggiornamento. Non disegna nulla.
-->
<script lang="ts">
	import { onMount } from 'svelte';
	import { refreshAll } from '$app/navigation';
	import { browserClient } from '#lib/supabase.ts';

	/** Abbastanza per raccogliere una raffica di cambi, poco per chi guarda lo schermo. */
	const BATCH_MS = 400;
	const TABLES = ['books', 'devices', 'genres', 'loans'] as const;

	onMount(() => {
		let timer: ReturnType<typeof setTimeout> | undefined;
		let stop: (() => void) | undefined;
		let gone = false;
		const refresh = () => {
			clearTimeout(timer);
			timer = setTimeout(() => void refreshAll(), BATCH_MS);
		};
		// Il client arriva dopo la pagina: se nel frattempo la pagina è stata lasciata, non si collega nulla.
		void browserClient().then((supabase) => {
			if (!supabase || gone) return;
			const channel = supabase.channel('catalogo');
			for (const table of TABLES) {
				channel.on('postgres_changes', { event: '*', schema: 'public', table }, refresh);
			}
			channel.subscribe();
			stop = () => void supabase.removeChannel(channel);
		});
		return () => {
			gone = true;
			clearTimeout(timer);
			stop?.();
		};
	});
</script>
