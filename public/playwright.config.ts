import { defineConfig, devices } from '@playwright/test';

const slow = Boolean(process.env['CI']);

export default defineConfig({
	testDir: 'e2e',
	// Su GitHub la scheda grafica non c'è: lo scaffale 3D ci mette molto di più, ma deve fare le stesse cose.
	timeout: slow ? 120_000 : 30_000,
	// Senza scheda grafica lo scaffale 3D lo disegna il processore: con più browser in parallelo la pagina
	// diventa interattiva più tardi che su un telefono vero. Un controllo che fallisce fallisce comunque.
	expect: { timeout: slow ? 30_000 : 10_000 },
	// Per lo stesso motivo al massimo due browser alla volta: più di così si contendono il processore.
	workers: slow ? 1 : 2,
	fullyParallel: true,
	forbidOnly: slow,
	retries: slow ? 2 : 0,
	reporter: [['list'], ['html', { open: 'never' }]],
	use: {
		baseURL: 'http://localhost:4173',
		trace: 'retain-on-failure',
		locale: 'it-IT'
	},
	webServer: {
		command: 'npm run build && npm run preview',

		port: 4173,
		reuseExistingServer: !slow
	},
	projects: [
		{ name: 'desktop', use: { ...devices['Desktop Chrome'] } },
		{ name: 'mobile', use: { ...devices['Pixel 7'] } }
	]
});
