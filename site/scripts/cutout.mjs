// Separa il volo in due piani: lo sfondo fermo (plate.webp) e il libro con la trasparenza, fotogramma per
// fotogramma. Il libro posato sullo sfondo ridà esattamente il fotogramma di partenza, e in mezzo ai due
// piani può passare il titolo. Si ritaglia solo la salita: col libro aperto le pagine color crema somigliano
// troppo allo sfondo, e lì dietro il libro non passa più niente. Si lancia una volta sola sugli originali:
// Prima del 15% il libro è ancora nello scaffale: quei fotogrammi restano interi, sotto il titolo.
//   node scripts/cutout.mjs images/flight 99 15 55
//   node scripts/cutout.mjs images/flight-small 49 7 27
import { chromium } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';

const [folder, lastArgument, fromArgument, untilArgument] = process.argv.slice(2);
const last = Number(lastArgument);
const from = Number(fromArgument ?? 0);
const until = Number(untilArgument ?? lastArgument);
if (!folder || !last) throw new Error('uso: node scripts/cutout.mjs <cartella> <ultimo fotogramma>');

const frames = Array.from({ length: last + 1 }, (_, i) => {
	const bytes = readFileSync(`${folder}/${i}.webp`);
	// VP8X con il bit della trasparenza: questi fotogrammi sono già stati separati.
	if (bytes.toString('ascii', 12, 16) === 'VP8X' && bytes[20] & 0x10) {
		throw new Error(`${folder}/${i}.webp ha già la trasparenza: riparti dagli originali (git checkout)`);
	}
	return `data:image/webp;base64,${bytes.toString('base64')}`;
});

const browser = await chromium.launch();
const page = await browser.newPage();
const save = (file, base64) => writeFileSync(file, Buffer.from(base64, 'base64'));

// Strumenti dentro la pagina: un fotogramma alla volta, perché cento insieme non stanno in memoria.
await page.evaluate(() => {
	const tools = {
		read: async (url) => {
			const bitmap = await createImageBitmap(await (await fetch(url)).blob());
			const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
			const pen = canvas.getContext('2d');
			pen.drawImage(bitmap, 0, 0);
			return pen.getImageData(0, 0, bitmap.width, bitmap.height);
		},
		encode: async (image) => {
			const canvas = new OffscreenCanvas(image.width, image.height);
			canvas.getContext('2d').putImageData(image, 0, 0);
			const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.86 });
			const bytes = new Uint8Array(await blob.arrayBuffer());
			let text = '';
			for (let i = 0; i < bytes.length; i += 0x8000)
				text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
			return btoa(text);
		}
	};
	Object.assign(globalThis, { tools });
});

// Lo sfondo del volo è il primo fotogramma sfocato e schiarito verso il fondo della pagina. Dietro il libro
// aperto non si vede mai, quindi lo si ricostruisce: si cercano sfocatura e schiaritura che rifanno i due
// lati dell'ultimo fotogramma, dove il libro non arriva, e si applicano a tutto il primo.
const plate = await page.evaluate(
	async ([first, final]) => {
		const sharp = await tools.read(first);
		const target = (await tools.read(final)).data;
		const { width, height } = sharp;
		const source = new OffscreenCanvas(width, height);
		source.getContext('2d').putImageData(sharp, 0, 0);
		const ground = [249, 250, 254];
		const soften = (radius, fade) => {
			const canvas = new OffscreenCanvas(width, height);
			const pen = canvas.getContext('2d');
			pen.fillStyle = `rgb(${ground.join(',')})`;
			pen.fillRect(0, 0, width, height);
			pen.filter = `blur(${radius}px)`;
			pen.drawImage(source, 0, 0);
			const image = pen.getImageData(0, 0, width, height);
			for (let p = 0; p < image.data.length; p += 4) {
				for (let c = 0; c < 3; c++) image.data[p + c] = image.data[p + c] * (1 - fade) + ground[c] * fade;
			}
			return image;
		};
		// I due lati dell'ultimo fotogramma, un pixel ogni tre.
		const sides = [];
		for (let y = 0; y < height; y += 3) {
			for (const start of [0, Math.round(width * 0.85)]) {
				for (let x = start; x < start + width * 0.13; x += 3) sides.push((y * width + x) * 4);
			}
		}
		const error = ({ data }) => {
			let sum = 0;
			for (const p of sides) {
				for (let c = 0; c < 3; c++) sum += Math.abs(data[p + c] - target[p + c]);
			}
			return sum / (3 * sides.length);
		};
		let best = { score: Infinity };
		for (let radius = 2; radius <= 40; radius += 1) {
			for (let fade = 0.5; fade <= 0.85; fade += 0.01) {
				const score = error(soften(radius, fade));
				if (score < best.score) best = { score, radius, fade };
			}
		}
		globalThis.plate = soften(best.radius, best.fade);
		return { ...best, file: await tools.encode(globalThis.plate) };
	},
	[frames[0], frames[last]]
);
console.log(
	`${folder}: sfocatura ${plate.radius}px, schiaritura ${plate.fade.toFixed(2)}, scarto ${plate.score.toFixed(2)}`
);
save(`${folder}/plate.webp`, plate.file);

for (const [i, url] of frames.entries()) {
	if (i < from) continue;
	if (i > until) break;
	// Trasparente dove il fotogramma è uguale allo sfondo; altrove il colore che, posato sullo sfondo, ridà il
	// fotogramma: così anche l'ombra del libro viaggia con lui.
	const cut = await page.evaluate(async (url) => {
		const { data, width, height } = await tools.read(url);
		const back = globalThis.plate.data;
		const image = new ImageData(width, height);
		for (let p = 0; p < data.length; p += 4) {
			const difference = Math.max(
				Math.abs(data[p] - back[p]),
				Math.abs(data[p + 1] - back[p + 1]),
				Math.abs(data[p + 2] - back[p + 2])
			);
			const alpha = Math.min(1, Math.max(0, (difference - 6) / 24));
			if (alpha === 0) continue;
			for (let c = 0; c < 3; c++) {
				image.data[p + c] = Math.min(
					255,
					Math.max(0, Math.round((data[p + c] - (1 - alpha) * back[p + c]) / alpha))
				);
			}
			image.data[p + 3] = Math.round(alpha * 255);
		}
		return tools.encode(image);
	}, url);
	save(`${folder}/${i}.webp`, cut);
}
await browser.close();
