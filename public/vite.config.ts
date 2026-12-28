import nodeAdapter from '@sveltejs/adapter-node';
import vercelAdapter from '@sveltejs/adapter-vercel';
import { sveltekit } from '@sveltejs/kit/vite';
import icons from 'unplugin-icons/vite';
import { defineConfig } from 'vitest/config';

// Require Supabase credentials in production so the mock catalog stays local.
if (
	process.env['VERCEL_ENV'] === 'production' &&
	!(process.env['SUPABASE_URL'] && process.env['SUPABASE_PUBLISHABLE_KEY'])
) {
	throw new Error('Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY to deploy the real catalog.');
}

export default defineConfig({
	// Target widely supported browser features for readers on older devices.
	build: { target: 'baseline-widely-available' },
	plugins: [
		// Material Symbols Rounded, the icons of management and app: Compile icons to components at build time.
		icons({ compiler: 'svelte' }),
		sveltekit({
			compilerOptions: { runes: true },
			// Vercel sets VERCEL =1 during the build. Frankfurt: data remains in the European Union.
			adapter: process.env['VERCEL']
				? vercelAdapter({ runtime: 'nodejs26.x', regions: ['fra1'] })
				: nodeAdapter(),
			csp: {
				mode: 'auto',
				directives: {
					'default-src': ['none'],
					'script-src': ['self'],
					'style-src': ['self'],
					// Svelte writes `style="…"` attributes during SSR; attributes cannot run code.
					'style-src-attr': ['unsafe-inline'],
					'img-src': ['self', 'data:'],
					'font-src': ['self'],
					'connect-src': ['self'],
					'manifest-src': ['self'],
					'form-action': ['none'],
					'frame-ancestors': ['none'],
					'base-uri': ['none'],
					'object-src': ['none']
				}
			}
		})
	],
	test: {
		include: ['src/**/*.test.ts'],
		environment: 'node',
		restoreMocks: true
	}
});
