// Mette insieme le due lingue, le immagini e le tre librerie, così come npm le ha scaricate.
import { cpSync, mkdirSync, readdirSync, rmSync } from 'node:fs';

process.chdir(import.meta.dirname);
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist');
for (const file of ['index.html', 'style.css', 'page.js', 'roboto-flex.woff2']) cpSync(file, `dist/${file}`);
for (const entry of readdirSync('images')) cpSync(`images/${entry}`, `dist/${entry}`, { recursive: true });
for (const file of ['gsap/dist/gsap.min.js', 'gsap/dist/ScrollTrigger.min.js', 'lenis/dist/lenis.min.js']) {
	cpSync(`node_modules/${file}`, `dist/${file.split('/').pop()}`);
}
await import('./translate.mjs');
