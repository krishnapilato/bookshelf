/** The rows of the list that open and close behind their back (WAAPI: they stop by themselves). */
const REVEAL_EASE = 'cubic-bezier(.2,.7,.1,1)';
/** The closed line: only the seat of the book spine is discovered. */
const CLOSED = 'inset(8px calc(100% - 48px) 8px 8px round 16px)';
const OPEN = 'inset(0 0 0 0 round 16px)';
/** What comes into the scene one thing after the other. */
const TEXTS = '.title, .author, .year';

/** The line comes from behind the back: first his card, then title, author and year, one after the other. */
export function openRow(row: HTMLElement): void {
	row.style.visibility = 'visible';
	row.animate(
		[
			{ clipPath: CLOSED, opacity: 0 },
			{ clipPath: OPEN, opacity: 1 }
		],
		{ duration: 850, easing: REVEAL_EASE }
	);
	for (const [index, text] of [...row.querySelectorAll(TEXTS)].entries()) {
		text.animate(
			[
				{ opacity: 0, transform: 'translateX(-14px)' },
				{ opacity: 1, transform: 'none' }
			],
			{ duration: 700, delay: 160 + index * 90, easing: REVEAL_EASE, fill: 'backwards' }
		);
	}
}

/** And she closes where she was born. */
export function closeRow(row: HTMLElement, delay: number): void {
	const timing = { delay, fill: 'both', easing: 'cubic-bezier(.4,0,.6,1)' } as const;
	for (const text of row.querySelectorAll(TEXTS)) {
		text.animate(
			[
				{ opacity: 1, transform: 'none' },
				{ opacity: 0, transform: 'translateX(-14px)' }
			],
			{ ...timing, duration: 320 }
		);
	}
	row.animate(
		[
			{ clipPath: OPEN, opacity: 1 },
			{ clipPath: CLOSED, opacity: 0 }
		],
		{ ...timing, duration: 420, delay: delay + 80 }
	);
}
