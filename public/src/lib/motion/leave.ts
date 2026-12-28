/** One element after the other comes out of scene; all together last about the same, few or many that are. */
export async function leaveInTurn(
	elements: readonly HTMLElement[],
	keyframes: Keyframe[],
	duration: number,
	spread: number
): Promise<void> {
	const step = elements.length > 1 ? Math.min(40, spread / (elements.length - 1)) : 0;
	await Promise.all(
		elements.map((element, index) =>
			element
				.animate(keyframes, {
					duration,
					delay: index * step,
					// Start and stop slowly: no shots, the fade is seen all.
					easing: 'cubic-bezier(.4,0,.2,1)',
					fill: 'forwards'
				})
				// An undone animation counts as over.
				.finished.catch(() => undefined)
		)
	);
}

/** Only those who see themselves, plus a band on the sides: others are not worth waiting for them. */
export function visibleIn(
	view: HTMLElement,
	elements: Iterable<HTMLElement | undefined>,
	beside = 0
): HTMLElement[] {
	const bounds = view.getBoundingClientRect();
	return [...elements].filter((element): element is HTMLElement => {
		if (!element) return false;
		const rect = element.getBoundingClientRect();
		return (
			rect.right > bounds.left - beside &&
			rect.left < bounds.right + beside &&
			rect.bottom > bounds.top &&
			rect.top < bounds.bottom
		);
	});
}
