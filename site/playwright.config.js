import { defineConfig, devices } from '@playwright/test';

const slow = Boolean(process.env['CI']);

export default defineConfig({
	testDir: 'e2e',
	fullyParallel: true,
	forbidOnly: slow,
	retries: slow ? 2 : 0,
	reporter: [['list'], ['html', { open: 'never' }]],
	use: { baseURL: 'http://127.0.0.1:5179', trace: 'retain-on-failure' },
	webServer: { command: 'npm run build && node serve.mjs dist 5179', port: 5179, reuseExistingServer: !slow },
	projects: [
		{ name: 'desktop', use: { ...devices['Desktop Chrome'] } },
		{ name: 'mobile', use: { ...devices['Pixel 7'] } }
	]
});
