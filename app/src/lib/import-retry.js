// Every dynamic import in the app's own code, as the build rewrites it
// (vite-import-retry.js): `import('./x.js')` becomes
// `retryImport(() => import('./x.js'))`. What happens on a failed chunk is in
// lib/chunk-retry.js; here it meets SvelteKit: whether a new version is out
// is kit's own `updated.check()` (it fetches `_app/version.json`), the same
// check kit makes before it reloads for a route that is gone.
import { updated } from '$app/state';
import { version } from '$app/environment';
import { retryLoad, reloadOnce, isChunkLoadError, reimporter } from './chunk-retry.js';
import { t } from './i18n/index.js';

/** A module asked for again under a new URL; left alone by the build rewrite. */
const again = reimporter((url) => import(/* @vite-ignore */ url));

/** @type {Promise<boolean> | null} one check at a time, however many imports fail */
let checking = null;

function deployed() {
	checking ??= updated.check().finally(() => {
		checking = null;
	});
	return checking;
}

function reload() {
	/** @type {Storage | null} */
	let storage = null;
	try {
		storage = sessionStorage;
	} catch {
		// no session storage: no reload, the words instead
	}
	return reloadOnce({ version, storage, reload: () => location.reload() });
}

/**
 * @template T
 * @param {() => Promise<T>} load
 * @returns {Promise<T>}
 */
export function retryImport(load) {
	return retryLoad(load, { deployed, reload, again, words: (key) => t(`chunk.${key}`) });
}

/**
 * Vite's own signal for a chunk or stylesheet that failed (`vite:preloadError`),
 * for imports this file does not wrap (in libraries). The import still fails
 * where it was made; if a new version replaced the chunk, the page reloads
 * once rather than going on with half of the old one.
 *
 * @returns {() => void} stop listening
 */
export function reloadOnReplacedChunks() {
	/** @param {Event & { payload?: unknown }} event */
	const onError = (event) => {
		if (!isChunkLoadError(event.payload)) return;
		deployed()
			.then((replaced) => replaced && reload())
			.catch(() => {});
	};
	window.addEventListener('vite:preloadError', onError);
	return () => window.removeEventListener('vite:preloadError', onError);
}
