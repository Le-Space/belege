/// <reference types="vitest/config" />
// Ported from Le-Space/simple-todo apps/invoice01 (vite.config.js and
// svelte.config.js) at 56647d5. Changed: the build stamp is the last commit
// touching the app (not a chapter's), no version defines; unit tests run in
// Node rather than in a browser, because the store test drives a real OrbitDB
// and Helia there; no shared brand assets folder; an SPA fallback page,
// because every route renders in the browser only (the data lives in
// IndexedDB). SvelteKit 3 reads its configuration from the plugin here.
import adapter from '@sveltejs/adapter-static';
import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
// vitest 4 types the `test` block only through its own defineConfig (a superset of Vite's).
import { defineConfig } from 'vitest/config';
import { nodePolyfills } from 'vite-plugin-node-polyfills';
import { importRetry } from './vite-import-retry.js';

import { cspDirectives } from './csp.js';

const isVitest = Boolean(process.env.VITEST);

/**
 * The commit the footer names, and that commit's instant — never the build
 * clock (Le-Space time and date convention), so a rebuild of one commit gives
 * the same bytes. The last commit that touched the app or what it is built
 * with; a change to the bridge alone does not restamp it. Without git, two
 * empty strings, and the footer leaves the stamp out.
 */
function lastAppCommit() {
	try {
		const cwd = fileURLToPath(new URL('.', import.meta.url));
		const out = execFileSync(
			'git',
			['log', '-1', '--format=%H%n%cI', '--', '.', '../package.json', '../pnpm-lock.yaml'],
			{ cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
		).trim();
		const [commit = '', date = ''] = out.split('\n');
		return commit && date ? { commit, date } : { commit: '', date: '' };
	} catch {
		return { commit: '', date: '' };
	}
}

const built = lastAppCommit();

/**
 * The build's name for SvelteKit: `_app/version.json` and the service worker's
 * cache. The commit checked out, not SvelteKit's default, the build clock: so
 * anybody can build a release again and get the same files, and with them the
 * same CID (docs/deploy.md). Not `built.commit`: a change to `packages/` alone
 * makes other files too, and they need another cache. With uncommitted changes,
 * or without git, the clock: no commit names those files.
 */
function buildName() {
	try {
		const git = (/** @type {string[]} */ ...args) =>
			execFileSync('git', args, {
				cwd: fileURLToPath(new URL('.', import.meta.url)),
				encoding: 'utf8',
				stdio: ['ignore', 'pipe', 'ignore']
			}).trim();
		if (!git('status', '--porcelain')) return git('rev-parse', 'HEAD');
	} catch {
		// no git here: the clock
	}
	return Date.now().toString();
}

const generated = fileURLToPath(
	new URL('./.svelte-kit/generated/build/client-optimized/', import.meta.url)
);
/**
 * The root layout's node: every route loads it, and with it everything it
 * imports statically (the session, the store, libp2p, OrbitDB, the catalogue).
 */
const rootLayoutNode = `${generated}nodes/0.js`;
/** SvelteKit's client: `entry.js` sets the payload, then imports `client-entry.js`. */
const kitEntry = /[\\/]@sveltejs[\\/]kit[\\/]src[\\/]runtime[\\/]client[\\/](client-)?entry\.js$/;

/**
 * One chunk for what every page loads before it shows anything: the root
 * layout's static imports. Rolldown (Vite 8) cuts that graph by which route
 * shares which module, into ~180 small chunks, and SvelteKit 3 preloads them
 * all on the first page; the IPFS gateway answered that burst with HTTP 429
 * and a fresh browser did not boot. Rollup (Vite 7) made ~100 of them, behind
 * ten preloads. As one chunk the start page asks for about twenty files.
 * What is imported lazily stays lazy: only static imports are followed, and
 * nothing in it is not loaded on every route anyway.
 *
 * SvelteKit's own start keeps its order, in two chunks before "boot": what
 * `entry.js` imports (the payload), and what `client-entry.js` and the app's
 * manifest import (the runtime, Svelte). `entry.js` sets the payload before it
 * imports `client-entry.js`, and `$app/paths` reads the base path from it when
 * it runs; in a chunk `entry.js` imports, it would run first and miss an IPFS
 * gateway's /ipfs/<cid>/ (e2e/shared-origin.spec.js). And the app's modules
 * run when the root layout loads, as they did, not when the runtime does.
 * Higher priority first: a module a group takes is no other group's.
 *
 * `scripts/check-chunk-count.mjs` fails the build's check when this regresses.
 * @returns {import('vite').Rolldown.CodeSplittingGroup[]}
 */
function bootChunks() {
	/** @type {{ start?: string, client?: string }} */
	const kit = {};
	/** @type {{ start: Set<string>, runtime: Set<string>, boot: Set<string> } | null} */
	let sets = null;
	/**
	 * @param {import('vite').Rolldown.ChunkingContext} ctx
	 * @param {string[]} from
	 * @param {Set<string>} [not] taken already: neither followed nor kept
	 */
	const reachable = (ctx, from, not = new Set()) => {
		const seen = new Set();
		const todo = [...from];
		while (todo.length) {
			const id = /** @type {string} */ (todo.pop());
			if (seen.has(id) || not.has(id)) continue;
			seen.add(id);
			todo.push(...(ctx.getModuleInfo(id)?.importedIds ?? []));
		}
		return seen;
	};
	/** @param {import('vite').Rolldown.ChunkingContext} ctx */
	const setsOf = (ctx) => {
		if (sets) return sets;
		const root = ctx.getModuleInfo(rootLayoutNode);
		if (!root) throw new Error(`boot chunk: no root layout node at ${rootLayoutNode}`);
		if (!kit.start || !kit.client)
			throw new Error("boot chunk: SvelteKit's client entry not found");
		const entries = new Set([kit.start, kit.client, `${generated}app.js`]);
		const start = reachable(ctx, [kit.start]);
		const runtime = reachable(ctx, [kit.client, `${generated}app.js`], start);
		for (const entry of entries) {
			start.delete(entry);
			runtime.delete(entry);
		}
		const taken = new Set([...entries, ...start, ...runtime]);
		sets = { start, runtime, boot: reachable(ctx, root.importedIds, taken) };
		return sets;
	};
	return [
		{
			// Rolldown asks `test` about every module before it names the first.
			test(id) {
				const m = kitEntry.exec(id);
				if (m) kit[m[1] ? 'client' : 'start'] = id;
				return true;
			},
			name: (id, ctx) => (setsOf(ctx).start.has(id) ? 'kit-start' : null),
			priority: 3
		},
		{ name: (id, ctx) => (setsOf(ctx).runtime.has(id) ? 'kit-runtime' : null), priority: 2 },
		{ name: (id, ctx) => (setsOf(ctx).boot.has(id) ? 'boot' : null), priority: 1 }
	];
}

/**
 * The release this build is: `v0.2.0` on a release tag, `v0.2.0+3` three
 * commits after it (git describe), else the version in package.json (a
 * checkout without tags, e.g. a shallow CI clone of a tag, where that version
 * is the release's). The release workflow writes the version before tagging.
 */
function releaseName() {
	const cwd = fileURLToPath(new URL('.', import.meta.url));
	const version = JSON.parse(
		readFileSync(fileURLToPath(new URL('./package.json', import.meta.url)), 'utf8')
	).version;
	try {
		const described = execFileSync('git', ['describe', '--tags', '--match', 'v[0-9]*'], {
			cwd,
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'ignore']
		}).trim();
		const m = /^(v\d+\.\d+\.\d+)(?:-(\d+)-g[0-9a-f]+)?$/.exec(described);
		if (m) return m[2] ? `${m[1]}+${m[2]}` : m[1];
	} catch {
		// no tags here: the package version
	}
	return typeof version === 'string' && version ? `v${version}` : '';
}

export default defineConfig({
	test: {
		include: ['src/**/*.spec.js'],
		environment: 'node',
		testTimeout: 30_000
	},
	define: {
		__BUILD_COMMIT__: JSON.stringify(built.commit),
		__BUILD_DATE__: JSON.stringify(built.date),
		__BUILD_RELEASE__: JSON.stringify(releaseName())
	},
	environments: {
		// SvelteKit sets the client's code splitting there; Vite adds this group to its own.
		client: { build: { rolldownOptions: { output: { codeSplitting: { groups: bootChunks() } } } } }
	},
	plugins: [
		tailwindcss(),
		sveltekit({
			adapter: adapter({ fallback: '200.html' }),
			// A component's class from its styles. Svelte's default takes the file's
			// path, which for a component of a package is this computer's own folder:
			// the same commit built elsewhere gave other files.
			compilerOptions: { cssHash: ({ css, hash }) => `svelte-${hash(css)}` },
			// Registered by lib/pwa/pwa.svelte.js, so a new version waits for "Neu laden" (issue #141).
			serviceWorker: { register: false },
			// SvelteKit 3 asks the server for a new version every hour by default.
			// The network is off until the person switches it on; the service
			// worker tells of a new version instead.
			version: { name: buildName(), pollInterval: 0 },
			// The Content-Security-Policy of every page, as a meta tag with the hash
			// of SvelteKit's start script (csp.js, #535).
			csp: {
				mode: 'hash',
				directives: /** @type {any} */ (cspDirectives({ e2e: process.env.VITE_E2E === 'true' }))
			}
		}),
		// A chunk that does not arrive is fetched again.
		importRetry(),
		// libp2p, Helia and the identity provider still reach for Node's
		// `Buffer`, `process` and friends in a browser. Node has them already.
		...(isVitest
			? []
			: [
					nodePolyfills(
						/** @type {any} */ ({
							include: ['buffer', 'process', 'events', 'util', 'crypto', 'stream'],
							globals: { Buffer: true, global: true, process: true },
							protocolImports: true
						})
					)
				])
	]
});
