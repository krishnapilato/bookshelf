// It carries out a WASI program compiled by cargo (proves and generator of physics), without giving it files or
// variables.
import { readFile } from 'node:fs/promises';
import { argv, exit } from 'node:process';
import { WASI } from 'node:wasi';

const [, , program = '', ...args] = argv;
const wasi = new WASI({ version: 'preview1', args: [program, ...args], env: {}, preopens: {} });
const { instance } = await WebAssembly.instantiate(
	await readFile(program),
	wasi.getImportObject() as WebAssembly.Imports
);
exit(wasi.start(instance));
