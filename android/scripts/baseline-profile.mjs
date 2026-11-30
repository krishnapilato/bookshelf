// Takes the newest recorded profiles out of the benchmark outputs and into the app's sources.
import { globSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';

const from = process.argv[2];
const to = 'app/src/main/baselineProfiles';

function newest(pattern) {
	const files = globSync(`${from}/**/${pattern}`).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
	if (!files[0]) throw new Error(`Nessun profilo ${pattern} in ${from}`);
	return files[0];
}

const lines = (file) => readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean);
const startup = lines(newest('*startup-prof-*.txt'));
const all = [...new Set([...startup, ...lines(newest('*journeys-baseline-prof-*.txt'))])].sort();

mkdirSync(to, { recursive: true });
writeFileSync(`${to}/baseline-prof.txt`, `${all.join('\n')}\n`);
writeFileSync(`${to}/startup-prof.txt`, `${[...startup].sort().join('\n')}\n`);
console.log(`Baseline Profile: ${all.length} regole, di cui ${startup.length} per l'avvio`);
