// The install dialog's screenshots (issue #1061): e2e-video/screens.spec.js
// opens the app with its sample books and photographs it, in German and in
// English, into static/screenshots/. Not part of `pnpm test:e2e`; run on
// demand with `pnpm screens` after a change to what the pictures show.
//
// The build is the specs' (VITE_E2E, for the virtual passkey). Its bridge
// address is a port where nothing listens, so no bridge on this machine –
// and none of its books – ever reaches a picture; there is no relay, and the
// network stays off as it is at every first start.
import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT || 4421);
const bridgePort = Number(process.env.E2E_BRIDGE_PORT || 4422);

export default defineConfig({
	testDir: 'e2e-video',
	testMatch: 'screens.spec.js',
	outputDir: 'e2e-video/results',
	retries: 0,
	workers: 1,
	timeout: 300_000,
	expect: { timeout: 30_000 },
	webServer: {
		command: `pnpm exec vite build && pnpm exec vite preview --port ${port} --strictPort`,
		env: { VITE_E2E: 'true', VITE_BRIDGE_URL: `http://127.0.0.1:${bridgePort}` },
		port,
		reuseExistingServer: false,
		timeout: 240_000
	},
	use: {
		baseURL: `http://localhost:${port}`,
		colorScheme: 'dark',
		screenshot: 'off',
		trace: 'off',
		video: 'off'
	},
	projects: [
		{ name: 'de', use: { ...devices['Desktop Chrome'], locale: 'de-DE', deviceScaleFactor: 1 } },
		{ name: 'en', use: { ...devices['Desktop Chrome'], locale: 'en-GB', deviceScaleFactor: 1 } }
	]
});
