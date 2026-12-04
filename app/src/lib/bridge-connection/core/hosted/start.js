// The start of the hosted bridge's VM, as the books record it (#1071).
//
// A VM costs from the moment Aleph processes its INSTANCE. The message's item
// hash is known before it is sent, so the books record the VM first, as
// `requested`, and only then send it: a tab closed, a phone locked or a
// timeout between the two leaves a record the next visit settles against
// what Aleph says – started, never started, or still open.
//
// Headless: the sender, the store and the clock are handed in; what comes
// back is data with a `state`, never words.

/** An INSTANCE Aleph does not know this long after it was requested never arrived. */
export const GIVE_UP_UNKNOWN_MS = 15 * 60_000;

/** What Aleph says of an INSTANCE it will not run. */
const NEVER = ['rejected', 'removing', 'removed'];

/**
 * @typedef {object} VmRecord the sealed record `bridge/hosted-vm`
 * @property {string} instance the INSTANCE's item hash
 * @property {string} [crn]
 * @property {string} [nodeUrl]
 * @property {string} [payer]
 * @property {'lespace' | 'books'} [paidBy]
 * @property {string} [requestedAt] when the INSTANCE was about to be sent (since #1071)
 * @property {string} [startedAt] when Aleph had it; a record without it is only requested
 * @property {string} [stoppedAt]
 * @property {'refused' | 'unknown' | 'discarded'} [notStarted] it never ran: why
 * @property {number | null} [creditsPerHour]
 * @property {string} [image]
 * @property {string} [plainSha256]
 */

/**
 * The record written before the INSTANCE is sent.
 *
 * @param {{ instance: string, crn: string, nodeUrl: string, payer: string, paidBy: 'lespace' | 'books',
 *   creditsPerHour: number | null, image?: string, plainSha256?: string, now: number }} p
 * @returns {VmRecord}
 */
export function requestedRecord({
	instance,
	crn,
	nodeUrl,
	payer,
	paidBy,
	creditsPerHour,
	image,
	plainSha256,
	now
}) {
	return {
		instance,
		crn,
		nodeUrl,
		payer,
		paidBy,
		requestedAt: new Date(now).toISOString(),
		creditsPerHour,
		...(image && plainSha256 ? { image, plainSha256 } : {})
	};
}

/**
 * Requested, and neither confirmed nor ended: Aleph has to say what became of it.
 *
 * @param {any} record
 */
export const isRequested = (record) =>
	Boolean(
		record && typeof record.requestedAt === 'string' && !record.startedAt && !record.stoppedAt
	);

/**
 * The record of a start that never became a VM. It ends when it was asked
 * for, so no runtime is counted.
 *
 * @param {VmRecord} record @param {'refused' | 'unknown' | 'discarded'} why @param {number} now
 * @returns {VmRecord}
 */
export const notStartedRecord = (record, why, now) => ({
	...record,
	stoppedAt: new Date(now).toISOString(),
	notStarted: why
});

/**
 * What a requested record becomes, given Aleph's status of its INSTANCE:
 *
 * - `running`      Aleph processed it: started (counted from the request)
 * - `not-started`  Aleph refused it, or still does not know it after GIVE_UP_UNKNOWN_MS
 * - `requested`    not decided yet (pending, or unknown for a short while): unchanged
 * - `forgotten`    processed and forgotten since: for the caller's stop path, unchanged
 *
 * @param {VmRecord} record a requested one (`isRequested`)
 * @param {string} status `instanceStatus().status`
 * @param {number} now ms
 * @returns {{ state: 'running' | 'not-started' | 'requested' | 'forgotten', record: VmRecord }}
 */
export function settleRequested(record, status, now) {
	if (status === 'processed') {
		return { state: 'running', record: { ...record, startedAt: record.requestedAt } };
	}
	if (status === 'forgotten') return { state: 'forgotten', record };
	if (NEVER.includes(status)) {
		return { state: 'not-started', record: notStartedRecord(record, 'refused', now) };
	}
	if (status === 'unknown') {
		const since = Date.parse(String(record.requestedAt));
		if (!Number.isFinite(since) || now - since >= GIVE_UP_UNKNOWN_MS) {
			return { state: 'not-started', record: notStartedRecord(record, 'unknown', now) };
		}
	}
	return { state: 'requested', record };
}

/** Aleph said no to the message itself: it will not run, whatever is asked later. @param {unknown} error */
export const isRefusal = (error) =>
	['ALEPH_REFUSED', 'ALEPH_NOT_TAKEN'].includes(/** @type {any} */ (error)?.code);

/**
 * Record, send, record: the VM is in the books before Aleph can have it.
 *
 * - sent and processed: the record gets its `startedAt`
 * - refused by Aleph: the books are as before (`previous`), nothing runs
 * - anything else – no answer in time, the network gone, this function never
 *   resumed: the `requested` record stays for `settleRequested`
 *
 * @param {{ record: VmRecord, previous: VmRecord | null }} p `record` from `requestedRecord`
 * @param {{ send: () => Promise<unknown>, write: (record: VmRecord | null) => Promise<unknown>, now: () => number }} deps
 * @returns {Promise<VmRecord>} the started record
 */
export async function requestVm({ record, previous }, { send, write, now }) {
	await write(record);
	try {
		await send();
	} catch (error) {
		if (isRefusal(error)) await write(previous ?? null);
		throw error;
	}
	const started = { ...record, startedAt: new Date(now()).toISOString() };
	await write(started);
	return started;
}

/**
 * Ask Aleph about a requested record and keep what it became.
 *
 * @param {VmRecord} record
 * @param {{ status: () => Promise<{ status: string }>, write: (record: VmRecord) => Promise<unknown>, now: () => number }} deps
 *   `status` throws when Aleph does not answer; so does this
 * @returns {Promise<ReturnType<typeof settleRequested> & { said: any }>}
 */
export async function settleRequestedWith(record, { status, write, now }) {
	const said = await status();
	const settled = settleRequested(record, said.status, now());
	if (settled.record !== record) await write(settled.record);
	return { ...settled, said };
}
