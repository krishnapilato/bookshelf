/**
 * It regenerates the book, wood and fall with Blender (no interface mode). Blender looks for $BLENDER, then in
 * the PATH, then in the standard installation folders.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** Every Blender program and the files it produces. */
const BUILDS = [
	['blender/book.py', 'static/models/book.glb'],
	['blender/book.py', 'static/models/book-shelf.glb', '--shelf'],
	['blender/wood.py', 'src/lib/shelf3d/wood/oak.webp', 'src/lib/shelf3d/wood/oak-relief.webp'],
	['blender/plank.py', 'src/lib/shelf3d/wood/plank.glb'],
	['blender/binding.py', 'src/lib/shelf3d/binding.webp'],
	['blender/drop.py']
] as const;

function installedOnWindows(): string | undefined {
	const root = join(process.env['ProgramFiles'] ?? 'C:\\Program Files', 'Blender Foundation');
	if (!existsSync(root)) return undefined;
	const newest = readdirSync(root).toSorted().at(-1);
	return newest ? join(root, newest, 'blender.exe') : undefined;
}

function findBlender(): string {
	const candidates = [process.env['BLENDER'], 'blender', installedOnWindows()];
	for (const candidate of candidates) {
		if (!candidate) continue;
		try {
			execFileSync(candidate, ['--version'], { stdio: 'ignore' });
			return candidate;
		} catch {
			continue;
		}
	}
	throw new Error('Blender was not found. Install it or set BLENDER to the executable path.');
}

const blender = findBlender();
for (const [script, ...outputs] of BUILDS) {
	execFileSync(
		blender,
		['-b', '--factory-startup', '--python-exit-code', '1', '-P', script, '--', ...outputs],
		{ stdio: 'inherit' }
	);
}
