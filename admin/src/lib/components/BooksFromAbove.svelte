<!--
  Lo sfondo della prima schermata dell'app: libri sparsi su un tavolo, visti dall'alto, che cadono al loro posto uno
  dopo l'altro. Sul computer il disegno del telefono si ripete tre volte, sfalsato. Solo decorativo.
-->
<script lang="ts">
	import { CLOTHS } from '#lib/library/spine.ts';
	import { TABLE_BOOKS } from '#lib/library/table-books.ts';

	const PICTURE = 400;
	/** Di quanto sale ogni copia: così non si vede che è lo stesso disegno. */
	const COPIES = [-190, -60, -240];
	const IVORY = '#efe8d8';
	const IVORY_INK = '#9a3b26';

	/** Il titolo va a capo tra le parole, quando una riga passerebbe il bordo della copertina. */
	function lines(title: string): string[] {
		const found: string[] = [];
		for (const word of title.split(' ')) {
			const last = found.at(-1);
			if (last !== undefined && `${last} ${word}`.length <= 9) found[found.length - 1] = `${last} ${word}`;
			else found.push(word);
		}
		return found;
	}

	const books = TABLE_BOOKS.map(([at, print, title, author, x, y, turn, w, h]) => {
		const [cloth, accent] = CLOTHS[at] ?? CLOTHS[0];
		const words = lines(title);
		const size = words.some((word) => word.length > 9) ? 11 : 14;
		const top = print === 'label' ? h * 0.13 : h * 0.17;
		const label = h * 0.34;
		return {
			...{ print, author, x, y, turn, w, h, cloth, accent, size, top, label },
			title: words,
			ink: print === 'label' ? IVORY_INK : accent,
			// Sull'etichetta il titolo sta in mezzo, altrimenti parte dall'alto.
			line: print === 'label' ? top + label / 2 - ((words.length - 1) * size * 1.15) / 2 : top + size,
			middle: w * 0.55
		};
	});
</script>

<svg viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
	<defs>
		<linearGradient id="luce" x1="0" y1="0" x2="1" y2="1">
			<stop offset="0" stop-color="#fff" stop-opacity="0.1" />
			<stop offset="0.5" stop-color="#fff" stop-opacity="0" />
			<stop offset="1" stop-color="#000" stop-opacity="0.1" />
		</linearGradient>
	</defs>
	{#each COPIES as rise, copy (copy)}
		<g transform="translate({copy * PICTURE} {rise})">
			{#each books as book, index (index)}
				<g
					transform="translate({book.x} {book.y}) rotate({book.turn}) translate({-book.w / 2} {-book.h / 2})"
				>
					<g class="book" style:--i={index}>
						<rect class="shade" y="4" width={book.w} height={book.h} rx="4" />
						<rect width={book.w} height={book.h} rx="4" fill={book.cloth} />
						{#if book.print === 'frame'}
							<rect
								x={book.w * 0.17}
								y={book.w * 0.07}
								width={book.w * 0.76}
								height={book.h - book.w * 0.14}
								fill="none"
								stroke={book.accent}
								stroke-width={book.w * 0.012}
							/>
						{:else if book.print === 'label'}
							<rect x={book.w * 0.195} y={book.top} width={book.w * 0.71} height={book.label} fill={IVORY} />
						{:else}
							<rect y={book.h * 0.72} width={book.w} height={book.h * 0.2} fill={book.accent} />
						{/if}
						<rect x={book.w * 0.1} width="1.4" height={book.h} fill="#000" opacity="0.22" />
						<rect x={book.w * 0.1 + 1.4} width="1" height={book.h} fill="#fff" opacity="0.14" />
						<text fill={book.ink} font-size={book.size} text-anchor="middle">
							{#each book.title as line, row (row)}
								<tspan x={book.middle} y={book.line + row * book.size * 1.15} dy="0.35em">{line}</tspan>
							{/each}
						</text>
						<text
							x={book.middle}
							y={book.print === 'band' ? book.h * 0.64 : book.h * 0.86}
							fill={book.accent}
							font-size="9"
							text-anchor="middle"
						>
							{book.author}
						</text>
						<rect width={book.w} height={book.h} rx="4" fill="url(#luce)" />
					</g>
				</g>
			{/each}
		</g>
	{/each}
</svg>

<style>
	svg {
		position: fixed;
		inset: 0;
		width: 100%;
		height: 100%;
		background: var(--md-surface-container-high);
	}

	.shade {
		opacity: 0.38;
		filter: blur(5px);
	}

	text {
		font-family: 'Noto Serif', Georgia, serif;
	}

	.book {
		transform-box: fill-box;
		transform-origin: center;
		animation: land var(--md-duration-spatial) var(--md-spring-spatial) backwards;
		animation-delay: calc(var(--i) * var(--md-cascade) / 3);
	}

	@keyframes land {
		from {
			opacity: 0;
			transform: scale(1.25) rotate(12deg);
		}
	}
</style>
