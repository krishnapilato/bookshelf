import { expect, type Locator, type Page } from '@playwright/test';

export const ORIGIN = 'http://localhost:4173';
export const OPENING_BOOKS = 50;
export const PAGE_SIZE = 48;

export function shelf(page: Page): Locator {
	return page.getByRole('region', { name: 'Scaffale' });
}

export function spines(page: Page): Locator {
	return shelf(page).getByRole('button');
}

export function spine(page: Page, title: string): Locator {
	return shelf(page).getByRole('button', { name: new RegExp(`^${title},`) });
}

export function bookDialog(page: Page): Locator {
	return page.getByRole('dialog');
}

/** As a reader would do: search for the title and return the book spine found. */
export async function findBook(page: Page, title: string): Promise<Locator> {
	await page.goto(`/?q=${encodeURIComponent(title)}`);
	return spine(page, title);
}

export async function chooseFilter(page: Page, filter: string, value: string): Promise<void> {
	// A click arrived before the page is ready does not open the menu: try again until it is opened.
	const trigger = page.getByRole('button', { name: /^Filtri:/ });
	await expect(async () => {
		if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click();
		await expect(trigger).toHaveAttribute('aria-expanded', 'true', { timeout: 500 });
	}).toPass();
	await page.getByRole('menuitem', { name: new RegExp(filter) }).click();
	await page.getByRole('menuitemradio', { name: value }).click();
}

/**
 * Wait for them to finish entries and transitions (not infinite ones): contrast and texts are controlled on a
 * firm page, not half fade.
 */
export async function settled(page: Page): Promise<void> {
	await page.waitForFunction(() =>
		document
			.getAnimations()
			.every(
				(animation) =>
					animation.playState !== 'running' || animation.effect?.getTiming().iterations === Infinity
			)
	);
}
