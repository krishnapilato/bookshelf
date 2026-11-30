import { page } from '$app/state';

/** L'azione conserva ricerca e filtri dell'URL: dopo l'invio la tabella resta quella di prima. */
export function action(name: string): string {
	const criteria = page.url.search.slice(1);
	return criteria ? `?/${name}&${criteria}` : `?/${name}`;
}
