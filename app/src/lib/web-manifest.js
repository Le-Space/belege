// The web app manifest (issue #1061, after NiKrause/deContact): what a
// browser shows when it offers to install Belege, and what the installed app
// is. One per language, written at build time from the catalogues by the
// prerendered routes src/routes/manifest.webmanifest (German) and
// manifest.en.webmanifest (English); app.html links the German one, and the
// language switch points the link at the other (i18n/index.js).
//
// Both lie at the app's root, beside each other, so every path in them is the
// same and relative: the build installs from belege.le-space.de, a subdomain
// gateway or under a path. `id`, `start_url` and `scope` are as they were
// before #1061 ('./'), so an installed app stays the same app in either
// language.
//
// - screenshots: made from the sample books by e2e-video/screens.spec.js
//   (pnpm screens), narrow for phones and wide for desktops, one set per
//   language: Chrome shows them in its larger install dialog. Never in the
//   service worker's cache (lib/pwa/cache-rules.js).
// - shortcuts: a long press on the installed icon opens these pages. Each is
//   a route of the app; the books unlock first, as at every start.
import de from './i18n/de.js';
import en from './i18n/en.js';

/** @typedef {'de' | 'en'} Lang */

const CATALOGUES = /** @type {const} */ ({ de, en });

/** Each language's manifest, below the app's root. */
export const MANIFEST_FILES = /** @type {const} */ ({
	de: 'manifest.webmanifest',
	en: 'manifest.en.webmanifest'
});

/** The size of a screenshot of each form factor: a common phone, and a laptop. */
export const SCREENSHOT_SIZES = /** @type {const} */ ({
	narrow: { width: 412, height: 915 },
	wide: { width: 1280, height: 800 }
});

/**
 * The screenshots, in the order a browser shows them. `name` is the key of
 * its label in the catalogue (`pwa.manifest.screens`) and part of its file.
 * @type {ReadonlyArray<{ name: 'home' | 'payments' | 'crypto' | 'export', form: 'narrow' | 'wide' }>}
 */
export const SCREENSHOTS = [
	{ name: 'home', form: 'narrow' },
	{ name: 'payments', form: 'narrow' },
	{ name: 'crypto', form: 'narrow' },
	{ name: 'export', form: 'narrow' },
	{ name: 'payments', form: 'wide' },
	{ name: 'export', form: 'wide' }
];

/**
 * The shortcuts: the key of its name in the catalogue
 * (`pwa.manifest.shortcuts`) and the route it opens.
 */
export const SHORTCUTS = /** @type {const} */ ([
	{ name: 'receipts', url: './belege' },
	{ name: 'questions', url: './rueckfragen' },
	{ name: 'export', url: './export' }
]);

/**
 * A screenshot's file, below static/ and the app's root.
 * @param {{ name: string, form: string }} shot
 * @param {Lang} lang
 */
export const screenshotFile = ({ name, form }, lang) => `screenshots/${name}-${form}-${lang}.png`;

const ICON = { src: './icons/icon-192.png', sizes: '192x192', type: 'image/png' };

/**
 * The manifest of one language.
 * @param {Lang} lang
 */
export function webManifest(lang) {
	const texts = /** @type {any} */ (CATALOGUES[lang]);
	return {
		name: texts.app.name,
		short_name: texts.app.product,
		description: texts.social.description,
		lang,
		dir: 'ltr',
		id: './',
		start_url: './',
		scope: './',
		display: 'standalone',
		background_color: '#0B0E15',
		theme_color: '#0B0E15',
		categories: ['finance', 'business', 'productivity'],
		icons: [
			{ ...ICON, purpose: 'any' },
			{ src: './icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
			{
				src: './icons/maskable-512.png',
				sizes: '512x512',
				type: 'image/png',
				purpose: 'maskable'
			}
		],
		shortcuts: SHORTCUTS.map(({ name, url }) => ({
			name: texts.pwa.manifest.shortcuts[name],
			url,
			icons: [ICON]
		})),
		screenshots: SCREENSHOTS.map((shot) => {
			const { width, height } = SCREENSHOT_SIZES[shot.form];
			return {
				src: `./${screenshotFile(shot, lang)}`,
				sizes: `${width}x${height}`,
				type: 'image/png',
				form_factor: shot.form,
				label: texts.pwa.manifest.screens[shot.name]
			};
		})
	};
}

/**
 * The manifest file of a language, served as the browser expects it.
 * @param {Lang} lang
 */
export const manifestResponse = (lang) =>
	new Response(`${JSON.stringify(webManifest(lang), null, '\t')}\n`, {
		headers: { 'content-type': 'application/manifest+json' }
	});

/**
 * Point the page's manifest link at a language's manifest, beside the one it
 * names now (relative, so it works under any prefix). Chrome reads the link
 * again when it changes.
 * @param {Lang} lang
 * @param {Document} [doc]
 */
export function linkManifest(lang, doc = globalThis.document) {
	const link = doc?.querySelector('link[rel="manifest"]');
	if (!link) return;
	const current = link.getAttribute('href') ?? '';
	const next = current.replace(/[^/]*$/, MANIFEST_FILES[lang]);
	if (next !== current) link.setAttribute('href', next);
}
