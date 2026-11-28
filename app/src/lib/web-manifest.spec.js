// The web app manifest (issue #1061): one per language from the catalogues,
// every path relative (it installs from under any prefix, an IPFS gateway
// too), the app the same app as before, and every screenshot it names in
// static/ at the size it states. A missing screenshot fails here, in CI.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import de from './i18n/de.js';
import en from './i18n/en.js';
import {
	MANIFEST_FILES,
	SCREENSHOTS,
	SCREENSHOT_SIZES,
	SHORTCUTS,
	linkManifest,
	manifestResponse,
	screenshotFile,
	webManifest
} from './web-manifest.js';

const STATIC = fileURLToPath(new URL('../../static/', import.meta.url));
const ROUTES = fileURLToPath(new URL('../routes/', import.meta.url));

/** Width and height of a PNG, from its IHDR. @param {Buffer} png */
const size = (png) => [png.readUInt32BE(16), png.readUInt32BE(20)];

/** Every `src` and `url` in the manifest. @param {any} m */
const paths = (m) => [
	m.id,
	m.start_url,
	m.scope,
	...m.icons.map((/** @type {any} */ i) => i.src),
	...m.shortcuts.flatMap((/** @type {any} */ s) => [
		s.url,
		...s.icons.map((/** @type {any} */ i) => i.src)
	]),
	...m.screenshots.map((/** @type {any} */ s) => s.src)
];

describe('web app manifest (#1061)', () => {
	for (const [lang, catalogue] of /** @type {const} */ ([
		['de', de],
		['en', en]
	])) {
		const m = webManifest(lang);
		const texts = /** @type {any} */ (catalogue);

		it(`${lang}: the same app as before, in its language, with the catalogue's texts`, () => {
			expect(m).toMatchObject({
				id: './',
				start_url: './',
				scope: './',
				lang,
				name: 'Le Space Belege',
				short_name: 'Belege',
				display: 'standalone',
				description: texts.social.description,
				categories: ['finance', 'business', 'productivity']
			});
			for (const s of m.screenshots) expect(s.label, s.src).toBeTruthy();
			expect(m.shortcuts.map((/** @type {any} */ s) => s.name)).toEqual(
				SHORTCUTS.map((s) => texts.pwa.manifest.shortcuts[s.name])
			);
			for (const s of m.shortcuts) expect(s.name).toBeTruthy();
		});

		it(`${lang}: every path relative to the manifest, and nothing outside the app`, () => {
			for (const p of paths(m)) {
				expect(p, p).toMatch(/^\.\//);
				expect(p, p).not.toContain('..');
			}
			// Under a path gateway, everything resolves below the prefix.
			const base = `https://gateway.example/ipfs/bafy/${MANIFEST_FILES[lang]}`;
			for (const p of paths(m))
				expect(new URL(p, base).href.startsWith('https://gateway.example/ipfs/bafy/')).toBe(true);
		});

		it(`${lang}: every screenshot is in static/, a PNG of the size it states`, () => {
			expect(m.screenshots).toHaveLength(SCREENSHOTS.length);
			for (const s of m.screenshots) {
				const file = `${STATIC}${s.src.slice(2)}`;
				expect(existsSync(file), `${s.src} is missing: run \`pnpm screens\``).toBe(true);
				const png = readFileSync(file);
				expect(png.subarray(1, 4).toString(), s.src).toBe('PNG');
				expect(size(png).join('x'), s.src).toBe(s.sizes);
				const { width, height } =
					SCREENSHOT_SIZES[/** @type {'narrow' | 'wide'} */ (s.form_factor)];
				expect(s.sizes).toBe(`${width}x${height}`);
				// Small: the install dialog fetches them over a gateway.
				expect(png.length, s.src).toBeLessThan(400_000);
			}
			expect(m.screenshots.some((/** @type {any} */ s) => s.form_factor === 'narrow')).toBe(true);
			expect(m.screenshots.some((/** @type {any} */ s) => s.form_factor === 'wide')).toBe(true);
		});

		it(`${lang}: every icon is in static/`, () => {
			for (const i of m.icons) expect(existsSync(`${STATIC}${i.src.slice(2)}`), i.src).toBe(true);
		});

		it(`${lang}: every shortcut opens a route of the app`, () => {
			for (const s of SHORTCUTS)
				expect(existsSync(`${ROUTES}${s.url.slice(2)}/+page.svelte`), s.url).toBe(true);
		});

		it(`${lang}: served as a manifest, by a prerendered route`, async () => {
			const r = manifestResponse(lang);
			expect(r.headers.get('content-type')).toBe('application/manifest+json');
			expect(await r.json()).toEqual(m);
			const route = readFileSync(`${ROUTES}${MANIFEST_FILES[lang]}/+server.js`, 'utf8');
			expect(route).toContain('export const prerender = true');
			expect(route).toContain(`manifestResponse('${lang}')`);
		});
	}

	it('every label and shortcut name in both catalogues', () => {
		for (const catalogue of [de, en]) {
			const texts = /** @type {any} */ (catalogue).pwa.manifest;
			for (const s of SCREENSHOTS) expect(typeof texts.screens[s.name]).toBe('string');
			for (const s of SHORTCUTS) expect(typeof texts.shortcuts[s.name]).toBe('string');
		}
	});

	it('a screenshot file per screen and language', () => {
		expect(screenshotFile({ name: 'home', form: 'narrow' }, 'en')).toBe(
			'screenshots/home-narrow-en.png'
		);
	});

	it('the language switch points the link at its manifest, under any prefix', () => {
		const link = {
			href: '',
			getAttribute: () => link.href,
			setAttribute: (/** @type {string} */ _, /** @type {string} */ v) => (link.href = v)
		};
		const doc = /** @type {any} */ ({ querySelector: () => link });
		for (const prefix of ['./', '../../', '/ipfs/bafy/']) {
			link.href = `${prefix}manifest.webmanifest`;
			linkManifest('en', doc);
			expect(link.href).toBe(`${prefix}manifest.en.webmanifest`);
			linkManifest('de', doc);
			expect(link.href).toBe(`${prefix}manifest.webmanifest`);
		}
		linkManifest('en', /** @type {any} */ ({ querySelector: () => null }));
	});
});
