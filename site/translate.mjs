// Scrive it.html da index.html e it.json. Se manca una frase, o ce n'è una che non serve più, si ferma.
import { readFileSync, writeFileSync } from 'node:fs';

const italian = JSON.parse(readFileSync('it.json', 'utf8'));
const used = new Set();

const translate = (text) => {
	const key = text.trim().replace(/\s+/g, ' ');
	if (!key) return text;
	if (!Object.hasOwn(italian, key)) throw new Error(`it.json: manca «${key}»`);
	used.add(key);
	return text.replace(/\S[\s\S]*\S|\S/, () => italian[key]);
};

const page = readFileSync('index.html', 'utf8')
	.replace(/>([^<]+)</g, (_, text) => `>${translate(text)}<`)
	.replace(/(\s(?:alt|aria-label)=")([^"]+)"/g, (_, start, text) => `${start}${translate(text)}"`)
	.replace(/(name="description"\s+content=")([^"]+)"/, (_, start, text) => `${start}${translate(text)}"`)
	.replace(
		/((?:property|name)="(?:og:title|og:description|og:image:alt|twitter:title|twitter:description)"\s+content=")([^"]+)"/g,
		(_, start, text) => `${start}${translate(text)}"`
	)
	.replace(
		'property="og:url" content="https://krishnapilato.github.io/bookshelf/"',
		'property="og:url" content="https://krishnapilato.github.io/bookshelf/it.html"'
	)
	.replace('<html lang="en">', '<html lang="it">')
	.replace(' aria-current="true"', '')
	.replace(/(<a\s[^>]*aria-label="IT, Italiano")/, '$1 aria-current="true"')
	.replace(/src="((?:app|desk)-\w+)\.webp"/g, 'src="$1-it.webp"');

const unused = Object.keys(italian).filter((key) => !used.has(key));
if (unused.length > 0) throw new Error(`it.json: frasi che la pagina non ha più: ${unused.join(' | ')}`);
writeFileSync('dist/it.html', page);
