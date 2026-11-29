// When a device last asked the bridge for something, and whether a command
// still runs (#1059): what the hosted bridge's auto-stop reads
// (bridge/rootfs/files/belege-bridge-auto-stop). A hosted bridge costs
// credits while it runs; when nobody has used it for the chosen time, or at a
// daily hour, the VM ends itself – never while a command runs.
//
// Counted: every command of the table (commands.js) a device of the books
// calls over the node's stream, by name or as `request`. Not counted: the
// status reads an open app makes by itself (QUIET), the node's own
// management (`help`, the device list, grants, pairing), a relay's pings and
// reservation, and the attestation through /attest (Caddy, not the bridge).
//
// Where: a file the bridge writes, `<config dir>/activity.json` – in the VM
// the bridge's tmpfs (/run/belege-bridge, 0700), which only root and the
// bridge's user read. No listener, no route: nothing of it faces the
// network. What it holds: the time of the last command, how many run and
// since when, the process and when it wrote. No command name, no argument,
// no device; the bridge on a computer writes none.

import { rename, writeFile } from 'node:fs/promises';

/**
 * Status reads an open app makes by itself: no person asked for them, so
 * they keep no bridge running.
 */
export const QUIET_COMMANDS = new Set([
	'bridge.health',
	'backup.status',
	'llm.status',
	'lanRelay.status'
]);

/** The file is written again at least this often, so the auto-stop can tell a bridge that stopped writing. */
export const HEARTBEAT_MS = 60_000;

/**
 * @typedef {object} ActivitySnapshot
 * @property {1} v
 * @property {number | null} lastCommandAt Unix seconds of the last counted command's start or end
 * @property {number} running counted commands running now
 * @property {number | null} runningSince Unix seconds the oldest of them started
 * @property {number} startedAt Unix seconds the bridge started counting
 * @property {number} pid
 * @property {number} at Unix seconds of this snapshot
 */

/**
 * @param {object} [p]
 * @param {string | null} [p.file] where to write; null: count in memory only
 * @param {() => number} [p.now] ms
 * @param {(line: string) => void} [p.log]
 */
export function createActivity({ file = null, now = Date.now, log = () => {} } = {}) {
	const startedAt = now();
	/** @type {number | null} */
	let last = null;
	/** @type {Map<number, number>} id → when it started (ms) */
	const running = new Map();
	let seq = 0;
	// Writes one after the other; the last one wins.
	let writing = Promise.resolve();
	let failedOnce = false;
	/** @type {ReturnType<typeof setInterval> | null} */
	let heartbeat = null;

	const seconds = (/** @type {number} */ ms) => Math.floor(ms / 1000);

	/** @returns {ActivitySnapshot} */
	function snapshot() {
		const oldest = running.size ? Math.min(...running.values()) : null;
		return {
			v: 1,
			lastCommandAt: last === null ? null : seconds(last),
			running: running.size,
			runningSince: oldest === null ? null : seconds(oldest),
			startedAt: seconds(startedAt),
			pid: process.pid,
			at: seconds(now())
		};
	}

	function write() {
		if (!file) return writing;
		const body = `${JSON.stringify(snapshot())}\n`;
		const target = file;
		writing = writing
			.then(async () => {
				const tmp = `${target}.tmp`;
				await writeFile(tmp, body, { mode: 0o600 });
				await rename(tmp, target);
			})
			.catch((/** @type {any} */ error) => {
				// Said once: the auto-stop then sees no fresh file and stops nothing early.
				if (!failedOnce) log(`activity: not written (${error?.code ?? 'error'})`);
				failedOnce = true;
			});
		return writing;
	}

	return {
		/**
		 * A device's command starts: returns what to call when it ended,
		 * however it ended. A quiet one is not counted.
		 *
		 * @param {string} name the command's name (commands.js)
		 * @returns {() => void}
		 */
		begin(name) {
			if (QUIET_COMMANDS.has(name)) return () => {};
			const id = ++seq;
			const at = now();
			running.set(id, at);
			last = at;
			write();
			let ended = false;
			return () => {
				if (ended) return;
				ended = true;
				running.delete(id);
				last = now();
				write();
			};
		},
		snapshot,
		/** Write now (and every HEARTBEAT_MS from now on, when a file is set). */
		start() {
			write();
			if (file && !heartbeat) {
				heartbeat = setInterval(write, HEARTBEAT_MS);
				heartbeat.unref?.();
			}
			return writing;
		},
		/** Stop the heartbeat; what was being written is written. */
		async stop() {
			if (heartbeat) clearInterval(heartbeat);
			heartbeat = null;
			await writing;
		}
	};
}

/** @typedef {ReturnType<typeof createActivity>} Activity */
