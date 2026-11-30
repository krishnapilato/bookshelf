import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

test('every file the map sends you to is still there', () => {
	const map = new URL('../../../docs/mappa.md', import.meta.url);
	const links = [...readFileSync(map, 'utf8').matchAll(/\]\(([^)#]+)\)/g)].map(([, link = '']) => link);
	expect(links.length).toBeGreaterThan(30);
	expect(links.filter((link) => !existsSync(new URL(link, map)))).toStrictEqual([]);
});
