import { describe, expect, it, vi } from 'vitest';
import { parseAst } from 'vite';
import {
	ChunkLoadError,
	RELOAD_KEY,
	baseUrl,
	failedModuleUrl,
	isChunkLoadError,
	reimporter,
	retryUrl,
	reloadOnce,
	retryLoad,
	withRetry
} from './chunk-retry.js';
import { dynamicImports, isOwnModule, wrapImports } from '../../vite-import-retry.js';

const chromeError = () =>
	new TypeError(
		'Failed to fetch dynamically imported module: https://example.com/_app/immutable/chunks/X.js'
	);
/** @param {number} [ms] */
const noSleep = (ms) => Promise.resolve(ms);

/**
 * A load that fails `times` times with `error`, then gives `value`.
 *
 * @param {number} times
 * @param {() => Error} [error]
 */
function flaky(times, error = chromeError, value = { ok: true }) {
	let calls = 0;
	const load = vi.fn(async () => {
		calls += 1;
		if (calls <= times) throw error();
		return value;
	});
	return load;
}

function memoryStorage() {
	/** @type {Map<string, string>} */
	const map = new Map();
	return {
		/** @param {string} k */
		getItem: (k) => map.get(k) ?? null,
		/** @param {string} k @param {string} v */
		setItem: (k, v) => {
			map.set(k, String(v));
		},
		map
	};
}

describe('isChunkLoadError', () => {
	it('knows how Chromium, Firefox, Safari and Vite word a chunk that did not arrive', () => {
		expect(isChunkLoadError(chromeError())).toBe(true);
		expect(
			isChunkLoadError(new TypeError('error loading dynamically imported module: https://x/y.js'))
		).toBe(true);
		expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true);
		expect(isChunkLoadError(new Error('Unable to preload CSS for /_app/a.css'))).toBe(true);
	});
	it('leaves an error the module threw alone', () => {
		expect(isChunkLoadError(new Error('PRF not supported'))).toBe(false);
		expect(isChunkLoadError('Failed to fetch dynamically imported module')).toBe(false);
	});
});

describe('withRetry', () => {
	it('tries again after a chunk error and gives the module', async () => {
		const load = flaky(2);
		const sleep = vi.fn(/** @param {number} ms */ (ms) => noSleep(ms));
		await expect(withRetry(load, { delays: [10, 20, 30], sleep })).resolves.toEqual({ ok: true });
		expect(load).toHaveBeenCalledTimes(3);
		expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([10, 20]);
	});
	it('gives up after the last wait', async () => {
		const load = flaky(10);
		await expect(withRetry(load, { delays: [1, 1], sleep: noSleep })).rejects.toThrow(
			/dynamically imported module/
		);
		expect(load).toHaveBeenCalledTimes(3);
	});
	it('does not try again for an error that is not a chunk error', async () => {
		const load = flaky(1, () => new Error('broken module'));
		await expect(withRetry(load, { sleep: noSleep })).rejects.toThrow('broken module');
		expect(load).toHaveBeenCalledTimes(1);
	});
});

describe('a module asked for again under a new URL', () => {
	const url = 'https://example.com/_app/immutable/chunks/X.js';

	it('reads the URL the error names (Chromium, Firefox); Safari names none', () => {
		expect(failedModuleUrl(chromeError())).toBe(url);
		expect(
			failedModuleUrl(new TypeError(`error loading dynamically imported module: ${url}?retry=1`))
		).toBe(`${url}?retry=1`);
		expect(failedModuleUrl(new TypeError('Importing a module script failed.'))).toBeNull();
	});

	it('numbers the tries and takes ours off again', () => {
		expect(retryUrl(url, 2)).toBe(`${url}?retry=2`);
		expect(retryUrl(`${url}?retry=1`, 2)).toBe(`${url}?retry=2`);
		expect(baseUrl(`${url}?retry=3`)).toBe(url);
	});

	it('a module that arrived under a new URL is taken from there afterwards: one copy', async () => {
		/** @type {string[]} */
		const asked = [];
		const again = reimporter(async (u) => {
			asked.push(u);
			if (u.endsWith('retry=1'))
				throw new TypeError(`Failed to fetch dynamically imported module: ${u}`);
			return { from: u };
		});
		await expect(again.load(url)).rejects.toThrow();
		expect(again.known(url)).toBeNull();
		expect(await again.load(`${url}?retry=1`)).toEqual({ from: `${url}?retry=2` });
		// Another import of the same module, failing at the old URL.
		expect(again.known(url)).toBe(`${url}?retry=2`);
		expect(await again.load(url)).toEqual({ from: `${url}?retry=2` });
		expect(asked).toEqual([`${url}?retry=1`, `${url}?retry=2`, `${url}?retry=2`]);
	});

	it('withRetry asks for the named module again instead of repeating the load', async () => {
		const load = vi.fn(async () => {
			throw chromeError();
		});
		const again = reimporter(async (u) => ({ from: u }));
		const sleep = vi.fn(noSleep);
		expect(await withRetry(load, { again, sleep, delays: [5, 5] })).toEqual({
			from: `${url}?retry=1`
		});
		expect(load).toHaveBeenCalledTimes(1);
		expect(sleep).toHaveBeenCalledTimes(1);
		// Later, the same module from a load that fails at once: taken without a wait.
		sleep.mockClear();
		expect(await withRetry(load, { again, sleep, delays: [5, 5] })).toEqual({
			from: `${url}?retry=1`
		});
		expect(sleep).not.toHaveBeenCalled();
	});
});

describe('reloadOnce', () => {
	it('reloads once per version and notes only the version', () => {
		const storage = memoryStorage();
		const reload = vi.fn();
		expect(reloadOnce({ version: '111', storage, reload })).toBe(true);
		expect(reloadOnce({ version: '111', storage, reload })).toBe(false);
		expect(reload).toHaveBeenCalledTimes(1);
		expect([...storage.map]).toEqual([[RELOAD_KEY, '111']]);
		// The reloaded page is a newer version: a later deploy may reload it again.
		expect(reloadOnce({ version: '222', storage, reload })).toBe(true);
	});
	it('does not reload without session storage', () => {
		const reload = vi.fn();
		expect(reloadOnce({ version: '1', storage: null, reload })).toBe(false);
		const broken = {
			getItem: () => {
				throw new Error('denied');
			},
			setItem: () => {}
		};
		expect(reloadOnce({ version: '1', storage: broken, reload })).toBe(false);
		expect(reload).not.toHaveBeenCalled();
	});
});

describe('retryLoad', () => {
	const words = /** @param {string} key */ (key) => `words:${key}`;

	it('a flaky connection: the module after a retry, no version check', async () => {
		const deployed = vi.fn(async () => true);
		const reload = vi.fn(() => true);
		const module = await retryLoad(flaky(1), { deployed, reload, words, sleep: noSleep });
		expect(module).toEqual({ ok: true });
		expect(deployed).not.toHaveBeenCalled();
		expect(reload).not.toHaveBeenCalled();
	});

	it('a chunk a new version replaced: one reload, and the caller waits', async () => {
		const reload = vi.fn(() => true);
		const pending = retryLoad(flaky(10), {
			deployed: async () => true,
			reload,
			words,
			sleep: noSleep
		});
		const settled = await Promise.race([
			pending.then(
				() => 'resolved',
				() => 'rejected'
			),
			new Promise((r) => setTimeout(() => r('waiting'), 50))
		]);
		expect(settled).toBe('waiting');
		expect(reload).toHaveBeenCalledTimes(1);
	});

	it('replaced, but reloaded already: the words, no loop', async () => {
		const error = await retryLoad(flaky(10), {
			deployed: async () => true,
			reload: () => false,
			words,
			sleep: noSleep
		}).catch((e) => e);
		expect(error).toBeInstanceOf(ChunkLoadError);
		expect(error.message).toBe('words:replaced');
		expect(error.replaced).toBe(true);
		expect(error.cause).toBeInstanceOf(TypeError);
	});

	it('still gone, same version (or the check failed): says to check the connection', async () => {
		for (const deployed of [async () => false, async () => Promise.reject(new Error('offline'))]) {
			const reload = vi.fn(() => true);
			const error = await retryLoad(flaky(10), { deployed, reload, words, sleep: noSleep }).catch(
				(e) => e
			);
			expect(error.message).toBe('words:offline');
			expect(reload).not.toHaveBeenCalled();
		}
	});

	it('an error the module threw passes through unchanged', async () => {
		const boom = new Error('boom');
		const deployed = vi.fn(async () => true);
		await expect(
			retryLoad(
				async () => {
					throw boom;
				},
				{ deployed, reload: () => true, words, sleep: noSleep }
			)
		).rejects.toBe(boom);
		expect(deployed).not.toHaveBeenCalled();
	});
});

describe('the build rewrite (vite-import-retry.js)', () => {
	it('wraps every dynamic import, static ones untouched', () => {
		const code = [
			"import { a } from './a.js';",
			"const { b } = await import('./b.js');",
			"const [c, d] = await Promise.all([import('./c.js'), import(`./${name}.js`)]);"
		].join('\n');
		const out = /** @type {string} */ (wrapImports(code, dynamicImports(parseAst(code))));
		expect(out).toContain("import { a } from './a.js';");
		expect(out).toContain("await __belegeRetryImport(() => import('./b.js'))");
		expect(out).toContain(
			"[__belegeRetryImport(() => import('./c.js')), __belegeRetryImport(() => import(`./${name}.js`))]"
		);
		expect(out.split('\n')[0]).toMatch(
			/^import \{ retryImport as __belegeRetryImport \} from ".*import-retry\.js";$/
		);
		// Still valid code.
		expect(() => parseAst(out)).not.toThrow();
	});
	it('leaves a module without dynamic imports alone', () => {
		const code = "import x from './x.js'; export const y = x;";
		expect(wrapImports(code, dynamicImports(parseAst(code)))).toBeNull();
	});
	it('only the app and the workspace packages, not libraries or the helper', () => {
		const root = new URL('../../../', import.meta.url).pathname;
		expect(isOwnModule(`${root}app/src/lib/node.js`)).toBe(true);
		expect(isOwnModule(`${root}app/src/lib/PasskeyOnboarding.svelte?svelte&type=script`)).toBe(
			true
		);
		expect(isOwnModule(`${root}packages/ledger/src/index.js`)).toBe(true);
		expect(isOwnModule(`${root}node_modules/.pnpm/x/node_modules/x/index.js`)).toBe(false);
		expect(isOwnModule(`${root}app/src/lib/import-retry.js`)).toBe(false);
		expect(isOwnModule('/somewhere/else/x.js')).toBe(false);
	});
});
