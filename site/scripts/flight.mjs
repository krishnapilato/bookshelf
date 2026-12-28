// Fotografa l'apertura dallo scaffale 3D vero: lo scaffale di mattina e di sera, e il volo di un libro. Il tempo
// della pagina è fermo e avanza un fotogramma alla volta; lo sfondo è trasparente, così sotto passa la giornata e
// tra i due piani passa il titolo. Prima si avvia il demo del catalogo, poi si lancia da questa cartella:
//   cd ../public/demo && node ../node_modules/vite/bin/vite.js dev --port 5177
//   node scripts/flight.mjs
import { chromium } from '@playwright/test';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

const SITE = 'http://localhost:5177';
const STEP_MS = 40;
/** page.js ha gli stessi due numeri: l'ultimo fotogramma, e il primo con il libro separato dallo scaffale. */
const LAST = 96;
const CUT = 20;
const HERO = 11;

/** Titolo, autore e tela (il posto in `PALETTES`, public/src/lib/catalog/spine.ts). */
const CLASSICS = [
	['La Divina Commedia', 'Dante Alighieri', 0],
	['Orgoglio e pregiudizio', 'Jane Austen', 9],
	['Moby Dick', 'Herman Melville', 0],
	['Madame Bovary', 'Gustave Flaubert', 2],
	['Il Gattopardo', 'Tomasi di Lampedusa', 1],
	['Emma', 'Jane Austen', 8],
	['Anna Karenina', 'Lev Tolstoj', 9],
	['Frankenstein', 'Mary Shelley', 5],
	['Cime tempestose', 'Emily Brontë', 2],
	['Pinocchio', 'Carlo Collodi', 1],
	['I Malavoglia', 'Giovanni Verga', 3],
	['I promessi sposi', 'Alessandro Manzoni', 6],
	['Dracula', 'Bram Stoker', 5],
	['Il fu Mattia Pascal', 'Luigi Pirandello', 1],
	['Piccole donne', 'Louisa May Alcott', 9],
	['Delitto e castigo', 'Fëdor Dostoevskij', 5],
	['Il barone rampante', 'Italo Calvino', 3],
	['Cuore', 'Edmondo De Amicis', 9],
	['Jane Eyre', 'Charlotte Brontë', 7],
	['Don Chisciotte', 'Miguel de Cervantes', 0],
	['Orlando furioso', 'Ludovico Ariosto', 6],
	['Odissea', 'Omero', 8],
	['I miserabili', 'Victor Hugo', 3],
	['L’isola del tesoro', 'R. L. Stevenson', 2],
	['Decameron', 'Giovanni Boccaccio', 1],
	['Zanna Bianca', 'Jack London', 5]
];

// L'aspetto di un dorso nasce dal suo codice: si cerca un codice che dia la tela voluta (e un libro spesso per il
// protagonista) con gli stessi conti di spine.ts.
const seed = (text) => {
	let h = 0x811c9dc5;
	for (const char of text) h = Math.imul(h ^ char.charCodeAt(0), 0x01000193);
	return h >>> 0;
};
const draws = (start) => {
	let state = start;
	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let t = Math.imul(state ^ (state >>> 15), 1 | state);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
};
const idFor = (place, cloth, thick) => {
	for (let i = 0; ; i++) {
		const id = `c${place}-${i}`;
		const draw = draws(seed(id));
		if (Math.floor(draw() * 10) === cloth && draw() > thick) return id;
	}
};
const books = CLASSICS.map(([title, author, cloth], i) => ({
	id: idFor(i, cloth, i === HERO ? 0.8 : 0),
	title,
	author,
	genres: ['Narrativa'],
	year: 1950 + ((i * 7) % 60),
	dueBack: null,
	addedAt: '2026-01-01',
	recommended: true
}));
const opening = JSON.stringify({ books, letters: ['A'], genres: ['Narrativa'] });

const BARE = `
	html, body, .page, main { background: transparent !important; }
	.top, .backdrop, .close, .tools, footer:not(.plank *) { visibility: hidden !important; }
	.only-book .page, .only-book .page *, .only-shelf dialog, .only-shelf dialog * { visibility: hidden !important; }
	[data-part='layer'] { mask-image: none !important; }
`;

const browser = await chromium.launch({
	channel: 'chromium',
	args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']
});

const open = async (hour, deviceScaleFactor) => {
	const page = await browser.newPage({
		viewport: { width: 1280, height: 800 },
		deviceScaleFactor,
		timezoneId: 'Europe/Rome'
	});
	await page.route('**/opening.json', (route) =>
		route.fulfill({ contentType: 'application/json', body: opening })
	);
	await page.clock.install({ time: new Date(`2026-03-21T${hour}:00`) });
	await page.goto(SITE);
	await page.locator('.books.in-3d').waitFor({ timeout: 40_000 });
	// I libri cadono al loro posto, e il libro in mano si prepara.
	await page.waitForTimeout(6000);
	await page.addStyleTag({ content: BARE });
	await page.waitForTimeout(500);
	return page;
};
const shoot = async (page, only = '') => {
	await page.evaluate((name) => (document.documentElement.className = name), only);
	return (await page.screenshot({ omitBackground: true })).toString('base64');
};

const press = await browser.newPage();
/** PNG -> WebP con la trasparenza; `plate`: sfocato e velato, come dietro al libro in mano. */
const save = async (file, png, width, { plate = false, quality = 0.8 } = {}) => {
	const webp = await press.evaluate(
		async ([source, across, soft, q]) => {
			const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${source}`)).blob());
			const canvas = new OffscreenCanvas(across, across / 1.6);
			const pen = canvas.getContext('2d');
			pen.imageSmoothingQuality = 'high';
			if (soft) {
				pen.filter = `blur(${across / 160}px) saturate(0.8)`;
				pen.globalAlpha = 0.34;
			}
			pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
			const bytes = new Uint8Array(
				await (await canvas.convertToBlob({ type: 'image/webp', quality: q })).arrayBuffer()
			);
			let text = '';
			for (let i = 0; i < bytes.length; i += 0x8000)
				text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
			return btoa(text);
		},
		[png, width, plate, quality]
	);
	writeFileSync(file, Buffer.from(webp, 'base64'));
};
const SIZES = [
	{ folder: 'images/flight', width: 1920, every: 1 },
	{ folder: 'images/flight-small', width: 1200, every: 2 }
];
for (const { folder } of SIZES) {
	rmSync(folder, { recursive: true, force: true });
	mkdirSync(folder);
}
const both = async (name, png, options) => {
	for (const { folder, width } of SIZES) await save(`${folder}/${name}.webp`, png, width, options);
};

const morning = await open('08:20', 1.875);
await save('images/shelf.webp', await shoot(morning), 2400);
await morning.close();

const page = await open('18:15', 1.5);
await both('evening', await shoot(page));
await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 300));
/** Avanti di un fotogramma: l'orologio della pagina, e le animazioni del browser che non lo seguono. */
const advance = async (ms) => {
	await page.evaluate((step) => {
		for (const animation of document.getAnimations()) {
			animation.pause();
			const time = (animation.currentTime ?? 0) + step;
			if (time >= animation.effect.getComputedTiming().endTime) animation.finish();
			else animation.currentTime = time;
		}
	}, ms);
	await page.clock.runFor(ms);
};
const spine = page.locator('[data-spine]').nth(HERO);
await spine.dispatchEvent('pointerdown');
for (let i = 0; i < 20; i++) await advance(50);
await spine.dispatchEvent('click');
let opened = false;
for (let frame = 1; frame <= LAST; frame++) {
	await advance(STEP_MS);
	if (frame === CUT) {
		const empty = await shoot(page, 'only-shelf');
		await both('gap', empty);
		await both('plate', empty, { plate: true });
	}
	const png = await shoot(page, frame < CUT ? '' : 'only-book');
	for (const { folder, width, every } of SIZES) {
		if (frame % every === 0) await save(`${folder}/${frame / every}.webp`, png, width);
	}
	if (!opened && (await page.locator('.tools:not([inert])').count()) > 0) {
		opened = true;
		await page.evaluate(() => [...document.querySelectorAll('.tools button')].at(-1).click());
	}
}
await browser.close();
