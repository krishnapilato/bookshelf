import { expect, test, type Locator, type Page } from '@playwright/test';
import {
	bookDialog,
	chooseFilter,
	findBook,
	OPENING_BOOKS,
	ORIGIN,
	PAGE_SIZE,
	settled,
	shelf,
	spine,
	spines
} from './helpers.ts';

test('the opening shelf shows the 50 newest books, not the whole catalog', async ({ page }) => {
	await page.goto('/');
	await expect(spines(page)).toHaveCount(OPENING_BOOKS);
	await expect(page.locator('.search [aria-live]')).toBeEmpty();
});

test('Enter, and not typing, searches the whole catalog and puts the search in the URL', async ({ page }) => {
	await page.goto('/');
	const search = page.getByRole('searchbox', { name: 'Cerca per titolo o autore' });
	// Only the ready page answers the field.
	await expect(page.locator('.books.in-3d')).toBeVisible({ timeout: 60_000 });
	await search.fill('giardino di putignano');
	await page.waitForTimeout(500);
	expect(new URL(page.url()).search).toBe('');
	await search.press('Enter');

	await expect(page).toHaveURL(/\?q=giardino\+di\+putignano$/);
	await expect(page.locator('.search [aria-live]')).toHaveText('1 libro trovato.');
	await expect(spines(page)).toHaveCount(1);
	await expect(spine(page, 'Il giardino di Putignano')).toBeVisible();
});

test('an empty search shows a message only on the sheet and keeps the sheet in place', async ({ page }) => {
	const announcement = page.locator('.search [aria-live]');
	await page.goto('/?q=zzzzqqq');
	await expect(announcement).toHaveText('Nessun libro trovato.');
	await expect(announcement).toHaveClass(/sr-only/);
	await expect(spines(page)).toHaveCount(0);
	await expect(shelf(page).getByRole('link', { name: 'Khova Krishna Pilato' })).toBeAttached();
	await page.getByRole('link', { name: 'Mostra come elenco' }).click();
	const list = page.getByRole('region', { name: 'Elenco' });
	await expect(list).toBeVisible();
	await expect(list.getByText('Nessun libro trovato.')).toBeVisible();
	const bounds = await list.boundingBox();
	const search = page.getByRole('searchbox');
	await search.fill('Il giardino di Putignano');
	await search.press('Enter');
	await expect(list.getByRole('listitem')).toHaveCount(1);
	expect(await list.boundingBox()).toEqual(bounds);
});

test('a shared link opens the same shelf, already filtered by the server', async ({ page }) => {
	await page.goto('/?genere=Cucina&lettera=C');
	await expect(page.getByRole('button', { name: 'Filtri: Cucina · Autori in C' })).toBeVisible();
	const labels = await spines(page).evaluateAll((els) =>
		els.map((el) => el.getAttribute('aria-label') ?? '')
	);
	expect(labels.length).toBeGreaterThan(0);
	for (const label of labels) expect(label.split(', ')[1]?.split(' ').at(-1)).toMatch(/^C/);
});

test('the shelf never talks about availability: every book on it can be taken home', async ({ page }) => {
	await page.goto('/?genere=Cucina&stato=In+prestito');
	await expect(page.getByRole('button', { name: 'Filtri: Cucina' })).toBeVisible();
	await expect(page.getByText(/disponib|prestito|rientro/i)).toHaveCount(0);
	const labels = await spines(page).evaluateAll((els) =>
		els.map((el) => el.getAttribute('aria-label') ?? '')
	);
	for (const label of labels) expect(label).not.toMatch(/disponib|prestito/i);
});

test('filters change the URL and can be reset back to the opening shelf', async ({ page }) => {
	await page.goto('/');
	await chooseFilter(page, 'Genere', 'Cucina');
	await expect(page).toHaveURL(/genere=Cucina/);
	await expect(page.locator('.search [aria-live]')).toContainText('libri trovati');

	await page.getByRole('button', { name: /^Filtri:/ }).click();
	await page.getByRole('button', { name: 'Azzera filtri' }).click();
	await expect(page).toHaveURL(`${ORIGIN}/`);
	await expect(spines(page)).toHaveCount(OPENING_BOOKS);
});

test('the letter filter shelves by surname like a real library, and disables empty letters', async ({
	page
}) => {
	await page.goto('/');
	await page.getByRole('button', { name: /^Filtri:/ }).click();
	await page.getByRole('menuitem', { name: /Lettera dell’autore/ }).click();
	await expect(page.getByRole('menuitemradio', { name: 'Autori con il cognome in X' })).toBeDisabled();
	await page.getByRole('menuitemradio', { name: 'Autori con il cognome in C' }).click();

	await expect(page.getByRole('button', { name: 'Filtri: Autori in C' })).toBeVisible();
	const authors = await spines(page).evaluateAll((els) =>
		els.map((el) => (el.getAttribute('aria-label') ?? '').split(', ')[1]?.split('. ')[0] ?? '')
	);
	expect(authors.length).toBeGreaterThan(0);
	for (const author of authors) expect(author.split(' ').at(-1)).toMatch(/^C/);
});

test('scrolling to the end of a long shelf brings the next books', async ({ page }) => {
	// Closer than a wide monitor: there the first 48 doses arrive at less than 600 px from the end and the
	// shelf, rightly, loads the next before it turns out.
	await page.setViewportSize({ width: 1024, height: 720 });
	await page.goto('/?lettera=C');
	await expect(spines(page)).toHaveCount(PAGE_SIZE);
	await expect(page.locator('.search [aria-live]')).toHaveClass(/sr-only/);

	await shelf(page)
		.locator('.scroller')
		.evaluate((el) => {
			el.scrollLeft = el.scrollWidth;
		});
	await expect(spines(page)).toHaveCount(PAGE_SIZE * 2);
});

test('an open book has nothing to fill in: it opens, and it closes', async ({ page }) => {
	await (await findBook(page, 'Il quaderno blu')).click();

	const dialog = bookDialog(page);
	await expect(dialog).toBeVisible();
	await expect(dialog.getByRole('heading', { name: /^Il quaderno blu,/ })).toBeAttached();
	await expect(dialog.getByRole('button', { name: 'Chiudi la scheda' })).toBeAttached();
	await expect(dialog.getByRole('textbox')).toHaveCount(0);
	await expect(dialog.getByRole('link')).toHaveCount(0);
});

test('Esc closes the book and puts focus back on its spine', async ({ page }) => {
	const book = await findBook(page, 'Il tram delle sei');
	await book.click();
	await expect(bookDialog(page)).toBeVisible();

	await page.keyboard.press('Escape');

	await expect(bookDialog(page)).toBeHidden();
	await expect(book).toBeFocused();
	await expect(shelf(page).locator('.caption.visible'), 'No caption on the returned book').toHaveCount(0);
});

test('while a book is open, Tab never reaches the page behind it', async ({ page }) => {
	await (await findBook(page, 'Le case basse')).click();
	await expect(bookDialog(page)).toBeVisible();

	for (let i = 0; i < 12; i++) {
		await page.keyboard.press('Tab');
		const focusEscapedToPage = await page.evaluate(
			() => document.activeElement !== document.body && document.activeElement?.closest('dialog') === null
		);
		expect(focusEscapedToPage, `Tab press ${String(i + 1)}`).toBe(false);
	}
});

test('the 3D shelf takes over and draws the books once WebGL is ready', async ({ page }) => {
	await page.goto('/');
	await expect(page.locator('.books.in-3d')).toBeAttached({ timeout: 60_000 });
	const pixels = await page.locator('canvas.shelf-3d').screenshot();
	expect(
		new Set(pixels.subarray(0, 40_000)).size,
		'The shelf canvas must contain rendered books'
	).toBeGreaterThan(64);
});

test.describe('the URL cannot be turned against the page', () => {
	test('markup in the search stays text and unknown filters are ignored', async ({ page }) => {
		let dialogs = 0;
		page.on('dialog', () => {
			dialogs++;
		});
		const attack = '<img src=x onerror=alert(1)>';
		await page.goto(`/?q=${encodeURIComponent(attack)}&lettera=ZZ&anno=../../etc&genere=<b>`);

		await expect(page.getByRole('searchbox')).toHaveValue(attack);
		await expect(page.getByRole('button', { name: 'Filtri: nessuno attivo' })).toBeVisible();
		await expect(page.locator('img[src="x"]')).toHaveCount(0);
		expect(dialogs).toBe(0);
	});

	test('the books endpoint clamps the offset and returns only matching books', async ({ request }) => {
		for (const offset of ['-5', 'abc', '999999999']) {
			const response = await request.get(`/libri?lettera=C&da=${offset}`);
			expect(response.status()).toBe(200);
			const { books, total } = (await response.json()) as { books: { author: string }[]; total: number };
			expect(total).toBeGreaterThan(PAGE_SIZE);
			expect(books.length).toBeLessThanOrEqual(PAGE_SIZE);
			for (const { author } of books) expect(author.split(' ').at(-1)).toMatch(/^C/);
		}
		const empty = (await (await request.get('/libri')).json()) as { total: number };
		expect(empty.total).toBe(0);
	});
});

test('the 3D book lands in its place in the sheet', async ({ page }) => {
	const book = await findBook(page, 'Il tram delle sei');
	await expect(page.locator('.books.in-3d')).toBeAttached({ timeout: 60_000 });
	await book.click();
	const dialog = bookDialog(page);
	await expect(dialog.locator('.slot.three-d')).toBeAttached();
	await page.waitForTimeout(2500);

	const slot = await dialog.locator('.slot').boundingBox();
	expect(slot).not.toBeNull();
	if (!slot) return;
	const where = { x: slot.x + 8, y: slot.y + 8, width: slot.width - 16, height: slot.height - 16 };
	const drawn = await page.screenshot({ clip: where });
	expect(
		new Set(drawn.subarray(0, 20_000)).size,
		'The book must render in its shelf position'
	).toBeGreaterThan(64);
});

test('the shelf behaves like an app: no accidental selection or browser menu', async ({ page }) => {
	await page.goto('/');
	const first = spines(page).first();
	// The block is valid since the page is ready: try again until the browser menu is blocked.
	await expect
		.poll(() =>
			first.evaluate((el) => {
				const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
				el.dispatchEvent(event);
				return event.defaultPrevented;
			})
		)
		.toBe(true);
	await expect(first).toHaveCSS('user-select', 'none');
	await expect(page.getByRole('searchbox')).not.toHaveCSS('user-select', 'none');
});

test('only available genres appear, and the back control stays visible', async ({ page }) => {
	await page.goto('/');
	const trigger = page.getByRole('button', { name: /^Filtri:/ });
	await expect(async () => {
		if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click();
		await expect(trigger).toHaveAttribute('aria-expanded', 'true', { timeout: 500 });
	}).toPass();
	const menu = page.getByRole('menu', { name: 'Filtri' });
	const scrolls = (selector: string) =>
		page
			.locator(selector)
			.first()
			.evaluate((el) => el.scrollHeight - el.clientHeight);
	// The first level is everything: no bar, no vacuum.
	await expect(menu.getByRole('menuitem')).toHaveCount(3);
	await expect.poll(() => scrolls('.menu .pane')).toBeLessThanOrEqual(0);

	await menu.getByRole('menuitem', { name: /Genere/ }).click();
	await expect(page.getByRole('menuitemradio', { name: 'Viaggi' })).toHaveCount(0);
	await expect(page.getByRole('menuitemradio', { name: 'Cucina' })).toBeEnabled();
	const values = page.locator('.menu .pane').nth(1);
	await values.evaluate((el) => {
		el.scrollTop = el.scrollHeight;
	});
	await page.getByRole('button', { name: 'Genere', exact: true }).click();
	await expect(menu.getByRole('menuitem').first()).toBeInViewport();
	await expect(menu.getByRole('menuitem').last()).toBeInViewport();
	expect(await menu.evaluate((el) => el.scrollTop)).toBe(0);
});

test('the filter menu always reopens at its first level, without sliding back from a submenu', async ({
	page
}) => {
	await page.goto('/');
	const trigger = page.getByRole('button', { name: /^Filtri:/ });
	await expect(async () => {
		if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click();
		await expect(trigger).toHaveAttribute('aria-expanded', 'true', { timeout: 500 });
	}).toPass();
	await page.getByRole('menuitem', { name: /Anno di edizione/ }).click();
	await expect(page.locator('.track')).toHaveClass(/showing-options/);

	await trigger.click();
	await expect(trigger).toHaveAttribute('aria-expanded', 'false');
	await trigger.click();
	await expect(trigger).toHaveAttribute('aria-expanded', 'true');
	const track = page.locator('.track');
	await expect(track).not.toHaveClass(/showing-options/);
	expect(await track.evaluate((el) => el.getAnimations().length)).toBe(0);
});

async function closeOverNeighbour(
	page: Page
): Promise<{ neighbour: Locator; box: { x: number; y: number; width: number; height: number } }> {
	await page.goto('/');
	const books = spines(page);
	const neighbour = books.nth(3);
	await expect(neighbour).toBeVisible();
	const box = await neighbour.boundingBox();
	if (!box) throw new Error('The neighboring book must have a bounding box');
	await books.nth(2).click();
	await expect(bookDialog(page)).toBeVisible();
	// As a person: it closes only after the book landed in the tab (the times are physics).
	await page.waitForTimeout(3500);
	await settled(page);
	// It closes with a click out of the tab, right over the next book: the pointer stays there.
	await page.mouse.click(box.x + box.width / 2, box.y + box.height - 20);
	await expect(bookDialog(page)).toBeHidden({ timeout: 10_000 });
	return { neighbour, box };
}

test('after the book lands, the neighbour under the pointer does not jump towards the viewer', async ({
	page
}, testInfo) => {
	test.skip(
		testInfo.project.name === 'mobile',
		'Touch devices do not keep a pointer over the neighboring book'
	);
	const { neighbour } = await closeOverNeighbour(page);
	await expect(neighbour, 'The neighboring book stays steady at landing').toHaveAttribute(
		'data-returning',
		''
	);
	await expect(shelf(page).locator('.caption.visible')).toHaveCount(0);
});

test('as soon as the pointer moves, the shelf answers to it again', async ({ page }, testInfo) => {
	test.skip(testInfo.project.name === 'mobile', 'Touch devices do not produce hover movement');
	const { neighbour } = await closeOverNeighbour(page);
	// Measured after closing: the focus returned to the returned book can move the shelf shortly.
	const box = await neighbour.boundingBox();
	if (!box) throw new Error('The neighboring book must have a bounding box');
	// As a real hand: the mouse moves back and forth until the shelf, just back, responds.
	let wiggle = 0;
	await expect(async () => {
		wiggle = wiggle === 0 ? 8 : 0;
		await page.mouse.move(box.x + box.width / 2 + wiggle, box.y + box.height - 40, { steps: 4 });
		await expect(neighbour).not.toHaveAttribute('data-returning', { timeout: 500 });
	}).toPass({ timeout: 10_000 });
	await expect(shelf(page).locator('.caption.visible')).toHaveCount(1);
});
