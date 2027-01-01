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
		await page.getByRole('searchbox').fill('mulino');
		await page.getByRole('searchbox').press('Enter');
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

test('the list stops on whole rows, and the last one has room below', async ({ page }) => {
	await page.goto('/?vista=elenco');
	const scroller = list(page).locator('.scroller');
	/** How much of a row is hidden under the strip of the letter. */
	const hidden = () =>
		scroller.evaluate((el) => {
			const line = el.getBoundingClientRect().top + (el.querySelector('h2')?.offsetHeight ?? 0);
			const row = [...el.querySelectorAll('li')].find((li) => li.getBoundingClientRect().bottom > line + 1);
			return Math.max(0, Math.round(line - (row?.getBoundingClientRect().top ?? 0)));
		});
	const at = () => scroller.evaluate((el) => el.scrollTop);
	const to = (top: number) => scroller.evaluate((el, top) => (el.scrollTop = top), top);
	// Only the ready page answers: try again from the top until it does.
	await expect(async () => {
		await to(0);
		await page.waitForTimeout(400);
		await to(40);
		await expect.poll(hidden, { timeout: 2000 }).toBe(0);
	}).toPass();
	for (const by of [130, 470, -60]) {
		// The row before has just stopped.
		await page.waitForTimeout(600);
		const before = await at();
		await to(before + by);
		// It never goes back against the reader.
		await expect
			.poll(async () => (await hidden()) === 0 && ((await at()) - before) * Math.sign(by) >= Math.abs(by) - 1)
			.toBe(true);
	}
	const room = await scroller.evaluate((el) => {
		el.scrollTop = el.scrollHeight;
		const last = [...el.querySelectorAll('li')].at(-1);
		return el.getBoundingClientRect().bottom - (last?.getBoundingClientRect().bottom ?? 0);
	});
	// Fractions of a pixel aside.
	expect(Math.abs(room - 20)).toBeLessThan(2);
});

test('a list row opens the book and keeps the search and focus on return', async ({ page }) => {
	await page.goto('/?q=Il+giardino+di+Putignano&vista=elenco');
	const button = rows(page).first().getByRole('button');
	await expect(button).toContainText('Il giardino di Putignano');
	await expect(button).toContainText('Vitalico Annunziata');
	await expect(async () => {
		await button.click();
		await expect(page.getByRole('dialog')).toBeVisible({ timeout: 1500 });
	}).toPass();
	await expect(page).toHaveURL(/vista=elenco&libro=/);
	await page.goBack();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(button).toBeFocused();
	await expect(page).toHaveURL(/vista=elenco$/);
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
test('keeps the latest query when searching during a switch', async ({ page }) => {
	test.slow();
	await page.goto('/');
	await expect(page.locator('.books.in-3d')).toBeVisible({ timeout: 60000 });
	await page.getByRole('link', { name: 'Mostra come elenco' }).click();
	await page.getByRole('searchbox').fill('giardino di putignano');
	await page.getByRole('searchbox').press('Enter');
	await expect(page).toHaveURL(/q=giardino\+di\+putignano&vista=elenco/, { timeout: 30000 });
	await expect(rows(page)).toHaveCount(1);
	await expect(rows(page).first()).toContainText('Il giardino di Putignano');
});
