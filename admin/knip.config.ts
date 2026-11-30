import type { KnipConfig } from 'knip';

export default {
	entry: ['src/env.ts', 'scripts/*.ts', 'e2e/**/*.ts'],
	project: ['src/**/*.{ts,svelte}', 'scripts/*.ts', 'e2e/**/*.ts']
} satisfies KnipConfig;
