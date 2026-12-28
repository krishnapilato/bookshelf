import { defineConfig, devices } from '@playwright/test';

const slow = Boolean(process.env['CI']);

export default defineConfig({
	testDir: 'e2e',
	// On GitHub the graphics card is not there: the 3D shelf puts us much more, but it has to do the same
	// things.
	timeout: slow ? 120_000 : 30_000,
	// Without graphics card the 3D shelf draws it the processor: with multiple browsers in parallel the page
	// becomes interactive later than on a real phone.
	expect: { timeout: slow ? 30_000 : 10_000 },
	// For the same reason at most two browsers at a time: more so they contend the processor.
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
