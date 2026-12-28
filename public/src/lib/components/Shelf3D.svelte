<!--
  3D layer over the shelf. Three.js loads only after the first display: if WebGL or the model are not available
  the shelf remains in CSS and `onready` does not snap.
-->
<script lang="ts">
	import { asset } from '$app/paths';
	import { feel, feelRolling } from '#lib/motion/feel.ts';
	import { report } from '#lib/report.ts';
	import type { ShelfItem } from '#lib/catalog/shelf.ts';
	import type { ShelfScene } from '#lib/shelf3d/scene.ts';

	interface Props {
		items: ShelfItem[];
		buttons: Record<string, HTMLElement | undefined>;
		/** The books are still waiting to fall on the shelf. */
		waiting: () => boolean;
		onready: () => void;
	}

	const MODELS = { shelf: asset('models/book-shelf.glb'), hand: asset('models/book.glb') };

	let { items, buttons, waiting, onready }: Props = $props();

	let canvas: HTMLCanvasElement | undefined = $state();
	let scene: ShelfScene | null = $state(null);

	$effect(() => {
		const target = canvas;
		if (!target) return;
		let cancelled = false;
		let created: ShelfScene | null = null;
		import('#lib/shelf3d/scene.ts')
			.then(({ createShelfScene }) =>
				createShelfScene(target, MODELS.shelf, {
					waiting,
					onrendered: () => {
						if (!cancelled) onready();
					},
					onevent: feel,
					onrolling: feelRolling
				})
			)
			.then((ready) => {
				created = ready;
				if (cancelled) {
					ready.dispose();
					return;
				}
				scene = ready;
				// At the first click the flight is already ready, including model: no wait between the click and
				// the departure.
				void import('#lib/shelf3d/hand-stage.ts').then(({ prepareHand }) => prepareHand(MODELS));
				void import('#lib/shelf3d/flight.ts');
			})
			.catch((error: unknown) => {
				report('3D shelf unavailable; using the CSS shelf', error);
				scene = null;
			});
		return () => {
			cancelled = true;
			created?.dispose();
		};
	});

	/** The finger is on this book: he dresses already, and when he flies he is ready. */
	export function prepare(item: ShelfItem): void {
		if (scene) void import('#lib/shelf3d/hand-stage.ts').then(({ prepareBook }) => prepareBook(MODELS, item));
	}

	$effect(() => {
		scene?.setBooks(
			items.flatMap((item) => {
				const el = buttons[item.book.id];
				return el ? [{ item, el }] : [];
			})
		);
	});
</script>

<canvas bind:this={canvas} class="shelf-3d" data-part="layer" aria-hidden="true"></canvas>

<style>
	.shelf-3d {
		position: absolute;
		inset: 0 0 var(--plank-edge);
		z-index: 1;
		width: 100%;
		height: calc(100% - var(--plank-edge));
		pointer-events: none;

		/* Falling, the books come by fading from above, not by a net cut. */
		mask-image: linear-gradient(transparent, #000 44px);
	}
</style>
