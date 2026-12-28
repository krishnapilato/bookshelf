<!--
  Render a static plank beneath the moving books. The book layer draws the same plank with contact shadows.
-->
<script lang="ts">
	import { asset } from '$app/paths';
	import { useResizeObserver } from 'runed';
	import { report } from '#lib/report.ts';
	import { PLANK_OVERLAP } from '#lib/shelf3d/measures.ts';

	let { ondrawn }: { ondrawn: () => void } = $props();

	let canvas: HTMLCanvasElement | undefined = $state();
	let drawn = $state(false);

	async function draw(): Promise<void> {
		try {
			const { getEngine } = await import('#lib/shelf3d/engine.ts');
			const engine = await getEngine(asset('models/book-shelf.glb'));
			const plank = canvas?.parentElement;
			if (!canvas || !plank) return;
			const floor = plank.getBoundingClientRect().top + PLANK_OVERLAP - canvas.getBoundingClientRect().top;
			engine.drawBooks(canvas, [], { floor, ground: 1, plank: 1 });
			drawn = true;
			ondrawn();
		} catch (error) {
			report('3D plank unavailable; using the CSS plank', error);
		}
	}

	useResizeObserver(
		() => canvas,
		() => void draw()
	);
</script>

<canvas bind:this={canvas} class={{ drawn }} aria-hidden="true"></canvas>

<style>
	/* The same place as the layer of books: same view, same perspective. */
	canvas {
		position: absolute;
		right: 0;
		bottom: var(--plank-edge);
		left: 0;
		width: 100%;
		height: calc(var(--layer-height) * 1px);
		pointer-events: none;
		opacity: 0;
	}

	.drawn {
		opacity: 1;
	}
</style>
