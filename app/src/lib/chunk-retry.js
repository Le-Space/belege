// A part of the app that does not arrive. The build splits the app
// into chunks, fetched when first needed; on a bad connection one such fetch
// fails, and without this the step that needed it (unlocking, say) fails with
// it. Every dynamic import in the app's own code goes through `retryLoad`
// (lib/import-retry.js, wired in by vite-import-retry.js).
//
// A browser keeps a module that failed to load as failed, for the life of the
// page: importing the same URL again fails at once, without a request
// (Chromium does; so does a failed <link rel="modulepreload">). So a second
// try asks for the module the error names under a new URL (`?retry=1`), and
// any later import of it takes that one, so there is one copy of the module.
// When what failed was one of its own imports, that cannot be undone in this
// page: the person is told to reload. When a new version was deployed and
// the chunk is gone, the page reloads once by itself.
//
// This file has no SvelteKit in it, so a unit test drives it in Node.

/** The waits before the second, third and fourth try, in ms. */
export const RETRY_DELAYS = /** @type {const} */ ([400, 1200, 3000]);

/** Where a reload for a new version is noted, so a second one does not follow. */
export const RELOAD_KEY = 'belege.chunk-reload';

/**
 * Whether an error is a chunk that did not arrive, as the browsers word it,
 * or a stylesheet Vite could not preload; not an error thrown by the module.
 *
 * @param {unknown} error
 */
export function isChunkLoadError(error) {
	if (!(error instanceof Error)) return false;
	return /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|Failed to fetch/i.test(
		error.message
	);
}

/**
 * The URL of the module an import error names (Chromium and Firefox name it;
 * Safari does not), or null.
 *
 * @param {unknown} error
 */
export function failedModuleUrl(error) {
	if (!(error instanceof Error)) return null;
	const m = /(https?:\/\/\S+?\.js(?:\?\S*)?)\s*$/.exec(error.message);
	return m ? m[1] : null;
}

/**
 * Another URL for a module, so the browser fetches it again: `?retry=n`.
 *
 * @param {string} url
 * @param {number} n
 */
export function retryUrl(url, n) {
	const u = new URL(url);
	u.searchParams.set('retry', String(n));
	return u.href;
}

/** @param {string} url the module's URL without our `retry` */
export function baseUrl(url) {
	const u = new URL(url);
	u.searchParams.delete('retry');
	return u.href;
}

/**
 * Imports of modules under a new URL, remembered: a module that arrived under
 * `?retry=2` is taken from there by every later import, never fetched a third
 * time as another copy.
 *
 * @param {(url: string) => Promise<any>} importUrl
 */
export function reimporter(importUrl) {
	/** @type {Map<string, string>} */
	const arrived = new Map();
	/** @type {Map<string, number>} */
	const tries = new Map();
	return {
		/** @param {string} url the URL that failed */
		known(url) {
			const good = arrived.get(baseUrl(url));
			return good && good !== url ? good : null;
		},
		/** @param {string} url the URL that failed */
		async load(url) {
			const base = baseUrl(url);
			const good = arrived.get(base);
			if (good && good !== url) return importUrl(good);
			const n = (tries.get(base) ?? 0) + 1;
			tries.set(base, n);
			const next = retryUrl(base, n);
			const module = await importUrl(next);
			arrived.set(base, next);
			return module;
		}
	};
}

/** @param {number} ms */
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Load a module, trying again after a chunk error: the module the error names
 * under a new URL (`again`), or, when it names none, the same load.
 *
 * @template T
 * @param {() => Promise<T>} load
 * @param {{
 *   delays?: readonly number[],
 *   sleep?: (ms: number) => Promise<unknown>,
 *   retryable?: (error: unknown) => boolean,
 *   again?: ReturnType<typeof reimporter> | null
 * }} [options]
 * @returns {Promise<T>}
 */
export async function withRetry(
	load,
	{ delays = RETRY_DELAYS, sleep = wait, retryable = isChunkLoadError, again = null } = {}
) {
	/** @type {() => Promise<T>} */
	let next = load;
	for (let attempt = 0; ; attempt += 1) {
		try {
			return await next();
		} catch (error) {
			if (attempt >= delays.length || !retryable(error)) throw error;
			const url = again ? failedModuleUrl(error) : null;
			next = url && again ? () => again.load(url) : load;
			// Taken from where it arrived before: no wait.
			if (!(url && again?.known(url))) await sleep(delays[attempt]);
		}
	}
}

/**
 * Reload once for a new version: false when this page, at this version, did
 * so already (the chunk is gone and a reload does not bring it back), so
 * there is no loop. The note holds the version only, nothing secret.
 *
 * @param {{ version: string, storage: Pick<Storage, 'getItem' | 'setItem'> | null, reload: () => void }} env
 */
export function reloadOnce({ version, storage, reload }) {
	try {
		if (!storage || storage.getItem(RELOAD_KEY) === version) return false;
		storage.setItem(RELOAD_KEY, version);
	} catch {
		return false;
	}
	reload();
	return true;
}

/** A chunk that did not arrive, said in plain words. */
export class ChunkLoadError extends Error {
	/**
	 * @param {string} message
	 * @param {{ cause?: unknown, replaced?: boolean }} [options]
	 */
	constructor(message, { cause, replaced = false } = {}) {
		super(message, { cause });
		this.name = 'ChunkLoadError';
		this.replaced = replaced;
	}
}

/**
 * Load a module the way the app does: tries again; when the tries are used
 * up, asks whether a new version replaced the chunk; then reloads once, or
 * throws a ChunkLoadError with the person's words.
 *
 * @template T
 * @param {() => Promise<T>} load
 * @param {{
 *   deployed: () => Promise<boolean>,
 *   reload: () => boolean,
 *   words: (key: 'offline' | 'replaced') => string,
 *   again?: ReturnType<typeof reimporter> | null,
 *   delays?: readonly number[],
 *   sleep?: (ms: number) => Promise<unknown>
 * }} env
 * @returns {Promise<T>}
 */
export async function retryLoad(load, { deployed, reload, words, again, delays, sleep }) {
	try {
		return await withRetry(load, { delays, sleep, again });
	} catch (error) {
		if (!isChunkLoadError(error)) throw error;
		const replaced = await deployed().catch(() => false);
		// The page goes; whoever waits on this module waits for nothing.
		if (replaced && reload()) return new Promise(() => {});
		throw new ChunkLoadError(words(replaced ? 'replaced' : 'offline'), {
			cause: error,
			replaced
		});
	}
}
