// Serve dist così com'è, per le prove e per guardarla in locale: niente Python, niente dipendenze.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';

const [root = 'dist', port = '5178'] = process.argv.slice(2);
const base = resolve(root);
const types = {
	'.html': 'text/html; charset=utf-8',
	'.css': 'text/css',
	'.js': 'text/javascript',
	'.webp': 'image/webp',
	'.svg': 'image/svg+xml',
	'.woff2': 'font/woff2'
};

createServer(async (request, response) => {
	let path = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
	if (path.endsWith('/')) path += 'index.html';
	const file = join(base, normalize(path));
	// Niente fuori dalla cartella, nemmeno con ../ nell'indirizzo.
	if (!file.startsWith(base + sep)) {
		response.writeHead(403).end();
		return;
	}
	try {
		const body = await readFile(file);
		response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(body);
	} catch {
		response.writeHead(404).end();
	}
}).listen(Number(port), '127.0.0.1');
