import { expect, test } from '@playwright/test';

test('the search field and the submit button fit the screen, even on a small phone', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await page.goto('/?q=mulino');
	const viewport = page.viewportSize()?.width ?? 0;
	for (const locator of [
		page.getByRole('searchbox', { name: 'Cerca per titolo o autore' }),
		page.getByRole('button', { name: 'Cerca', exact: true })
	]) {
		const box = await locator.boundingBox();
		expect(box?.x).toBeGreaterThanOrEqual(0);
		expect((box?.x ?? 0) + (box?.width ?? Infinity)).toBeLessThanOrEqual(viewport);
	}
	const input = page.getByRole('searchbox');
	await input.fill('Dante');
	await expect(page).toHaveURL(/q=mulino/);
	await page.getByRole('button', { name: 'Cerca', exact: true }).click();
	await expect(page).toHaveURL(/q=Dante/);
});
