import nodeAdapter from '@sveltejs/adapter-node';
import vercelAdapter from '@sveltejs/adapter-vercel';
import { sveltekit } from '@sveltejs/kit/vite';
import icons from 'unplugin-icons/vite';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

/** Il progetto Supabase a cui il browser può collegarsi (tempo reale, passkey): dalle variabili o dai file .env. */
function supabaseOrigins(mode: string) {
	const url = process.env['SUPABASE_URL'] ?? loadEnv(mode, process.cwd(), '')['SUPABASE_URL'];
	const ref = url ? new URL(url).hostname.split('.')[0] : undefined;
	return ref ? ([`https://${ref}.supabase.co`, `wss://${ref}.supabase.co`] as const) : ([] as const);
}

export default defineConfig(({ mode }) => ({
	// Solo computer, ma su ogni sistema e browser: Chrome, Edge, Firefox e Safari delle versioni ancora
	// diffuse, anche su Windows 10 e su un Mac non aggiornatissimo. Il codice resta moderno, il build no.
	build: { target: 'baseline-widely-available' },
	// gsap è un modulo ES che non lo dichiara: lasciato fuori dal server, Vercel non riesce a caricarlo.
	ssr: { noExternal: ['gsap'] },
	plugins: [
		// Material Symbols Rounded, le icone dell'app Android: diventano componenti Svelte in fase di build.
		icons({ compiler: 'svelte' }),
		sveltekit({
			compilerOptions: { runes: true },
			// Vercel imposta VERCEL=1 durante il build. Francoforte: i dati restano nell'Unione Europea.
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
					// Tempo reale e passkey parlano con Supabase dal browser: solo con il progetto configurato.
					'connect-src': ['self', ...supabaseOrigins(mode)],
					'manifest-src': ['self'],
					'form-action': ['self'],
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
}));
