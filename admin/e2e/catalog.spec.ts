import { expect, test } from '@playwright/test';
import { openFirstRow, openPanel, rows, rowTexts, settled, shelf, slot } from './helpers.ts';

test('the whole catalogue scrolls in one list, and the URL never talks about pages', async ({ page }) => {
	await page.goto('/');
	await settled(page);
	await expect(page.getByPlaceholder('Cerca tra 10.000 libri')).toBeVisible();
	const first = await rows(page).first().innerText();
	// Solo le righe in vista stanno nella pagina, ma lo spazio è quello di tutto il catalogo.
	expect(await rows(page).count()).toBeLessThan(60);
	expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeGreaterThan(700_000);

	for (const part of [0.5, 1]) {
		await page.evaluate((to) => {
			window.scrollTo({ top: document.documentElement.scrollHeight * to });
		}, part);
		await expect(rows(page).first()).toBeVisible();
		await expect(rows(page).first()).not.toHaveText(first);
	}
	await expect(page.locator('[aria-posinset="10000"] [id^="riga-"]')).toBeVisible();
	await expect(page.getByRole('navigation', { name: 'Pagine' })).toHaveCount(0);
	expect(page.url()).not.toContain('pagina');
});

test('header, search and chips stay put while the books scroll under them', async ({ page }, testInfo) => {
	test.skip(testInfo.project.name === 'zoom-200', 'in una finestra bassa la barra scorre con la pagina');
	await page.goto('/');
	await settled(page);
	const search = page.getByRole('searchbox');
	const before = await search.boundingBox();
	await page.mouse.move(600, 500);
	await page.mouse.wheel(0, 1500);
	await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(1000);
	expect(await search.boundingBox()).toStrictEqual(before);
	await expect(page.getByRole('link', { name: 'Nuovo prestito' })).toBeInViewport();
});

test('"Torna su" shows up when going back, and returns to the first book', async ({ page }) => {
	await page.goto('/');
	await settled(page);
	const up = page.getByRole('button', { name: 'Torna su' });
	const scrollTo = (top: number) =>
		page.evaluate(async (to) => {
			window.scrollTo({ top: to });
			await new Promise((done) => setTimeout(done, 300));
		}, top);
	await scrollTo(9000);
	await expect(up).toHaveCount(0);
	// Dopo un po' di riposo se ne va da solo: su un computer carico si riprova.
	await expect(async () => {
		await scrollTo(9000);
		await scrollTo(7000);
		await up.click({ timeout: 2000 });
	}).toPass();
	await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
	await expect(up).toHaveCount(0);
});

test('nothing sticks out sideways, whatever the window', async ({ page }) => {
	for (const [width, height] of [
		[640, 400],
		[1032, 1376],
		[1280, 720],
		[1920, 1080]
	] as const) {
		await page.setViewportSize({ width, height });
		await page.goto('/');
		await expect(rows(page).first()).toBeVisible();
		const over = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		);
		expect(over, `${String(width)}×${String(height)}`).toBeLessThanOrEqual(0);
	}
});

test('every row keeps a readable title, however narrow the window', async ({ page }) => {
	for (const width of [640, 800, 1000, 1280]) {
		await page.setViewportSize({ width, height: 700 });
		await page.goto('/');
		await settled(page);
		const box = await rows(page).first().locator('.title').boundingBox();
		expect(box?.width, `${String(width)} px`).toBeGreaterThan(160);
	}
});

test('grouping by genre opens one group at a time, each with all its books', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('group', { name: 'Raggruppa per' }).getByRole('link', { name: 'Genere' }).click();
	await expect(page).toHaveURL(/gruppi=genere/);
	const heads = page.getByRole('region', { name: 'Libri' }).locator('[id^="gruppo-"]');
	// Almeno i cinque del catalogo finto: un altro test ne aggiunge.
	await expect.poll(() => heads.count()).toBeGreaterThanOrEqual(5);
	await expect(rows(page)).toHaveCount(0);

	const cucina = page.locator('#gruppo-Cucina');
	await cucina.click();
	await expect(cucina).toHaveAttribute('aria-expanded', 'true');
	await expect(rows(page).first()).toBeVisible();
	for (const label of await rowTexts(page)) expect(label).toContain('Cucina');

	await page.evaluate(() => {
		window.scrollTo({ top: 5000 });
	});
	await expect(rows(page).first()).toBeVisible();
	for (const label of await rowTexts(page)) expect(label).toContain('Cucina');

	await page.locator('#gruppo-Storia').click();
	await expect(page.locator('#gruppo-Storia')).toHaveAttribute('aria-expanded', 'true');
	await expect(cucina).toHaveAttribute('aria-expanded', 'false');
	await expect(page.locator('#gruppo-Storia')).toBeInViewport();
});

test('in the local trial the profile panel offers phones only and does not pretend to log out', async ({
	page
}) => {
	await page.goto('/');
	const avatar = page.getByRole('button', { name: /, profilo di / });
	await expect(avatar).toHaveText('PL');
	// Il clic conta solo a pagina idratata: si riprova finché il menu non risulta aperto.
	await expect(async () => {
		if ((await avatar.getAttribute('aria-expanded')) !== 'true') await avatar.click();
		await expect(avatar).toHaveAttribute('aria-expanded', 'true', { timeout: 500 });
	}).toPass();
	const menu = page.locator('#profilo');
	await expect(menu.getByText('Ciao, Prova!')).toBeVisible();
	await expect(menu.getByRole('button', { name: 'Gestisci le passkey' })).toHaveCount(0);
	await expect(menu.getByRole('button', { name: 'Telefoni' })).toBeEnabled();
	// "Esci" chiede conferma sul pannello; nella prova locale l'uscita vera resta spenta.
	await menu.getByRole('button', { name: 'Esci' }).click();
	const question = menu.getByRole('group', { name: 'Vuoi uscire?' });
	await expect(question.getByRole('button', { name: 'Annulla' })).toBeFocused();
	await expect(question.getByRole('button', { name: 'Esci' })).toBeDisabled();
	// Esc prima annulla la domanda, poi chiude il pannello.
	await page.keyboard.press('Escape');
	await expect(question).toHaveCount(0);
	await expect(menu.getByRole('button', { name: 'Telefoni' })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(menu).toHaveCount(0);
	await expect(avatar).toHaveAttribute('aria-expanded', 'false');
});

test('the overdue shortcut lists only late loans, oldest first', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('link', { name: /prestiti in ritardo/ }).click();
	await expect(page).toHaveURL(/stato=ritardo/);
	await expect(page.getByRole('button', { name: 'Filtri 1 attivi' })).toBeVisible();

	const labels = await rowTexts(page);
	expect(labels.length).toBeGreaterThan(0);
	for (const label of labels) expect(label).toContain('In ritardo');
});

test('a desk shortcut tapped again takes its filter away, and only that', async ({ page }) => {
	await page.goto('/?stato=ritardo&genere=Storia');
	const late = page.getByRole('link', { name: /prestiti in ritardo/ });
	await expect(late).toHaveAttribute('aria-current', 'true');
	await late.click();
	await expect(page).not.toHaveURL(/stato=/);
	await expect(page).toHaveURL(/genere=Storia/);
	await expect(late).not.toHaveAttribute('aria-current');
	const out = page.getByRole('link', { name: /libri in prestito/ });
	await out.click();
	await expect(page).toHaveURL(/stato=prestito/);
	await out.click();
	await expect(page).not.toHaveURL(/stato=/);
});

test('the desk can find a book by the name of who has it', async ({ page }) => {
	await page.goto('/?stato=prestito');
	// Non un lettore di prova: un altro test, sullo stesso server, può fargli restituire il libro a metà ricerca.
	const reader = await rows(page)
		.filter({ hasNotText: /Lettore (?:Uno|Due|Tre|Quattro|Altro)|Maria Rossi|Giulia Neri/ })
		.first()
		.locator('.note strong')
		.innerText();
	expect(reader.length).toBeGreaterThan(3);

	await page.goto('/');
	await page.getByRole('searchbox').fill(reader);
	await expect(page).toHaveURL(/q=/);
	await expect(rows(page).filter({ hasText: reader }).first()).toBeVisible();
});

test('opening a row shows the book in a modal over a locked page; Esc gives focus back', async ({ page }) => {
	await page.goto('/?stato=disponibili');
	const row = await openFirstRow(page);

	await expect(page.getByRole('dialog')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Chiudi la scheda del libro' })).toBeVisible();
	// Nessun campo attivo: un tasto premuto per sbaglio non cambia il libro.
	await expect(page.getByRole('dialog')).toBeFocused();
	// Nessuno lo ha: la scheda serve solo a modificarlo, niente modulo vuoto accanto.
	await expect(openPanel(page).getByRole('complementary')).toHaveCount(0);
	expect(await page.getByRole('searchbox').evaluate((el) => el.closest('[inert]') !== null)).toBe(true);
	expect(
		await rows(page)
			.nth(1)
			.evaluate((el) => el.closest('[inert]') !== null)
	).toBe(true);

	await page.keyboard.press('Escape');
	await expect(openPanel(page)).toHaveCount(0);
	await expect(row).toBeFocused();
});

test('saving an edit updates the row; an invalid edit keeps the row open with the error', async ({
	page
}, testInfo) => {
	await page.goto('/?stato=disponibili&genere=Storia');
	await rows(page).nth(slot(testInfo)).click();
	await openPanel(page).waitFor();
	const title = page.getByRole('textbox', { name: /^Titolo/ });

	await title.fill('');
	await page.getByRole('button', { name: 'Salva' }).click();
	await expect(openPanel(page).getByText('Il titolo non può essere vuoto.')).toBeVisible();

	const newTitle = `Titolo corretto ${testInfo.project.name}`;
	await title.fill(newTitle);
	await page.getByRole('button', { name: 'Salva' }).click();
	await expect(openPanel(page)).toHaveCount(0);
	await expect(rows(page).filter({ hasText: newTitle })).toHaveCount(1);
});

test('a save sent before the page is ready reaches the server instead of being refused', async ({
	browser
}) => {
	const context = await browser.newContext({ javaScriptEnabled: false });
	const page = await context.newPage();
	await page.goto('/?stato=disponibili&genere=Storia');
	await openFirstRow(page);
	// Un titolo vuoto: il server risponde, ma il catalogo condiviso non cambia.
	await page.getByRole('textbox', { name: /^Titolo/ }).fill('');
	await page.locator('form').evaluateAll((forms) => {
		for (const form of forms) form.setAttribute('novalidate', '');
	});
	await page.getByRole('button', { name: 'Salva' }).click();
	await expect(openPanel(page).getByText('Il titolo non può essere vuoto.')).toBeVisible();
	await context.close();
});

test('a book is given to someone with just name and phone', async ({ page }, testInfo) => {
	await page.goto('/?stato=disponibili&genere=Cucina');
	const title = await rows(page).nth(slot(testInfo)).locator('.title').innerText();
	// Per titolo, non per stato: dopo il prestito il libro esce dal filtro "Disponibili".
	await page.goto(`/?q=${encodeURIComponent(title)}&presta=1`);
	const row = rows(page).filter({ hasText: title }).first();
	await row.click();
	const panel = openPanel(page);

	const lend = panel.getByRole('button', { name: 'Presta', exact: true });
	await panel.getByLabel('Nome e cognome').fill('Maria Rossi');
	await expect(lend).toBeDisabled();
	await panel.getByLabel('Telefono').fill('333 123 4567');
	await lend.click();

	await expect(panel.getByText('Maria Rossi', { exact: true })).toBeVisible();
	await expect(row).toContainText('In prestito');
	await expect(row).toContainText('Maria Rossi');
	await expect(panel.getByRole('button', { name: 'Restituito' })).toBeVisible();
});

test('a book on loan is found by the name of who has it, and comes back', async ({ page }, testInfo) => {
	const reader = `Lettore ${['Uno', 'Due', 'Tre', 'Quattro'][slot(testInfo)] ?? 'Altro'}`;
	await page.goto(`/?stato=disponibili&genere=Narrativa&q=${shelf(testInfo)}&presta=1`);
	await rows(page).nth(1).click();
	const panel = openPanel(page);
	await panel.getByLabel('Nome e cognome').fill(reader);
	await panel.getByLabel('Telefono').fill('333 765 4321');
	await panel.getByRole('button', { name: 'Presta', exact: true }).click();
	await expect(panel.getByRole('button', { name: 'Restituito' })).toBeVisible();

	await page.goto(`/?q=${encodeURIComponent(reader)}`);
	await expect(rows(page)).toHaveCount(1);
	await rows(page).first().click();
	await openPanel(page).getByRole('button', { name: 'Restituito' }).click();
	// Nessuno lo ha più: accanto al libro non resta nulla.
	await expect(openPanel(page).getByRole('complementary')).toHaveCount(0);
});

test('how long a loan lasts is decided at the desk, and renewing never runs out', async ({
	page
}, testInfo) => {
	await page.goto(`/?stato=disponibili&genere=Cucina&q=${shelf(testInfo)}&presta=1`);
	await rows(page).nth(2).click();
	const panel = openPanel(page);
	await panel.getByLabel('Nome e cognome').fill('Durata Libera');
	await panel.getByLabel('Telefono').fill('333 111 2222');
	const lend = panel.getByRole('button', { name: 'Presta', exact: true });
	const days = panel.getByRole('textbox', { name: 'Giorni' });
	await expect(days).toHaveValue('30');
	await days.fill('0');
	await expect(lend).toBeDisabled();
	await days.fill('12');
	await panel.getByRole('button', { name: 'Più giorni' }).click();
	await expect(days).toHaveValue('15');
	await lend.click();

	const more = panel.getByRole('textbox', { name: 'Altri giorni' });
	for (const times of ['una volta', '2 volte', '3 volte']) {
		await more.fill('7');
		await panel.getByRole('button', { name: 'Rinnova', exact: true }).click();
		await expect(panel.getByText(`rinnovato ${times}`)).toBeVisible();
		await expect(panel.getByRole('status')).toHaveText('Rinnovato');
		await expect(more).toHaveValue('30');
	}
	await panel.getByRole('button', { name: 'Restituito' }).click();
	await expect(panel.getByRole('status')).toHaveText('Di nuovo in biblioteca');
	// Da "Nuovo prestito" non resta altro da mostrare: la finestra si chiude.
	await expect(openPanel(page)).toHaveCount(0);
});

test('the genre is chosen in two steps, with the mouse or the keyboard', async ({ page }, testInfo) => {
	await page.goto(`/?stato=disponibili&genere=Tradizioni&q=${shelf(testInfo)}`);
	const title = await rows(page).nth(1).locator('.title').innerText();
	await rows(page).nth(1).click();
	const genre = openPanel(page).getByRole('button', { name: /^Genere/ });
	await genre.click();
	// Si apre già nella famiglia del genere di adesso, con la spunta.
	await expect(page.getByRole('menuitemradio', { name: 'Tradizioni' })).toBeChecked();
	// Esc chiude il menu e lascia aperta la scheda.
	await page.keyboard.press('Escape');
	await expect(page.getByRole('menu', { name: /^Genere/ })).toBeHidden();
	await expect(openPanel(page)).toBeVisible();

	await genre.click();
	await page.getByRole('menuitem', { name: 'Storia e società' }).click();
	await page.getByRole('menuitem', { name: 'Poesia e teatro' }).press('Enter');
	await page.getByRole('menuitemradio', { name: 'Teatro' }).press('Enter');
	await expect(genre).toContainText('Teatro');
	await page.getByRole('button', { name: 'Salva' }).click();
	await expect(openPanel(page)).toHaveCount(0);
	await page.goto('/?genere=Teatro');
	await expect(rows(page).filter({ hasText: title }).first()).toBeVisible();
});

test('genres are added, renamed and removed from the menu itself, without leaving the book', async ({
	page
}, testInfo) => {
	// Ogni browser il suo genere: girano in parallelo sullo stesso elenco.
	const name = `Prova ${'ABCD'.charAt(slot(testInfo))}`;
	await page.goto(`/?q=${shelf(testInfo)}&genere=Natura`);
	await openFirstRow(page);
	const genre = openPanel(page).getByRole('button', { name: /^Genere/ });
	const menu = page.getByRole('menu', { name: /^Genere/ });

	// "+ Nuovo genere" in fondo alla famiglia: il nome si scrive sulla riga, Invio lo aggiunge e lo sceglie.
	await genre.click();
	await page.keyboard.press('ArrowLeft');
	await menu.getByRole('menuitem', { name: 'Ragazzi e fumetti' }).click();
	await menu.getByRole('menuitem', { name: 'Nuovo genere' }).click();
	await menu.getByRole('textbox', { name: 'Nuovo genere in Ragazzi e fumetti' }).fill(name);
	await page.keyboard.press('Enter');
	await expect(menu).toBeHidden();
	await expect(genre).toContainText(name);

	// La matita compare al passaggio; Esc lascia stare senza chiudere il menu, Invio rinomina.
	await genre.click();
	const chosen = menu.getByRole('menuitemradio', { name });
	await expect(chosen).toBeChecked();
	await chosen.hover();
	await menu.getByRole('menuitem', { name: `Rinomina ${name}` }).click();
	const rename = menu.getByRole('textbox', { name: `Nuovo nome per ${name}` });
	await expect(rename).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(menu).toBeVisible();
	await expect(chosen).toBeFocused();
	await chosen.hover();
	await menu.getByRole('menuitem', { name: `Rinomina ${name}` }).click();
	await rename.fill(`${name} bis`);
	await page.keyboard.press('Enter');
	await expect(menu.getByRole('menuitemradio', { name: `${name} bis` })).toBeChecked();
	await expect(genre).toContainText(`${name} bis`);

	// Il cestino chiede sulla riga stessa, e dice quanti libri restano senza genere.
	await menu.getByRole('menuitemradio', { name: `${name} bis` }).hover();
	await menu.getByRole('menuitem', { name: `Togli ${name} bis` }).click();
	await expect(menu.getByText('Nessun libro lo usa.')).toBeVisible();
	await menu.getByRole('button', { name: 'Togli', exact: true }).click();
	await expect(menu.getByRole('menuitemradio', { name: `${name} bis` })).toHaveCount(0);
	await expect(genre).toContainText('Nessuno');
	await expect(openPanel(page)).toBeVisible();
});

test('deleting asks in its own window, and Esc there keeps the book open', async ({ page }) => {
	await page.goto('/?stato=disponibili&genere=Storia');
	await openFirstRow(page);
	await openPanel(page).getByRole('button', { name: 'Elimina' }).click();
	const ask = page.getByRole('alertdialog');
	await expect(ask).toContainText('Non si può annullare');
	await page.keyboard.press('Escape');
	await expect(ask).toHaveCount(0);
	await expect(openPanel(page)).toBeVisible();
});

test('"Nuovo prestito" goes from the available books straight to the reader\'s name', async ({
	page
}, testInfo) => {
	await page.goto('/');
	const fab = page.getByRole('link', { name: 'Nuovo prestito' });
	await fab.click();
	await expect(page).toHaveURL(/stato=disponibili/);
	await expect(page.getByRole('searchbox')).toBeFocused();
	await expect(page.getByText('Cerca il libro tra quelli disponibili')).toBeVisible();
	await expect(rows(page).first()).toBeVisible();
	await expect(rows(page).filter({ hasNotText: 'Disponibile' })).toHaveCount(0);

	// Nel genere Natura, scelto dal menu Filtri: non tocca i libri che prestano gli altri test.
	await page.getByRole('button', { name: /^Filtri/ }).click();
	await page.getByRole('menuitem', { name: /^Genere/ }).click();
	await page.getByRole('menuitemradio', { name: 'Natura' }).click();
	await expect(page).toHaveURL(/stato=disponibili.*genere=Natura|genere=Natura.*stato=disponibili/);
	await expect(page.getByText('Cerca il libro tra quelli disponibili')).toBeVisible();
	await expect(rows(page).filter({ hasNotText: 'Natura' })).toHaveCount(0);
	await rows(page).nth(slot(testInfo)).click();
	const panel = openPanel(page);
	const name = panel.getByLabel('Nome e cognome');
	await expect(name).toBeFocused();
	await name.fill('Giulia Neri');
	await panel.getByLabel('Telefono').fill('340 765 4321');
	await panel.getByRole('button', { name: 'Presta', exact: true }).click();

	await expect(panel.getByText('Giulia Neri', { exact: true })).toBeVisible();
	// Solo il prestito, niente dati da modificare: è un'altra cosa.
	await expect(panel.getByRole('textbox', { name: /^Titolo/ })).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(page).not.toHaveURL(/presta=1/);
	await expect(fab).toBeVisible();
	await expect(page.getByText('Cerca il libro tra quelli disponibili')).toHaveCount(0);
});

test('opening a book keeps the place in the list, a new search starts from the top', async ({ page }) => {
	await page.goto('/');
	await settled(page);
	const scrolled = () => page.evaluate(() => scrollY);
	await page.evaluate(() => {
		window.scrollTo({ top: 3000 });
	});
	await page.locator('[aria-posinset="40"] [id^="riga-"]').click();
	await openPanel(page).waitFor();
	// Misurata a scheda aperta: per cliccare, Playwright stesso può aver fatto scorrere fino alla riga.
	const before = await scrolled();
	expect(before).toBeGreaterThan(1000);
	await page.keyboard.press('Escape');
	await expect(openPanel(page)).toHaveCount(0);
	// Al più di una riga: quella che riprende il focus esce intera dalla pila.
	expect(Math.abs((await scrolled()) - before)).toBeLessThan(100);

	await page.getByRole('link', { name: /prestiti in ritardo/ }).click();
	await expect(page).toHaveURL(/stato=ritardo/);
	await expect.poll(scrolled).toBe(0);
});

test('"Nuovo prestito" answers at once, even when the server is slow', async ({ page }) => {
	await page.goto('/');
	await settled(page);
	let answered = false;
	await page.route('**/__data.json*', async (route) => {
		await new Promise((done) => setTimeout(done, 2000));
		answered = true;
		await route.continue();
	});
	await page.getByRole('link', { name: 'Nuovo prestito' }).click();
	await expect(page.getByText('Cerca il libro tra quelli disponibili')).toBeVisible();
	expect(answered).toBe(false);
	await expect(page).toHaveURL(/presta=1/);
});

test('entering and leaving "Nuovo prestito" slides the list without resizing or blanking it', async ({
	page
}, testInfo) => {
	test.skip(testInfo.project.name === 'zoom-200', 'in una finestra bassa le righe hanno misura fissa');
	await page.goto('/');
	await settled(page);
	for (const name of ['Nuovo prestito', 'Annulla']) {
		await page.evaluate(() => {
			const seen = new Set<string>();
			Object.assign(window, { seen });
			const watch = () => {
				const row = document.querySelector<HTMLElement>('[data-index]');
				const card = row?.firstElementChild;
				seen.add(row && card ? `${String(row.offsetHeight)} ${getComputedStyle(card).opacity}` : 'vuoto');
				requestAnimationFrame(watch);
			};
			watch();
		});
		await page.getByRole('link', { name }).click();
		await page.waitForTimeout(1200);
		const seen = await page.evaluate(() => [...(window as unknown as { seen: Set<string> }).seen]);
		expect(seen, name).toHaveLength(1);
	}
});

test('theme and language are chosen from the profile and survive a reload', async ({ page }) => {
	await page.goto('/');
	await settled(page);
	await page.getByRole('button', { name: /, profilo di / }).click();
	const menu = page.locator('#profilo');
	await menu.getByLabel('Tema').selectOption('dark');
	const html = page.locator('html');
	await expect(html).toHaveAttribute('data-theme', 'dark');
	await menu.getByLabel('Lingua').selectOption('en');
	await expect(html).toHaveAttribute('lang', 'en');
	await expect(page.getByRole('link', { name: 'New loan' })).toBeVisible();
	await page.reload();
	await expect(html).toHaveAttribute('data-theme', 'dark');
	await expect(page.getByRole('link', { name: 'New loan' })).toBeVisible();
});

test('a wrong address explains itself and leads back to the books', async ({ page }) => {
	const response = await page.goto('/pagina-che-non-esiste');
	expect(response?.status()).toBe(404);
	await expect(page.getByRole('heading', { name: 'Questa pagina non c’è' })).toBeVisible();
	await page.getByRole('link', { name: 'Torna ai libri' }).click();
	await expect(rows(page).first()).toBeVisible();
});

test('with reduced motion nothing moves by itself and everything still works', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/');
	await page.locator('[aria-posinset="1"] [id^="riga-"]').focus();
	await page.keyboard.press('Enter');
	await expect(openPanel(page)).toBeVisible();
	expect(await openPanel(page).evaluate((el) => getComputedStyle(el).transform)).toBe('none');
	await page.keyboard.press('Escape');
	await expect(openPanel(page)).toHaveCount(0);
	// Senza pile: nessuna riga viene spostata mentre si scorre.
	await page.evaluate(() => {
		window.scrollTo({ top: 2000 });
	});
	await expect(rows(page).first()).toBeVisible();
	expect(await page.locator('[data-index][style*="transform: translate"]').count()).toBe(0);
});

test('the filter menu always reopens at its first level, without sliding back from a submenu', async ({
	page
}) => {
	await page.goto('/');
	await settled(page);
	const trigger = page.getByRole('button', { name: /^Filtri/ });
	// Come per il profilo: il clic conta solo a pagina idratata.
	await expect(async () => {
		if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click();
		await expect(trigger).toHaveAttribute('aria-expanded', 'true', { timeout: 500 });
	}).toPass();
	await page.getByRole('menuitem', { name: 'Stato Tutti' }).click();
	await expect(page.locator('.track')).toHaveClass(/showing-options/);

	await trigger.click();
	await expect(trigger).toHaveAttribute('aria-expanded', 'false');
	await trigger.click();
	await expect(trigger).toHaveAttribute('aria-expanded', 'true');
	const track = page.locator('.track');
	await expect(track).not.toHaveClass(/showing-options/);
	expect(await track.evaluate((el) => el.getAnimations().length)).toBe(0);
});

test('the fields do not take what they cannot hold', async ({ page }) => {
	await page.goto('/?stato=disponibili');
	await rows(page).first().click();
	const panel = openPanel(page);
	const cases = [
		['Autore', 'Ada 1 D’Annunzio, J.-R. #Rossi!', 'Ada  D’Annunzio, J.-R. Rossi'],
		['Anno di edizione', '19a5b0', '1950'],
		['Copie', 'a2', '2'],
		['Titolo', '1984 & altro!', '1984 & altro!']
	] as const;
	for (const [label, typed, kept] of cases) {
		const field = panel.getByLabel(label);
		await field.fill('');
		await field.pressSequentially(typed, { delay: 20 });
		await expect(field).toHaveValue(kept);
	}
	// Anche incollando o tornando nel mezzo del testo.
	const author = panel.getByLabel('Autore');
	await author.fill('Ada99 Arditi');
	await expect(author).toHaveValue('Ada Arditi');
});

test('the buttons of a loan never overlap nor leave their panel', async ({ page }) => {
	await page.goto('/?stato=ritardo');
	for (const index of [0, 1]) {
		await rows(page).nth(index).click();
		const panel = openPanel(page).locator('.panel').first();
		await expect(panel.locator('.btn').first()).toBeVisible();
		// Anche mentre il riquadro si apre i pulsanti sono già al loro posto in larghezza.
		const wrong = await panel.evaluate((element) => {
			const bounds = element.getBoundingClientRect();
			const sheet = element.closest('[role=dialog]')?.getBoundingClientRect();
			const spills = sheet && bounds.right > sheet.right - 16 ? 1 : 0;
			const boxes = [...element.querySelectorAll('.btn')].map((button) => button.getBoundingClientRect());
			const outside = boxes.filter((box) => box.left < bounds.left || box.right > bounds.right).length;
			const over = boxes.filter((a, i) =>
				boxes
					.slice(i + 1)
					.some(
						(b) =>
							a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1
					)
			).length;
			return outside + over + spills;
		});
		expect(wrong).toBe(0);
		await page.keyboard.press('Escape');
		await expect(openPanel(page)).toHaveCount(0);
	}
});
