import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

// Le stesse regole del sito e del gestionale, per un JavaScript senza TypeScript.
export default defineConfig(
	{ ignores: ['dist/', 'node_modules/', 'playwright-report/', 'test-results/'] },
	js.configs.recommended,
	prettier,
	{
		languageOptions: { globals: { ...globals.node } },
		rules: {
			eqeqeq: ['error', 'always'],
			'no-console': 'error',
			'no-implicit-coercion': 'error',
			'no-param-reassign': 'error',
			'object-shorthand': 'error',
			'prefer-const': 'error',
			'no-var': 'error',
			complexity: ['error', 12],
			'max-depth': ['error', 3],
			'max-lines': ['error', { max: 400, skipBlankLines: true, skipComments: true }],
			'no-unused-vars': ['error', { caughtErrors: 'all' }]
		}
	},
	{
		// Lo script dei fotogrammi lavora dentro Chromium e racconta da riga di comando cosa ha trovato.
		files: ['scripts/**'],
		languageOptions: { globals: { ...globals.browser, tools: 'readonly' } },
		rules: { 'no-console': 'off' }
	},
	{
		// Le prove passano funzioni al browser con page.evaluate.
		files: ['e2e/**'],
		languageOptions: { globals: { ...globals.browser } }
	},
	{
		// La pagina carica le librerie come script normali, non come moduli.
		files: ['page.js'],
		languageOptions: {
			sourceType: 'script',
			globals: { ...globals.browser, gsap: 'readonly', ScrollTrigger: 'readonly', Lenis: 'readonly' }
		}
	}
);
