// Every dynamic import in the app's own code and in the workspace packages
// goes through lib/import-retry.js: a chunk that does not arrive on a
// bad connection is fetched again, and one a new version replaced reloads the
// page once, instead of failing the step that needed it.
//
// A build-time rewrite, so the hundreds of `await import(...)` in the app stay
// as they are and a new one is covered without anyone remembering to:
// `import(x)` becomes `__belegeRetryImport(() => import(x))`. Vite then wraps
// the inner `import(x)` in its preload helper as before. Only the client
// build: the server build (prerendering the fallback page) and the unit tests
// load modules from disk.
import { fileURLToPath } from 'node:url';

const HELPER = fileURLToPath(new URL('./src/lib/import-retry.js', import.meta.url));
const REPO = fileURLToPath(new URL('..', import.meta.url));
const NAME = '__belegeRetryImport';

/**
 * Whether a module is ours: the app's or a workspace package's source, not a
 * library, not the helper itself.
 *
 * @param {string} id
 */
export function isOwnModule(id) {
	const path = id.split('?')[0];
	if (!path.startsWith(REPO) || path.includes('/node_modules/') || path === HELPER) return false;
	if (path.includes('/.svelte-kit/')) return false;
	return /\.(js|svelte)$/.test(path);
}

/**
 * The start and end of every `import(...)` in a module's syntax tree.
 *
 * @param {any} node
 * @param {Array<{ start: number, end: number }>} [found]
 */
export function dynamicImports(node, found = []) {
	if (!node || typeof node !== 'object') return found;
	if (Array.isArray(node)) {
		for (const child of node) dynamicImports(child, found);
		return found;
	}
	if (node.type === 'ImportExpression') found.push({ start: node.start, end: node.end });
	for (const key of Object.keys(node)) {
		if (key === 'type' || key === 'start' || key === 'end' || key === 'loc') continue;
		const value = node[key];
		if (value && typeof value === 'object') dynamicImports(value, found);
	}
	return found;
}

/**
 * The module with each `import(...)` wrapped, or null when it has none.
 *
 * @param {string} code
 * @param {Array<{ start: number, end: number }>} imports
 */
export function wrapImports(code, imports) {
	if (imports.length === 0) return null;
	let out = code;
	// From the end, so earlier offsets stay right; nested imports (an import
	// in an import's argument) do not occur in this code.
	for (const { start, end } of [...imports].sort((a, b) => b.start - a.start)) {
		out = `${out.slice(0, start)}${NAME}(() => ${out.slice(start, end)})${out.slice(end)}`;
	}
	return `import { retryImport as ${NAME} } from ${JSON.stringify(HELPER)};\n${out}`;
}

/** @returns {import('vite').Plugin} */
export function importRetry() {
	return {
		name: 'belege:import-retry',
		apply: 'build',
		transform(code, id, options) {
			const server = options?.ssr || this.environment?.config.consumer === 'server';
			if (server || !isOwnModule(id) || !code.includes('import(')) return null;
			const wrapped = wrapImports(code, dynamicImports(this.parse(code)));
			return wrapped === null ? null : { code: wrapped, map: null };
		}
	};
}
