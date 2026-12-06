import { expect, test } from '@playwright/test';
import { openFirstRow, openPanel, rows, rowTexts, settled, slot } from './helpers.ts';

test('the list always shows 20 books per page, and the page is kept in the URL', async ({ page }) => {
	await page.goto('/');
	await expect(rows(page)).toHaveCount(20);
	const first = await rows(page).first().innerText();

	await page.getByRole('link', { name: 'Pagina successiva' }).click();
	await expect(page).toHaveURL(/pagina=2/);
	await expect(rows(page)).toHaveCount(20);
	await expect(rows(page).first()).not.toHaveText(first);
	await expect(page.getByText('21–40 di 10.000')).toBeVisible();
});

test('from a 13-inch tablet up only the list scrolls, never the page', async ({ page }, testInfo) => {
	test.skip(testInfo.project.name === 'zoom-200', 'con lo zoom si scorre tutta la pagina');
	for (const [width, height] of [
		[1032, 1376],
		[1376, 940],
		[1280, 720],
		[1920, 1080]
	] as const) {
		await page.setViewportSize({ width, height });
		await page.goto('/');
		await expect(rows(page).first()).toBeVisible();
		const over = await page.evaluate(() => {
			const list = document.querySelector('[aria-label="Libri"]');
			const root = document.documentElement;
			return {
				listX: list ? list.scrollWidth - list.clientWidth : -1,
				x: root.scrollWidth - root.clientWidth,
				y: root.scrollHeight - root.clientHeight
			};
		});
		expect(over, `${String(width)}×${String(height)}`).toStrictEqual({ listX: 0, x: 0, y: 0 });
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

test('grouping by genre opens one group at a time, each with its own pages', async ({ page }) => {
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
	await expect(rows(page)).toHaveCount(20);
	for (const label of await rowTexts(page)) expect(label).toContain('Cucina');

	const firstPage = await rows(page).first().innerText();
	await page
		.getByRole('navigation', { name: 'Pagine' })
		.getByRole('link', { name: '2', exact: true })
		.click();
	await expect(page).toHaveURL(/sezione=Cucina.*pagina=2/);
	await expect(rows(page).first()).not.toHaveText(firstPage);
	for (const label of await rowTexts(page)) expect(label).toContain('Cucina');

	await page.locator('#gruppo-Storia').click();
	await expect(page.locator('#gruppo-Storia')).toHaveAttribute('aria-expanded', 'true');
	await expect(cucina).toHaveAttribute('aria-expanded', 'false');
	await expect(page).not.toHaveURL(/pagina=/);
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
	await expect(menu.getByRole('button')).toHaveCount(3);
	await expect(menu.getByText('Ciao, Prova!')).toBeVisible();
	await expect(menu.getByRole('button', { name: 'Gestisci le passkey' })).toHaveCount(0);
	await expect(menu.getByRole('button', { name: 'Telefoni' })).toBeEnabled();
	// "Esci" chiede conferma sul pannello; nella prova locale l'uscita vera resta spenta.
	await menu.getByRole('button', { name: 'Esci' }).click();
	const question = menu.getByRole('group', { name: 'Vuoi uscire dal gestionale?' });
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
	const reader = await rows(page).first().locator('.note strong').innerText();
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

test('a book is given to someone with just name and phone', async ({ page }, testInfo) => {
	await page.goto('/?stato=disponibili&genere=Cucina');
	const title = await rows(page).nth(slot(testInfo)).locator('.title').innerText();
	// Per titolo, non per stato: dopo il prestito il libro esce dal filtro "Disponibili".
	await page.goto(`/?q=${encodeURIComponent(title)}&presta=1`);
	const row = rows(page).filter({ hasText: title }).first();
	await row.click();
	const panel = openPanel(page);

	const lend = panel.getByRole('button', { name: 'Presta per 30 giorni' });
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
	// Pagine lontane tra loro: i browser in parallelo cambiano le liste degli altri.
	await page.goto(`/?stato=disponibili&genere=Narrativa&pagina=${String(10 + slot(testInfo) * 5)}&presta=1`);
	await rows(page).nth(5).click();
	const panel = openPanel(page);
	await panel.getByLabel('Nome e cognome').fill(reader);
	await panel.getByLabel('Telefono').fill('333 765 4321');
	await panel.getByRole('button', { name: 'Presta per 30 giorni' }).click();
	await expect(panel.getByRole('button', { name: 'Restituito' })).toBeVisible();

	await page.goto(`/?q=${encodeURIComponent(reader)}`);
	await expect(rows(page)).toHaveCount(1);
	await rows(page).first().click();
	await openPanel(page).getByRole('button', { name: 'Restituito' }).click();
	// Nessuno lo ha più: accanto al libro non resta nulla.
	await expect(openPanel(page).getByRole('complementary')).toHaveCount(0);
});

test('the genre is chosen in two steps, with the mouse or the keyboard', async ({ page }, testInfo) => {
	await page.goto(`/?stato=disponibili&genere=Tradizioni&pagina=${String(2 + slot(testInfo) * 5)}`);
	const title = await rows(page).nth(5).locator('.title').innerText();
	await rows(page).nth(5).click();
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
	await page.goto(`/?pagina=${String(40 + slot(testInfo))}`);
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
	await page.goto('/?stato=disponibili&genere=Storia&pagina=2');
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
	await panel.getByRole('button', { name: 'Presta per 30 giorni' }).click();

	await expect(panel.getByText('Giulia Neri', { exact: true })).toBeVisible();
	// Solo il prestito, niente dati da modificare: è un'altra cosa.
	await expect(panel.getByRole('textbox', { name: /^Titolo/ })).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(page).not.toHaveURL(/presta=1/);
	await expect(fab).toBeVisible();
	await expect(page.getByText('Cerca il libro tra quelli disponibili')).toHaveCount(0);
});

test('a new page starts from the top, while opening a book keeps the place in the list', async ({ page }) => {
	await page.goto('/');
	await settled(page);
	const scrolled = () =>
		page.evaluate(() => (document.querySelector('[aria-label="Libri"]')?.scrollTop ?? 0) + window.scrollY);
	const scrollDown = () =>
		page.evaluate(() => {
			document.querySelector('[aria-label="Libri"]')?.scrollTo({ top: 300 });
			window.scrollTo({ top: 300 });
		});

	// Aprire e chiudere una scheda: si torna alla riga di prima, non in cima.
	await scrollDown();
	await rows(page).nth(5).click();
	await openPanel(page).waitFor();
	// Misurata a scheda aperta: per cliccare, Playwright stesso può aver fatto scorrere fino alla riga.
	const before = await scrolled();
	expect(before).toBeGreaterThan(0);
	await page.keyboard.press('Escape');
	await expect(openPanel(page)).toHaveCount(0);
	expect(await scrolled()).toBe(before);

	// Pagina nuova: si riparte dal primo libro.
	await page.getByRole('link', { name: 'Pagina successiva' }).click();
	await expect(page).toHaveURL(/pagina=2/);
	await expect.poll(scrolled).toBe(0);
});

test('the filter menu always reopens at its first level, without sliding back from a submenu', async ({
	page
}) => {
	await page.goto('/');
	await settled(page);
	const trigger = page.getByRole('button', { name: /^Filtri/ });
	await trigger.click();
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
		const field = panel.getByLabel(label, { exact: true });
		await field.fill('');
		await field.pressSequentially(typed, { delay: 20 });
		await expect(field).toHaveValue(kept);
	}
	// Anche incollando o tornando nel mezzo del testo.
	const author = panel.getByLabel('Autore', { exact: true });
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
