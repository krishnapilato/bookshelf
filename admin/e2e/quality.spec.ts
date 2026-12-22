import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openFirstRow, settled } from './helpers.ts';

// Il gestionale è un servizio di un ente pubblico: WCAG 2.1 AA anche per chi ci lavora.
const ORIGIN = 'http://localhost:4174';
const WCAG_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function violations(page: Page, scope?: string): Promise<string[]> {
	await settled(page);
	// Le schede in pila non ricevono clic: per la misura dei bersagli non contano finché non escono.
	const builder = new AxeBuilder({ page })
		.withTags(WCAG_AA)
		.exclude('[data-index][style*="pointer-events: none"]');
	const { violations: found } = await (scope ? builder.include(scope) : builder).analyze();
	return found.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(' ')).join(', ')}`);
}

test('the table meets WCAG 2.1 AA', async ({ page }) => {
	await page.goto('/');
	expect(await violations(page)).toStrictEqual([]);
});

test('the dark theme and the lending mode meet WCAG 2.1 AA', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'dark' });
	for (const path of ['/', '/?presta=1&stato=disponibili']) {
		await page.goto(path);
		expect(await violations(page), path).toStrictEqual([]);
	}
});

test('an open row with its forms meets WCAG 2.1 AA', async ({ page }) => {
	await page.goto('/?stato=ritardo');
	await openFirstRow(page);
	await page.waitForTimeout(500);
	expect(await violations(page)).toStrictEqual([]);
});

test('the filter panel meets WCAG 2.1 AA', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('button', { name: /^Filtri/ }).click();
	await page.waitForTimeout(300);
	// Il menu copre per scelta la pagina sotto: si controlla il menu, non ciò che nasconde.
	expect(await violations(page, '[aria-label^="Filtri"]')).toStrictEqual([]);
});

test('the admin stays out of search engines and caches, with a strict CSP', async ({ request }) => {
	const headers = (await request.get('/')).headers();
	expect(headers['x-robots-tag']).toBe('noindex, nofollow');
	expect(headers['cache-control']).toBe('no-store');
	expect(headers['referrer-policy']).toBe('same-origin');
	expect(headers['content-security-policy']).toContain("default-src 'none'");
	expect(headers['content-security-policy']).toMatch(/script-src 'self' ('nonce-|'sha256-)/);
});

test('actions refuse data the forms would never send and posts from other sites', async ({ request }) => {
	const sameSite = { origin: ORIGIN };
	const bad = await request.post('/?/presta', {
		form: { id: '../etc', name: '<script>', phone: 'x' },
		headers: sameSite
	});
	expect(bad.status()).toBe(400);

	const foreign = await request.post('/?/rimuovi', {
		form: { id: 'n-01' },
		headers: { origin: 'https://evil.example' }
	});
	expect(foreign.status()).toBe(403);
});

test('a full session leaves the console clean and makes no third-party request', async ({ page }) => {
	const problems: string[] = [];
	// Qualsiasi avviso o errore conta, non solo la CSP: un avviso ignorato oggi è un guasto domani.
	page.on('console', (message) => {
		if (message.type() === 'warning' || message.type() === 'error') problems.push(message.text());
	});
	page.on('pageerror', (error) => problems.push(error.message));
	page.on('request', (request) => {
		if (new URL(request.url()).origin !== ORIGIN) problems.push(request.url());
	});
	await page.goto('/');
	await page.getByRole('button', { name: /^Filtri/ }).click();
	await page.getByRole('menuitem', { name: 'Stato Tutti' }).click();
	await page.getByRole('menuitemradio', { name: 'In ritardo' }).click();
	await expect(page).toHaveURL(/stato=ritardo/);
	await openFirstRow(page);
	await page.keyboard.press('Escape');

	// Le animazioni d'altezza in apertura e chiusura: un gruppo e la modalità "Nuovo prestito".
	await page.getByRole('group', { name: 'Raggruppa per' }).getByRole('link', { name: 'Genere' }).click();
	const cucina = page.locator('#gruppo-Cucina');
	await cucina.click();
	await expect(cucina).toHaveAttribute('aria-expanded', 'true');
	await page.waitForTimeout(900);
	await cucina.click();
	await expect(cucina).toHaveAttribute('aria-expanded', 'false');
	await page.getByRole('link', { name: 'Nuovo prestito' }).click();
	await expect(page).toHaveURL(/presta=1/);
	await page.getByRole('link', { name: 'Annulla' }).click();
	await expect(page).not.toHaveURL(/presta=1/);
	await page.waitForTimeout(900);

	expect(problems).toStrictEqual([]);
});
