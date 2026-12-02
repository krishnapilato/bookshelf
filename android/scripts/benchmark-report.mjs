// Turns the newest Macrobenchmark results into docs/prestazioni.md: medians and percentiles, nothing rounded up.
import { globSync, readFileSync, statSync, writeFileSync } from 'node:fs';

const [file] = globSync(`${process.argv[2]}/**/*benchmarkData.json`).sort(
	(a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs
);
if (!file) throw new Error('Nessun risultato: prima si misura');
const { context, benchmarks } = JSON.parse(readFileSync(file, 'utf8'));

/** results[test][books][profile] */
const results = {};
for (const b of benchmarks) {
	const [, test, books, profile] = /^(\w+)\[([\d.,]+),profile=(\w+)\]$/.exec(b.name) ?? [];
	if (!test) throw new Error(`Nome inatteso: ${b.name}`);
	((results[test] ??= {})[books.replace(/\D/g, '')] ??= {})[profile] = { ...b.metrics, ...b.sampledMetrics };
}

const ms = (n) => (n === undefined ? '–' : `${n.toLocaleString('it-IT', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} ms`);
const gain = (before, after) =>
	before === undefined || after === undefined ? '–' : `${(((after - before) / before) * 100).toLocaleString('it-IT', { maximumFractionDigits: 0, signDisplay: 'always' })}%`;

function row(label, test, books, pick, unit = ms) {
	const before = pick(results[test]?.[books]?.false ?? {});
	const after = pick(results[test]?.[books]?.true ?? {});
	return `| ${label} | ${Number(books).toLocaleString('it-IT')} | ${unit(before)} | ${unit(after)} | ${gain(before, after)} |`;
}

const HEAD = '| Misura | Libri | Senza profilo | Con il profilo | Differenza |\n| --- | ---: | ---: | ---: | ---: |';
const SIZES = ['10000', '100000'];
const both = (label, test, pick, unit) => SIZES.map((books) => row(label, test, books, pick, unit));
const median = (key) => (m) => m[key]?.median;
const percentile = (key, p) => (m) => m[key]?.[p];
const mb = (n) => (n === undefined ? '–' : `${Math.round(n / 1024)} MB`);

const JOURNEYS = { scroll: 'Scorrere la lista', search: 'Cercare' };
const frames = Object.entries(JOURNEYS).flatMap(([test, label]) => [
	...both(`${label}: fotogramma P50`, test, percentile('frameDurationCpuMs', 'P50')),
	...both(`${label}: fotogramma P95`, test, percentile('frameDurationCpuMs', 'P95')),
	...both(`${label}: fotogramma P99`, test, percentile('frameDurationCpuMs', 'P99')),
	...both(`${label}: ritardo P99 sulla scadenza`, test, percentile('frameOverrunMs', 'P99'))
]);
const traceKey = (m) => Object.entries(m).find(([k]) => k.startsWith('Bookshelf.select'))?.[1]?.median;
const memoryKey = (m) => Object.entries(m).find(([k]) => /memory(Rss|Heap).*Max/i.test(k) && /Anon/i.test(k))?.[1]?.median;

const emulator = /emu|sdk_gphone|generic/i.test(`${context.build.model} ${context.build.device} ${context.build.fingerprint ?? ''}`);
writeFileSync(
	'docs/prestazioni.md',
	`# Prestazioni misurate

Scritto da \`scripts/benchmark.sh\` a partire dai risultati di Macrobenchmark: nessun numero è inserito a mano.

- **Dispositivo:** ${context.build.model} (Android API ${context.build.version.sdk}), ${context.cpuCoreCount} core${emulator ? ' — **emulatore**' : ''}
- **Build:** \`mockPreview\` (R8, non debuggable), processo nuovo a ogni ripetizione (cinque per l'avvio, tre per il resto)
- **Senza profilo:** nessun codice compilato in anticipo. **Con il profilo:** Baseline Profile installato
${emulator ? '\n> Su un emulatore i valori assoluti non dicono quanto è veloce un telefono: valgono solo i confronti tra colonne.\n> Con poche ripetizioni anche quelli oscillano: dove il segno cambia da una riga all’altra è rumore.\n' : ''}
## Avvio a freddo

${HEAD}
${both('Primo fotogramma (mediana)', 'start', median('timeToInitialDisplayMs')).join('\n')}
${both('Libri sullo schermo (mediana)', 'start', median('timeToFullDisplayMs')).join('\n')}
${both('Memoria anonima, massimo', 'start', memoryKey, mb).join('\n')}

Le animazioni sono spente, perché l'app trattiene di proposito la schermata iniziale per un secondo mentre il marchio si
disegna. Il tempo comprende la creazione dei libri finti, che l'app vera non fa.

## Fluidità

A 120 Hz un fotogramma deve stare in 8,3 ms, a 60 Hz in 16,7 ms. Un ritardo negativo vuol dire finito in anticipo.

${HEAD}
${frames.join('\n')}

## Ricerca nel catalogo

${HEAD}
${both('Filtrare tutti i libri, caso peggiore (mediana)', 'search', traceKey).join('\n')}
`
);
console.log('docs/prestazioni.md');
