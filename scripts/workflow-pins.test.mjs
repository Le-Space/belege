// node --test scripts/workflow-pins.test.mjs – runs in bridge.yml, which every
// change to a workflow starts (scripts/ci-changes.mjs).
//
// The deploy chain (#534, audit plan #209): whoever can change what a workflow
// runs can change what belege.le-space.de serves. So
//   - every action is named by a commit, with its version beside it – a tag
//     can be moved to other code, a commit cannot;
//   - nothing a workflow installs comes from outside a lockfile;
//   - a deploy takes a release tag and nothing else;
//   - what a release published is signed by a job that builds nothing, checks
//     nothing out and holds no key.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const DIR = fileURLToPath(new URL('../.github/workflows', import.meta.url));
const workflows = readdirSync(DIR)
	.filter((name) => /\.ya?ml$/.test(name))
	.map((name) => ({ name, text: readFileSync(join(DIR, name), 'utf8') }));
/** A workflow's lines without its comments. @param {string} text */
const code = (text) =>
	text
		.split('\n')
		.map((line, i) => ({ line, number: i + 1 }))
		.filter(({ line }) => !/^\s*#/.test(line));

test('there are workflows to check', () => {
	assert.ok(workflows.some((w) => w.name === 'deploy.yml'));
});

test('every action is pinned to a commit, with its version as a comment', () => {
	/** @type {string[]} */
	const loose = [];
	for (const { name, text } of workflows) {
		for (const { line, number } of code(text)) {
			const uses = /^\s*(?:-\s*)?uses:\s*(\S+)(.*)$/.exec(line);
			if (!uses) continue;
			const [, what, rest] = uses;
			// A workflow or action of this repository: the same commit as the caller.
			if (what.startsWith('./')) continue;
			if (!/@[0-9a-f]{40}$/.test(what) || !/^\s+#\s*\S/.test(rest)) {
				loose.push(`${name}:${number}: ${line.trim()}`);
			}
		}
	}
	assert.deepEqual(loose, []);
});

/**
 * Installs that take whatever the registry serves under a name today, outside
 * the deploy chain of the site: named here so that a new one fails this test.
 * Each is to move into a lockfile too.
 */
const OTHER_CHAINS = [
	// The attest relay inside the bridge image, built from a pinned commit of relay-button.
	/^bridge-image\.yml: npm install --no-package-lock /,
	// The attestation check of a try-out VM: two pinned versions, no lockfile.
	/^bridge-try\.yml: .*npm install .*@le-space\/attest-wasm@[\d.]+ ethers@[\d.]+\)$/,
	// The npm that publishes the packages with provenance: a pinned version.
	/^packages-publish\.yml: run: npm install --global npm@[\d.]+$/
];

test('nothing is installed from outside a lockfile', () => {
	/** @type {string[]} */
	const found = [];
	for (const { name, text } of workflows) {
		for (const { line } of code(text)) {
			// `npm install`, `npx <package>`, `pnpm add`, `pnpm dlx`, a `pnpm install`
			// that may change the lockfile: each fetches what a name resolves to today.
			const fetches =
				/\bnpm\s+(install|i|add)\b/.test(line) ||
				/\b(npx|pnpm\s+dlx|pnpm\s+add|yarn\s+add|yarn\s+dlx)\s/.test(line) ||
				(/\bpnpm\s+install\b/.test(line) && !/--frozen-lockfile/.test(line));
			if (fetches) found.push(`${name}: ${line.trim()}`);
		}
	}
	const unknown = found.filter((line) => !OTHER_CHAINS.some((known) => known.test(line)));
	assert.deepEqual(unknown, []);
	// The list is not longer than what is there: an entry that no longer matches goes.
	for (const known of OTHER_CHAINS)
		assert.ok(
			found.some((line) => known.test(line)),
			String(known)
		);
	// The site's own chain has none at all.
	assert.deepEqual(
		found.filter((line) => /^(deploy|release|ci|unit|e2e|bridge|packages)\.yml:/.test(line)),
		[]
	);
});

const deploy = String(workflows.find((w) => w.name === 'deploy.yml')?.text);

test('the deploy tool comes from its own lockfile, pinned to one version', () => {
	const root = fileURLToPath(new URL('..', import.meta.url));
	const pkg = JSON.parse(readFileSync(join(root, 'deploy/package.json'), 'utf8'));
	assert.match(pkg.dependencies['@le-space/node'], /^\d+\.\d+\.\d+$/);
	const lock = readFileSync(join(root, 'deploy/pnpm-lock.yaml'), 'utf8');
	assert.ok(lock.includes(`'@le-space/node@${pkg.dependencies['@le-space/node']}`));
	// As in the workspace (pnpm-workspace.yaml): @libp2p/webrtc needs
	// react-native-webrtc only under React Native, and its peer would put
	// react-native, Babel and Metro into the job that holds the key.
	assert.equal(pkg.pnpm?.overrides?.['react-native-webrtc'], '-');
	assert.doesNotMatch(lock, /^ {2}'?(react-native|metro|@babel\/core)[\w-]*@\d/m);
	// The job that holds the key installs it frozen, apart from the workspace, without scripts.
	const installs = deploy.match(
		/working-directory: deploy\n\s+run: pnpm install --frozen-lockfile --ignore-workspace --ignore-scripts/g
	);
	assert.equal(installs?.length, 1);
	assert.ok(!deploy.includes('/tmp/le-space-deployer'));
});

/** A job's body in deploy.yml. @param {string} job */
const jobBody = (job) =>
	new RegExp(`\\n  ${job}:\\n([\\s\\S]*?)(?=\\n  [a-z-]+:\\n|$)`).exec(deploy)?.[1] ?? '';

test('one job holds the key, in the environment `production`, after the tag was checked: one approval per release', () => {
	const body = jobBody('publish');
	assert.match(body, /\n    environment: production\n/);
	assert.match(body, /(^|\n)    needs: \[tag, /);
	assert.match(body, /ref: refs\/tags\/\$\{\{ needs\.tag\.outputs\.tag \}\}/);
	// It publishes and moves the domain: both steps with the key are in it.
	assert.equal(body.match(/ALEPH_PRIVATE_KEY: \$\{\{ secrets\.ALEPH_PRIVATE_KEY \}\}/g)?.length, 2);
	assert.match(body, /ALEPH_VM_MODE: site-publish/);
	assert.match(body, /ALEPH_VM_MODE: site-domain-link/);
	// Its token stays read-only: what it installs and builds cannot write to the repository.
	assert.ok(!/contents: write/.test(body));
	// No other job runs in the environment, so GitHub asks once.
	assert.equal(deploy.match(/\n    environment: production\n/g)?.length, 1);
	// The job that writes the CID onto the release holds no key and builds nothing.
	const note = jobBody('note-release');
	assert.match(note, /contents: write/);
	assert.ok(!note.includes('ALEPH_PRIVATE_KEY'));
	assert.ok(!note.includes('pnpm install'));
	assert.match(note, /persist-credentials: false/);
	// Nothing else is checked out: not a branch, not what a caller passes as it is.
	assert.ok(!/ref: \$\{\{ (inputs\.ref|github\.ref)/.test(deploy));
	// The key is named in that job only (and once where a caller hands it in).
	assert.equal(deploy.match(/secrets\.ALEPH_PRIVATE_KEY/g)?.length, 2);
});

/** The shell of the step that decides which tag is deployed, run with an event's values. */
function whichTag(/** @type {Record<string, string>} */ env) {
	const script = /- name: Which tag\n[\s\S]*?run: \|\n([\s\S]*?)\n      - uses:/.exec(deploy)?.[1];
	assert.ok(script, 'the step is there');
	const out = join(mkdtempSync(join(tmpdir(), 'belege-deploy-tag-')), 'output');
	writeFileSync(out, '');
	const run = spawnSync('bash', ['-c', script.replace(/^ {10}/gm, '')], {
		env: {
			PATH: process.env.PATH ?? '',
			GITHUB_OUTPUT: out,
			GIVEN: '',
			RELEASED: '',
			REF: '',
			...env
		},
		encoding: 'utf8'
	});
	return { status: run.status, output: readFileSync(out, 'utf8').trim(), said: run.stdout };
}

test('a deploy takes a release tag and nothing else', () => {
	// A published release; release.yml's call, whose event is whatever started
	// release.yml (a run by hand, on main); a run of deploy.yml by hand from a tag.
	assert.deepEqual(whichTag({ EVENT: 'release', RELEASED: 'v1.2.3' }).output, 'tag=v1.2.3');
	assert.deepEqual(
		whichTag({ EVENT: 'workflow_dispatch', GIVEN: 'v0.43.0', REF: 'refs/heads/main' }).output,
		'tag=v0.43.0'
	);
	assert.deepEqual(
		whichTag({ EVENT: 'workflow_dispatch', REF: 'refs/tags/v0.43.0' }).output,
		'tag=v0.43.0'
	);
	// By hand from a branch; a branch, a commit or anything with more in it handed in.
	for (const env of [
		{ EVENT: 'workflow_dispatch', REF: 'refs/heads/main' },
		{ EVENT: 'workflow_dispatch', REF: 'refs/heads/v1.2.3' },
		{ EVENT: 'workflow_dispatch', REF: 'refs/tags/nightly' },
		{ EVENT: 'workflow_dispatch', GIVEN: 'main', REF: 'refs/tags/v1.2.3' },
		{ EVENT: 'workflow_dispatch', GIVEN: '0123456789abcdef0123456789abcdef01234567' },
		{ EVENT: 'workflow_dispatch', GIVEN: 'v1.2.3-rc.1' },
		{ EVENT: 'workflow_dispatch', GIVEN: 'v1.2.3\nmain' },
		{ EVENT: 'push', REF: 'refs/heads/main' },
		{ EVENT: 'release', RELEASED: 'nightly' }
	]) {
		const run = whichTag(env);
		assert.equal(run.status, 1, JSON.stringify(env));
		assert.equal(run.output, '', JSON.stringify(env));
	}
});

const release = String(workflows.find((w) => w.name === 'release.yml')?.text);

test('one job signs what a release published: it builds nothing, checks nothing out and holds no key', () => {
	const sign = jobBody('sign');
	assert.match(sign, /(^|\n)    needs: \[tag, publish\]\n/);
	// Only in a run on main, so the signature names this file as it stands on
	// main – the one signer docs/verify.md accepts.
	assert.match(sign, /\n    if: github\.ref == 'refs\/heads\/main' && inputs\.link_domain\n/);
	assert.match(
		sign,
		/\n      SIGNER: https:\/\/github\.com\/Le-Space\/belege\/\.github\/workflows\/deploy\.yml@refs\/heads\/main\n/
	);
	// Nothing a build installs gets to sign: no checkout, no install, no key,
	// no token that writes to the repository.
	assert.deepEqual(
		[...sign.matchAll(/\n      - uses: ([^@\s]+)@/g)].map((found) => found[1]),
		['actions/attest']
	);
	assert.ok(!/\b(pnpm|npm|npx|node)\b/.test(sign.replace(/^\s*#.*$/gm, '')));
	assert.ok(!sign.includes('secrets.'));
	assert.ok(!/contents: write/.test(sign));
	// No other job may sign – the one that builds least of all.
	assert.equal(deploy.match(/\n      id-token: write/g)?.length, 1);
	assert.equal(deploy.match(/\n      attestations: write/g)?.length, 1);
	assert.match(sign, /\n      id-token: write/);
	assert.match(sign, /\n      attestations: write/);
	// What it signs: the commit the first job found on main, and the one that
	// was built – each from the checkout itself, not from a step of the build.
	assert.match(jobBody('tag'), /\n      commit: \$\{\{ steps\.checkout\.outputs\.commit \}\}\n/);
	assert.match(
		jobBody('publish'),
		/\n      commit: \$\{\{ steps\.checkout\.outputs\.commit \}\}\n/
	);
	assert.equal(deploy.match(/\n        id: checkout\n/g)?.length, 2);
	// … and it checks the signature with the command of the guide.
	assert.match(
		sign,
		/gh attestation verify cid\.txt --repo "\$GITHUB_REPOSITORY" --cert-identity "\$SIGNER" --predicate-type "\$STATEMENT" --bundle "\$BUNDLE" /
	);
});

/** The shell of the step that decides what is signed, run with the jobs' outputs. */
function whatIsSigned(/** @type {Record<string, string>} */ env) {
	const script = /- name: What is signed\n[\s\S]*?run: \|\n([\s\S]*?)\n      - uses:/.exec(
		deploy
	)?.[1];
	assert.ok(script, 'the step is there');
	const dir = mkdtempSync(join(tmpdir(), 'belege-deploy-sign-'));
	const run = spawnSync('bash', ['-c', script.replace(/^ {10}/gm, '')], {
		cwd: dir,
		env: {
			PATH: process.env.PATH ?? '',
			SITE_DOMAIN: 'belege.le-space.de',
			GITHUB_SERVER_URL: 'https://github.com',
			GITHUB_REPOSITORY: 'Le-Space/belege',
			GITHUB_RUN_ID: '1',
			...env
		},
		encoding: 'utf8'
	});
	return { status: run.status, dir, files: readdirSync(dir).sort() };
}

test('a commit that was not the one found on main, or what is not a CID, is not signed', () => {
	const commit = '0123456789abcdef0123456789abcdef01234567';
	const cid = `bafybei${'a'.repeat(52)}`;
	const good = { TAG: 'v1.2.3', CHECKED: commit, BUILT: commit, CID: cid };
	const signed = whatIsSigned(good);
	assert.equal(signed.status, 0);
	assert.deepEqual(signed.files, ['belege-v1.2.3.cid', 'statement.json']);
	// The subject is what `echo "<CID>" > cid.txt` writes: the guide's first line.
	assert.equal(readFileSync(join(signed.dir, 'belege-v1.2.3.cid'), 'utf8'), `${cid}\n`);
	assert.deepEqual(JSON.parse(readFileSync(join(signed.dir, 'statement.json'), 'utf8')), {
		site: 'belege.le-space.de',
		version: 'v1.2.3',
		commit,
		cid,
		run: 'https://github.com/Le-Space/belege/actions/runs/1'
	});
	for (const env of [
		// the tag moved between the two jobs
		{ ...good, BUILT: 'fedcba9876543210fedcba9876543210fedcba98' },
		// a job gave no commit
		{ ...good, CHECKED: '', BUILT: '' },
		{ ...good, CHECKED: 'main', BUILT: 'main' },
		// nothing was published, or something that is not a CID
		{ ...good, CID: '' },
		{ ...good, CID: 'QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG' },
		{ ...good, CID: `${cid}\nbafy` }
	]) {
		const run = whatIsSigned(env);
		assert.equal(run.status, 1, JSON.stringify(env));
		assert.deepEqual(run.files, [], JSON.stringify(env));
	}
});

// A called workflow gets at most the permissions of the job that calls it. One
// too few, and the release's run does not start at all – after the version was
// tagged and released.
test('release.yml hands deploy.yml every permission one of its jobs asks for', () => {
	const calling = /\n  deploy:\n([\s\S]*?)\n    uses: \.\/\.github\/workflows\/deploy\.yml\n/.exec(
		release
	)?.[1];
	assert.ok(calling, 'release.yml calls deploy.yml');
	const granted = Object.fromEntries(
		[...calling.matchAll(/\n      ([a-z-]+): (read|write)\b/g)].map((found) => [found[1], found[2]])
	);
	/** @type {string[]} */
	const missing = [];
	for (const block of deploy.matchAll(/\n    permissions:\n((?:      [^\n]*\n)+)/g)) {
		for (const [, name, level] of block[1].matchAll(/      ([a-z-]+): (read|write)\b/g)) {
			if (level === 'write' && granted[name] !== 'write') missing.push(`${name}: write`);
		}
	}
	assert.deepEqual(missing, []);
	assert.deepEqual(Object.keys(granted).sort(), ['attestations', 'contents', 'id-token']);
});
