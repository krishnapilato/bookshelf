/**
 * The mock catalog, read from the browser. At the opening only comes the first shelf, a few lines; the rest is
 * downloaded at a free time, or immediately if someone is looking. Same search of the site
 * (src/lib/catalog/search.ts).
 */
import { resolve } from '$app/paths';
import * as v from 'valibot';
import { withGenres } from '#lib/catalog/mock.ts';
import { indexBooks, type Catalog } from '#lib/catalog/search.ts';
import { bookSchema } from '#lib/catalog/types.ts';

const mockSchema = v.array(v.looseObject({ genre: v.nullable(v.string()) }));
const openingSchema = v.object({
	books: v.array(bookSchema),
	letters: v.array(v.string()),
	genres: v.array(v.string())
});

type Opening = v.InferOutput<typeof openingSchema>;

type Fetch = typeof fetch;

async function read(file: string, get: Fetch): Promise<unknown> {
	const response = await get(`${resolve('/')}${file}`);
	if (!response.ok) throw new Error(`${file}: ${String(response.status)}`);
	return response.json();
}

let whole: Promise<Catalog> | null = null;
let first: Promise<Opening> | null = null;

export function catalog(get: Fetch = fetch): Promise<Catalog> {
	whole ??= read('books.json', get).then((json) =>
		indexBooks(v.parse(v.array(bookSchema), v.parse(mockSchema, json).map(withGenres)))
	);
	// If the network is missing, the next search will try again.
	whole.catch(() => {
		whole = null;
	});
	return whole;
}

/** The first shelf. When there is time, the rest is prepared: the first search finds it ready. */
export function opening(get: Fetch): Promise<Opening> {
	first ??= read('opening.json', get).then((json) => v.parse(openingSchema, json));
	first.then(
		() => setTimeout(() => void catalog().catch(() => undefined), 2500),
		() => {
			first = null;
		}
	);
	return first;
}
