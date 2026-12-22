import type { Locator, Page, TestInfo } from '@playwright/test';

const PROJECTS = ['chrome', 'firefox', 'safari', 'zoom-200'];

/**
 * I browser girano in parallelo sullo stesso catalogo in memoria: chi modifica un libro usa il proprio,
 * così due browser non si contendono lo stesso prestito o lo stesso titolo.
 */
export function slot(testInfo: TestInfo): number {
	return Math.max(PROJECTS.indexOf(testInfo.project.name), 0);
}

/** Gli autori su cui lavora ogni browser: un pezzo di catalogo che gli altri non toccano. */
export function shelf(testInfo: TestInfo): string {
	return ['Albani', 'Bellini', 'Ferri', 'Greco'][slot(testInfo)] ?? 'Albani';
}

export function rows(page: Page): Locator {
	return page.getByRole('region', { name: 'Libri' }).locator('[id^="riga-"]');
}

/**
 * Aspetta che finiscano le animazioni d'entrata e le transizioni (non quelle infinite, come l'alone del
 * pulsante principale): contrasto e testo si controllano sulla pagina ferma, non a metà dissolvenza.
 */
export async function settled(page: Page): Promise<void> {
	await page.waitForFunction(
		() =>
			document.querySelector('[data-moving]') === null &&
			document.getAnimations().every(
				(animation) =>
					animation.playState !== 'running' ||
					animation.effect?.getTiming().iterations === Infinity ||
					// I respiri di "Nuovo prestito": un richiamo, non un'entrata da aspettare.
					(animation as CSSAnimation).animationName === 'breathe'
			)
	);
}

/**
 * Il testo di ogni riga, letto direttamente nella pagina. Locator.allInnerTexts() fa andare in crash Firefox
 * sotto Playwright su queste righe (con innerText letto dalla pagina non succede).
 */
export async function rowTexts(page: Page): Promise<string[]> {
	await settled(page);
	return page.evaluate(() =>
		Array.from(
			document.querySelectorAll<HTMLElement>('[aria-label="Libri"] [id^="riga-"]'),
			(row) => row.innerText
		)
	);
}

export function openPanel(page: Page): Locator {
	return page.locator('[id^="libro-"]');
}

/** Apre la prima riga della tabella e restituisce il suo pulsante. */
export async function openFirstRow(page: Page): Promise<Locator> {
	const row = rows(page).first();
	await row.click();
	await openPanel(page).waitFor();
	return row;
}
