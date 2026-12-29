import { expect, test, type Page } from '@playwright/test';
import { OPENING_BOOKS, PAGE_SIZE, shelf } from './helpers.ts';

const list = (page: Page) => page.getByRole('region', { name: 'Elenco' });
const rows = (page: Page) => list(page).getByRole('listitem');

test('the switch next to the filters turns the shelf into a list and back', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('link', { name: 'Mostra come elenco' }).click();
	await expect(page).toHaveURL(/vista=elenco/);
	await expect(rows(page)).toHaveCount(OPENING_BOOKS);
	await expect(shelf(page)).toHaveCount(0);

	await page.getByRole('link', { name: 'Mostra lo scaffale' }).click();
	await expect(shelf(page)).toBeVisible();
	await expect(page).not.toHaveURL(/vista/);
});

test('searching keeps the list, and scrolling it loads the next books', async ({ page }) => {
	await page.goto('/?vista=elenco');
	// The field only answers the ready page: try again until the search arrives in the URL.
	await expect(async () => {
		await page.getByRole('searchbox').fill('');
		await page.getByRole('searchbox').fill('mulino');
		await expect(page).toHaveURL(/q=mulino&vista=elenco/, { timeout: 2000 });
	}).toPass();
	await expect(rows(page)).toHaveCount(PAGE_SIZE);
	await list(page)
		.locator('.scroller')
		.evaluate((el) => {
			el.scrollTop = el.scrollHeight;
		});
	await expect(rows(page)).toHaveCount(PAGE_SIZE * 2);
});

test('a row says title and author, and only that: nothing opens', async ({ page }) => {
	await page.goto(`/?q=${encodeURIComponent('Il giardino di Putignano')}&vista=elenco`);
	const row = rows(page).first();
	await expect(row).toContainText('Il giardino di Putignano');
	await expect(row).toContainText('Vitalico Annunziata');
	await expect(rows(page).getByRole('button')).toHaveCount(0);
	await expect(rows(page).getByRole('link')).toHaveCount(0);
	// Also on the ready page: the change of animated view only answers then.
	await page.waitForTimeout(1500);
	await row.click();
	await page.waitForTimeout(500);
	await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('the list scrolls from the keyboard', async ({ page }) => {
	await page.goto('/?vista=elenco');
	const scroller = list(page).locator('.scroller');
	await scroller.focus();
	await expect(scroller).toBeFocused();
	await expect(async () => {
		await page.keyboard.press('End');
		expect(await scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
	}).toPass();
});

test('scrolling the list the books stay behind, then stand upright again', async ({ page }) => {
	await page.goto('/?vista=elenco');
	const scroller = list(page).locator('.scroller');
	const tilted = () =>
		scroller.locator('[data-spine]').evaluateAll((books) => books.filter((book) => book.style.rotate).length);
	await expect(async () => {
		// Little by little, like a wheel: a jump moves nothing.
		await scroller.evaluate(async (el) => {
			for (let i = 0; i < 15; i++) {
				el.scrollTop += 30;
				await new Promise(requestAnimationFrame);
			}
		});
		expect(await tilted()).toBeGreaterThan(0);
	}).toPass();
	await expect.poll(tilted).toBe(0);
});

test('the books fly between shelf and list: the plank stays still, and every row ends up readable', async ({
	page
}) => {
	test.slow();
	await page.goto('/');
	// Only on page ready the click animates the change; first, it would be any link.
	await expect(page.locator('.books.in-3d')).toBeVisible({ timeout: 60_000 });
	await page.evaluate(() => {
		let spill = 0;
		const watch = () => {
			spill = Math.max(spill, document.documentElement.scrollHeight - window.innerHeight);
			document.body.dataset['spill'] = String(spill);
			requestAnimationFrame(watch);
		};
		watch();
	});
	await page.getByRole('link', { name: 'Mostra come elenco' }).click();
	await expect(page).toHaveURL(/vista=elenco/);
	await expect(page.locator('canvas.stage')).toBeHidden({ timeout: 60_000 });
	expect(await page.evaluate(() => document.body.dataset['spill']), 'No horizontal overflow').toBe('0');
	await expect(rows(page).first()).toBeVisible();
	const hidden = await rows(page).evaluateAll(
		(items) => items.filter((row) => getComputedStyle(row).visibility !== 'visible').length
	);
	expect(hidden).toBe(0);

	await page.evaluate(() => {
		const tops = new Set<number>();
		const watch = () => {
			const plank = document.querySelector('.shelf .plank');
			if (plank) tops.add(Math.round(plank.getBoundingClientRect().top));
			document.body.dataset['tops'] = [...tops].join();
			requestAnimationFrame(watch);
		};
		watch();
	});
	await page.getByRole('link', { name: 'Mostra lo scaffale' }).click();
	await expect(page.locator('.books.in-3d')).toBeVisible({ timeout: 60_000 });
	await expect(page.locator('canvas.stage')).toBeHidden({ timeout: 60_000 });
	expect(await page.evaluate(() => document.body.dataset['tops']?.split(',').length)).toBe(1);
});

test('a second click while the books are flying is not lost', async ({ page }) => {
	test.slow();
	await page.goto('/');
	await expect(page.locator('.books.in-3d')).toBeVisible({ timeout: 60_000 });
	await page.getByRole('link', { name: 'Mostra come elenco' }).click();
	await page.waitForTimeout(700);
	await page.getByRole('link', { name: /^Mostra/ }).click();
	await expect(shelf(page)).toBeVisible({ timeout: 60_000 });
	await expect(page).not.toHaveURL(/vista/, { timeout: 60_000 });
});
test('keeps the latest query when typing during a switch', async ({ page }) => {
	test.slow();
	await page.goto('/');
	await expect(page.locator('.books.in-3d')).toBeVisible({ timeout: 60000 });
	await page.getByRole('link', { name: 'Mostra come elenco' }).click();
	await page.getByRole('searchbox').fill('giardino di putignano');
	await expect(page).toHaveURL(/q=giardino\+di\+putignano&vista=elenco/, { timeout: 30000 });
	await expect(rows(page)).toHaveCount(1);
	await expect(rows(page).first()).toContainText('Il giardino di Putignano');
});
