// Whether a member's own write right has arrived (#612), and no write before it.
//
// Every collection is a database with an access list of its own
// (books-access.js), and each list is a database that replicates by itself.
// The owner grants a new member in all of them; on the member's device the
// grants arrive one after the other. In between, one collection takes a write
// and the next refuses it: an import left its account without the payments,
// or the payments without their entry in the history – and that one was only
// logged, so nobody saw it was missing.
//
// So a member's device looks at its own copy of every list, and writes nothing
// anywhere until all of them name it. This only holds back what the lists
// would refuse in part. It grants nothing: once every list names the member,
// each entry is checked by the access controller as before, here and on every
// other device.

/**
 * A write before the member's right has arrived in every collection: refused
 * as a whole, nothing written.
 */
export class WriteAccessPendingError extends Error {
	/** @param {string} [message] in the person's language */
	constructor(message = 'Write access to these books is still arriving; nothing was written.') {
		super(message);
		this.name = 'WriteAccessPendingError';
	}
}

/**
 * @typedef {object} WriteAccess
 * @property {() => boolean} arrived whether every list named the member when last looked at
 * @property {() => string[]} missing the collections whose list did not yet
 * @property {() => Promise<boolean>} check look again at those still missing
 * @property {(listener: () => void) => () => void} onArrived called once, when the last one is here;
 *   at once when it already is. Returns an unsubscribe.
 */

/**
 * Watch the access lists for one writer.
 *
 * What has arrived stays: a grant is never taken back (a member taken out is
 * marked in the lists instead). For one marked so in any list there is nothing
 * to wait for, and the lists' own refusal is the answer.
 *
 * @param {Record<string, any>} databases the opened databases, by collection
 * @param {string} writer the member's write identity
 * @returns {Promise<WriteAccess>} looked at once already
 */
export async function watchWriteAccess(databases, writer) {
	const missing = new Set(Object.keys(databases));
	/** @type {Set<() => void>} */
	const waiting = new Set();

	async function look() {
		for (const name of [...missing]) {
			const { access } = databases[name];
			if ((await access.removedWriters?.())?.includes(writer)) missing.clear();
			else if ((await access.get('write')).has(writer)) missing.delete(name);
		}
		if (missing.size) return false;
		for (const listener of waiting) listener();
		waiting.clear();
		return true;
	}

	const check = async () => missing.size === 0 || look();

	for (const { access } of Object.values(databases)) {
		access.events?.on?.('update', () => {
			// A list that is closing cannot be read: the next write looks again.
			check().catch(() => {});
		});
	}
	await check();

	return {
		arrived: () => missing.size === 0,
		missing: () => [...missing],
		check,
		onArrived(listener) {
			if (missing.size === 0) {
				listener();
				return () => {};
			}
			waiting.add(listener);
			return () => waiting.delete(listener);
		}
	};
}

/**
 * Every write of these collections refused until the right is here, before
 * anything is written.
 *
 * @param {Record<string, any>} store
 * @param {readonly string[]} names the collections
 * @param {WriteAccess} access
 * @param {() => string} [message] what the person reads
 */
export function holdWrites(store, names, access, message) {
	for (const name of names) {
		const collection = store[name];
		for (const method of ['put', 'softDelete', 'restore']) {
			const write = collection[method];
			collection[method] = async (/** @type {any[]} */ ...args) => {
				if (!(await access.check())) throw new WriteAccessPendingError(message?.());
				return write(...args);
			};
		}
	}
}
