// Who pays the hosted bridge's VM, decided once (#1072): the Le Space package
// (Le Space Credits' sub-account for these books, the books' key its
// delegate) or the books' own Aleph key. The start, the unlock, the auto-stop
// and the stop all send messages for the payer's account, and the page says
// which of the two a start would use.
//
// Headless: the question to Le Space Credits is handed in; answers are data,
// errors carry a `code`.

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

/** @param {unknown} value */
export const isAddress = (value) => typeof value === 'string' && ADDRESS.test(value);

/** @param {unknown} a @param {unknown} b */
const sameAddress = (a, b) => String(a ?? '').toLowerCase() === String(b ?? '').toLowerCase();

/**
 * The account that pays a VM, and so the address of every message about it
 * (FORGET, the port forward): what its INSTANCE names when the caller has
 * it – that is what Aleph checks a FORGET against –, else what the books
 * recorded at its start, else the books' own key.
 *
 * @param {object} p
 * @param {string} p.owner the books' key's address
 * @param {any} [p.content] the INSTANCE's content as Aleph holds it
 * @param {any} [p.record] the VM record (`bridge/hosted-vm`)
 * @param {string} [p.instance] the VM asked about; a record of another VM says nothing of it
 * @returns {{ kind: 'books' | 'package', address: string }}
 */
export function payerOf({ owner, content, record, instance }) {
	const recorded =
		record && (instance === undefined || record.instance === instance) ? record.payer : null;
	const address = isAddress(content?.address)
		? content.address
		: isAddress(recorded)
			? recorded
			: owner;
	return { kind: sameAddress(address, owner) ? 'books' : 'package', address };
}

/**
 * A coded error; the adapter words it.
 *
 * @param {string} code @param {unknown} [cause]
 */
function coded(code, cause) {
	const error = new Error(code, cause === undefined ? undefined : { cause });
	/** @type {any} */ (error).code = code;
	return error;
}

/**
 * The accounts an unlock accepts as the payer of this INSTANCE besides the
 * books' key (hosted-bridge.js `releaseCheck`): the one the caller names, and
 * the one the books recorded when they started this very VM. Only when the
 * INSTANCE is paid by neither is Le Space Credits asked for the books'
 * sub-account – and when it does not answer, that is said
 * (`CREDITS_UNANSWERED`) instead of refusing the VM as "not paid by the
 * owner".
 *
 * Who pays is not what protects the secrets: the launch measurement names
 * the books' key either way, and only it signs the unlock.
 *
 * @param {object} p
 * @param {string} p.owner
 * @param {string} p.instance the VM to unlock
 * @param {unknown} p.paidBy the INSTANCE's `address` as Aleph holds it
 * @param {string} [p.given] a payer the caller names
 * @param {any} [p.record] the VM record
 * @param {{ packageAccount: () => Promise<string | null> }} deps asks Le Space Credits; null when
 *   they are off or name no account; throws when they do not answer
 * @returns {Promise<string[]>} never without the owner
 */
export async function acceptedPayers(
	{ owner, instance, paidBy, given, record },
	{ packageAccount }
) {
	const payers = [owner];
	const add = (/** @type {unknown} */ a) => {
		if (isAddress(a) && !payers.some((p) => sameAddress(p, a)))
			payers.push(/** @type {string} */ (a));
	};
	add(given);
	if (record?.instance === instance) add(record.payer);
	if (payers.some((p) => sameAddress(p, paidBy))) return payers;
	let sub;
	try {
		sub = await packageAccount();
	} catch (e) {
		throw coded('CREDITS_UNANSWERED', e);
	}
	add(sub);
	return payers;
}

/**
 * @typedef {{ on: boolean, credits: number | null, plan: string | null, hoursLeft: number | null,
 *   periodEnd: string | null, termsDue: boolean }} PackageAnswer what Le Space Credits said
 */

/**
 * What the page knows of the package, from the last question to Le Space Credits:
 *
 * - `loading`     not asked yet
 * - `on` / `off`  answered: switched on (with or without a plan), or switched off
 * - `unanswered`  the question failed. Not "off": a paid package may exist. A
 *                 former answer is kept and marked `stale`.
 *
 * @param {{ answer: PackageAnswer | null, failed: boolean }} p
 * @returns {{ state: 'loading' | 'on' | 'off' | 'unanswered', answer: PackageAnswer | null, stale: boolean }}
 */
export function packageView({ answer, failed }) {
	if (failed) return { state: 'unanswered', answer, stale: Boolean(answer) };
	if (!answer) return { state: 'loading', answer: null, stale: false };
	return { state: answer.on ? 'on' : 'off', answer, stale: false };
}

/**
 * Who a start would be paid by, after what Le Space Credits said: only a
 * clear "off" moves the choice to the books' key. No answer leaves the choice
 * where it is – a start is never moved to the books' own credits without the
 * person choosing it.
 *
 * @param {'lespace' | 'books'} chosen
 * @param {ReturnType<typeof packageView>['state']} state
 * @returns {'lespace' | 'books'}
 */
export const paidByAfter = (chosen, state) => (state === 'off' ? 'books' : chosen);

/**
 * Whether a start can go out now.
 *
 * @param {{ paidBy: 'lespace' | 'books', view: ReturnType<typeof packageView> }} p
 * @returns {{ ok: true } | { ok: false, why: 'loading' | 'unanswered' | 'off' | 'no-plan' }}
 */
export function mayStart({ paidBy, view }) {
	if (paidBy === 'books') return { ok: true };
	// Also with a plan from an earlier answer: the start asks Le Space Credits itself
	// (`vmAuthorize`), so without them it could only fail later.
	if (view.state !== 'on') return { ok: false, why: view.state };
	return view.answer?.plan ? { ok: true } : { ok: false, why: 'no-plan' };
}
