// node --test scripts/verify-guide.test.mjs – runs in unit.yml, which a change
// to the docs starts, and in bridge.yml, which a change to a workflow starts
// (scripts/ci-changes.mjs): whichever of the two sides changes, this runs.
//
// docs/verify.md tells a developer how to build a release and get the CID on
// its release page. That holds only while the guide builds the way deploy.yml
// does: the same commands, with the same settings. In the invoice app the
// guide left out one setting of the release's build, and whoever followed it
// got another CID from the same code (Le-Space/invoice#115).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
/** @param {string} path from the repository's root */
const read = (path) => readFileSync(`${ROOT}${path}`, 'utf8');

const BUILD = 'pnpm run build';
const GUIDES = ['docs/verify.md', 'docs/verify.de.md'];

/**
 * Settings the build step can see and does not read, so the guide leaves them
 * out. A new setting in deploy.yml fails the test until it stands in the
 * guide or here – and here only what no file of the app names.
 */
const NOT_FOR_THE_BUILD = [
	// The domain the steps after the build link and check.
	'SITE_DOMAIN'
];

const RUN = /^(\s*- |\s+)run:\s*(.*?)\s*$/;
/** @param {string} line */
const indent = (line) => line.search(/\S/);

/**
 * The `NAME: value` pairs of the `env:` that stands `depth` columns in.
 *
 * @param {string[]} lines
 * @param {number} depth
 */
function settingsOf(lines, depth) {
	/** @type {Record<string, string>} */
	const out = {};
	const at = lines.findIndex((line) => indent(line) === depth && /^\s*env:\s*$/.test(line));
	if (at === -1) return out;
	for (const line of lines.slice(at + 1)) {
		if (indent(line) <= depth) break;
		const pair = /^\s*([A-Za-z_][A-Za-z0-9_]*):\s*(.*?)\s*$/.exec(line);
		if (pair) out[pair[1]] = pair[2].replace(/^(['"])(.*)\1$/, '$2');
	}
	return out;
}

/**
 * How a workflow builds the app: what the job runs up to the build, and every
 * setting the build step can see – the workflow's, its job's, its own.
 *
 * @param {string} text the workflow
 */
export function releaseBuild(text) {
	const lines = text.split('\n').filter((line) => line.trim() !== '' && !/^\s*#/.test(line));
	const run = lines.findIndex((line) => RUN.exec(line)?.[2] === BUILD);
	assert.notEqual(run, -1, `the release is built with \`${BUILD}\``);
	// A step begins at its dash, two columns before its keys; a job at its
	// name, two columns in.
	const dash = lines[run].indexOf('run:') - 2;
	let step = run;
	while (!(indent(lines[step]) === dash && lines[step][dash] === '-')) step--;
	let stepEnd = step + 1;
	while (stepEnd < lines.length && indent(lines[stepEnd]) > dash) stepEnd++;
	let job = step;
	while (indent(lines[job]) !== 2) job--;
	let jobEnd = job + 1;
	while (jobEnd < lines.length && indent(lines[jobEnd]) > 2) jobEnd++;
	return {
		commands: lines
			.slice(job + 1, stepEnd)
			.map((line) => RUN.exec(line))
			.filter((found) => found?.[1].length === dash + 2)
			.map((found) => /** @type {RegExpExecArray} */ (found)[2]),
		settings: {
			...settingsOf(lines, 0),
			...settingsOf(lines.slice(job + 1, jobEnd), 4),
			...settingsOf(lines.slice(step, stepEnd), dash + 2)
		}
	};
}

/**
 * The guide's recipe: what stands between cloning the tag and computing the CID.
 *
 * @param {string} guide
 */
function recipe(guide) {
	const lines = read(guide).split('\n');
	const from = lines.findIndex((line) => line.startsWith('git clone --branch '));
	const to = lines.findIndex((line, i) => i > from && line.startsWith('ipfs add '));
	assert.ok(from !== -1 && to !== -1, `${guide} clones a tag and computes the CID`);
	return lines.slice(from + 1, to);
}

// deploy.yml sets one thing today, for the whole workflow. That the job's and
// the step's own settings are seen too is shown on a made-up workflow.
test('every setting the build step can see is found', () => {
	const workflow = [
		'env:',
		'  WHOLE_WORKFLOW: one',
		'jobs:',
		'  other:',
		'    env:',
		'      ANOTHER_JOB: no',
		'    steps:',
		'      - run: pnpm run lint',
		'  publish:',
		'    env:',
		"      THIS_JOB: 'two'",
		'    steps:',
		'      - uses: actions/checkout@0123456789abcdef0123456789abcdef01234567 # v1.0.0',
		'      - run: pnpm install --frozen-lockfile',
		'      # what is published',
		'      - name: Build',
		'        env:',
		'          THIS_STEP: three',
		'        run: pnpm run build',
		'      - name: Publish',
		'        env:',
		'          A_LATER_STEP: no',
		'        run: node publish.mjs'
	].join('\n');
	assert.deepEqual(releaseBuild(workflow), {
		commands: ['pnpm install --frozen-lockfile', 'pnpm run build'],
		settings: { WHOLE_WORKFLOW: 'one', THIS_JOB: 'two', THIS_STEP: 'three' }
	});
});

test('the guide builds a release the way deploy.yml builds it', () => {
	const { commands, settings } = releaseBuild(read('.github/workflows/deploy.yml'));
	const named = Object.entries(settings).filter(([name]) => !NOT_FOR_THE_BUILD.includes(name));
	for (const [name, value] of named) {
		// A value from the repository's settings: nobody else could build with it.
		assert.ok(!value.includes('${{'), `${name} has a value only this repository knows`);
	}
	const set = named
		.map(([name, value]) => `${name}=${value} `)
		.sort()
		.join('');
	const expected = commands.map((command) => (command === BUILD ? set + command : command));
	for (const guide of GUIDES) assert.deepEqual(recipe(guide), expected, guide);
});

test('what the guide leaves out, no file of the app names', () => {
	for (const name of NOT_FOR_THE_BUILD) {
		// Everything that ends up in the build: the app and the packages it bundles.
		const found = spawnSync('git', ['grep', '-l', '-F', name, '--', 'app', 'packages'], {
			cwd: ROOT,
			encoding: 'utf8'
		});
		// git grep: 0 with matches, 1 without.
		assert.equal(
			found.status,
			1,
			`${name} is named in ${found.stdout.trim() || found.stderr.trim()}`
		);
	}
});

// The signature on a release's CID (deploy.yml's job `sign`, docs/deploy.md).
// The job checks what it signed with the guide's command, so a release whose
// signature the guide would not accept ends red. That holds only while the
// guide names the signer and the kind of statement the job signs with.
test('the guide checks a signature with the signer and the statement deploy.yml signs with', () => {
	const deploy = read('.github/workflows/deploy.yml');
	const signer = /\n {6}SIGNER: (\S+)\n/.exec(deploy)?.[1];
	const statement = /\n {6}STATEMENT: (\S+)\n/.exec(deploy)?.[1];
	assert.ok(signer && statement, 'deploy.yml names who signs and what');
	for (const guide of GUIDES) {
		const text = read(guide);
		const from = text.indexOf('gh attestation verify ');
		assert.notEqual(from, -1, `${guide} has the command`);
		// The command, its continued lines joined.
		const command = text.slice(from, text.indexOf('\n```', from)).replace(/\s*\\\n\s*/g, ' ');
		assert.equal(
			command,
			`gh attestation verify cid.txt --repo Le-Space/belege --cert-identity ${signer} --predicate-type ${statement} --format json --jq '.[].verificationResult.statement.predicate'`,
			guide
		);
		// … on the file the job signs: the CID as `echo` writes it.
		assert.match(text, /\necho "bafy…" > cid\.txt\n/, guide);
	}
});
