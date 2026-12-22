import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
	testDir: 'e2e',
	fullyParallel: true,
	forbidOnly: Boolean(process.env['CI']),
	retries: process.env['CI'] ? 2 : 0,
	reporter: [['list'], ['html', { open: 'never' }]],
	use: {
		baseURL: 'http://localhost:4174',
		trace: 'retain-on-failure',
		locale: 'it-IT'
	},
	webServer: {
		command: 'npm run build && npm run preview -- --port 4174',
		// Severo come Vercel: un pacchetto che non dice di essere un modulo ES qui fallisce, non solo online.
		env: { NODE_OPTIONS: '--no-experimental-detect-module', ADMIN_UNPROTECTED_PREVIEW: 'true' },
		port: 4174,
		reuseExistingServer: !process.env['CI']
	},
	// Solo computer, su ogni sistema: i tre motori dei browser desktop, più lo zoom al 200% su uno
	// schermo da 1280×800, che chi legge male usa spesso.
	projects: [
		{ name: 'chrome', use: { ...devices['Desktop Chrome'] } },
		{ name: 'firefox', use: { ...devices['Desktop Firefox'] } },
		{ name: 'safari', use: { ...devices['Desktop Safari'] } },
		{
			name: 'zoom-200',
			use: { ...devices['Desktop Chrome'], viewport: { width: 640, height: 400 }, deviceScaleFactor: 2 }
		}
	]
});
