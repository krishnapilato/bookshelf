<!-- Un codice QR disegnato con quadratini SVG: nessuna immagine, nessun HTML iniettato. -->
<script lang="ts">
	import { encode } from 'uqr';

	let { text, label }: { text: string; label: string } = $props();

	const qr = $derived(encode(text, { ecc: 'M', border: 2 }));
	/** Un solo tracciato con tutti i moduli scuri: più leggero di un rettangolo per modulo. */
	const path = $derived(
		qr.data
			.flatMap((row, y) => row.map((dark, x) => (dark ? `M${String(x)} ${String(y)}h1v1h-1z` : '')))
			.join('')
	);
</script>

<svg viewBox="0 0 {qr.size} {qr.size}" role="img" aria-label={label} shape-rendering="crispEdges">
	<rect width={qr.size} height={qr.size} fill="#fff" />
	<path d={path} fill="#000" />
</svg>

<style>
	svg {
		display: block;
		width: 240px;
		height: 240px;
		border-radius: var(--md-shape-m);
	}
</style>
