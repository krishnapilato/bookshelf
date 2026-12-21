import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// Come il sito e il gestionale: WCAG 2.1 livello AA, in tutte e due le lingue.
const WCAG_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const pages = [
	{ path: '/', lang: 'en', heading: 'The town library’s books, and the ones at home' },
	{ path: '/it.html', lang: 'it', heading: 'I libri della biblioteca, e quelli di casa tua' }
];

const violations = async (page) => {
	const { violations: found } = await new AxeBuilder({ page }).withTags(WCAG_AA).analyze();
	return found.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(' ')).join(', ')}`);
};

/** Scorre tutta la pagina a piccoli passi, come una persona: le scene si costruiscono mentre passano. */
const scrollThrough = async (page) => {
	const height = await page.evaluate(() => document.documentElement.scrollHeight);
	for (let y = 0; y <= height; y += 600) {
		await page.mouse.wheel(0, 600);
		await page.waitForTimeout(30);
	}
	await page.waitForTimeout(1500);
};

for (const { path, lang, heading } of pages) {
	test.describe(lang, () => {
		test('opens without errors and with every image', async ({ page }) => {
			const errors = [];
			page.on('pageerror', (error) => errors.push(error.message));
			page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
			page.on('response', (response) => response.status() >= 400 && errors.push(response.url()));
			await page.goto(path);
			await expect(page.locator('html')).toHaveAttribute('lang', lang);
			await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
			await scrollThrough(page);
			expect(errors).toStrictEqual([]);
		});

		test('meets WCAG 2.1 AA with motion', async ({ page }) => {
			await page.goto(path);
			expect(await violations(page)).toStrictEqual([]);
		});

		test('meets WCAG 2.1 AA once scrolled to the end', async ({ page }) => {
			await page.goto(path);
			await scrollThrough(page);
			expect(await violations(page)).toStrictEqual([]);
		});

		test('meets WCAG 2.1 AA and stays still with reduced motion', async ({ page }) => {
			await page.emulateMedia({ reducedMotion: 'reduce' });
			await page.goto(path);
			await expect(page.locator('html')).not.toHaveClass(/motion/);
			// Senza animazioni la frase resta intera e i numeri sono già quelli veri.
			await expect(page.locator('.leaf .word')).toHaveCount(0);
			await expect(page.locator('.pile .figure').first()).toHaveText('400+');
			expect(await violations(page)).toStrictEqual([]);
		});

		test('every link inside the page has a place to land', async ({ page }) => {
			await page.goto(path);
			const missing = await page.evaluate(() =>
				[...document.querySelectorAll('a[href^="#"]')]
					.map((link) => link.getAttribute('href'))
					.filter((hash) => !document.getElementById(hash.slice(1)))
			);
			expect(missing).toStrictEqual([]);
		});
	});
}

test('the numbers count up to their real value', async ({ page }) => {
	await page.goto('/');
	await scrollThrough(page);
	await expect(page.locator('.pile .figure')).toHaveText(['400+', 'AA', '3', '220 kB', '7 days']);
});

test('the open book becomes the page, and its words light up', async ({ page }) => {
	await page.goto('/');
	await scrollThrough(page);
	await expect(page.locator('.hero')).toHaveClass(/risen/);
	await expect(page.locator('.leaf .word').first()).toBeAttached();
	await expect(page.locator('.leaf .word').last()).toHaveCSS('opacity', '1');
});

test('on the phone a swipe moves to the next screen of the app', async ({ page, isMobile }) => {
	test.skip(!isMobile, 'Swiping is a touch gesture.');
	await page.goto('/');
	const stage = page.locator('.app .stage');
	await page.evaluate(() => scrollTo(0, document.querySelector('.app').offsetTop + 10));
	await page.waitForTimeout(800);
	const before = await page.evaluate(() => scrollY);
	const box = await stage.boundingBox();
	const y = box.y + box.height / 2;
	await stage.dispatchEvent('touchstart', { touches: [{ identifier: 1, clientX: 300, clientY: y }] });
	await stage.dispatchEvent('touchend', { changedTouches: [{ identifier: 1, clientX: 120, clientY: y }] });
	await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before + 100);
	await expect(page.getByRole('heading', { name: 'Scan, confirm, done' })).toBeInViewport();
});

test('the keyboard brings every card of the web row on screen', async ({ page, isMobile }) => {
	test.skip(isMobile, 'Tab is a keyboard gesture.');
	await page.goto('/');
	const last = page.locator('.track article').last().getByRole('link').first();
	await last.focus();
	await page.waitForTimeout(300);
	await expect(last).toBeInViewport();
});

test('the bug note closes', async ({ page }) => {
	await page.goto('/');
	const close = page
		.getByRole('complementary', { name: 'Report a bug' })
		.getByRole('button', { name: 'Close' });
	test.skip(
		!(await close.isVisible()),
		'On the phone the note sits at the end of the page, without a button.'
	);
	await close.click();
	await expect(page.getByRole('complementary', { name: 'Report a bug' })).toHaveCount(0);
});
