/**
 * Genera la circolazione finta (i prestiti in ritardo) per il catalogo di
 * src/lib/server/mock/books.json, con un seme fisso: ogni esecuzione produce lo stesso file.
 * Uso: npm run mock
 */
import { readFileSync, writeFileSync } from 'node:fs';

const BOOKS = 'src/lib/server/mock/books.json';
const OUTPUT = 'src/lib/server/mock/circulation.json';
const TODAY = Date.UTC(2026, 10, 24);
const DAY = 86_400_000;

let seed = 24_112_026;
function random(): number {
	seed = (seed + 0x6d2b79f5) | 0;
	let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
	t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const isoDay = (time: number) => new Date(time).toISOString().slice(0, 10);

const books = JSON.parse(readFileSync(BOOKS, 'utf8')) as { id: string; dueBack: string | null }[];
const onLoan = books.filter((book) => book.dueBack !== null);

const overdue = onLoan
	.filter(() => random() < 0.03)
	.map((book) => ({ bookId: book.id, dueBack: isoDay(TODAY - (1 + Math.floor(random() * 20)) * DAY) }));

writeFileSync(OUTPUT, `${JSON.stringify({ overdue }, null, '\t')}\n`);
process.stdout.write(`Circolazione finta: ${String(overdue.length)} prestiti in ritardo\n`);
