// What Aleph's answer about a STORE changes on the history's row (#1067,
// #1069): its status, and why Aleph refused it – kept when it did, and taken
// away again once it keeps the file after all. One rule for every place that
// asks: the card's "Erneut prüfen", the questions after a run (recheck.js)
// and the run itself (run.svelte.js). Nothing to change is null: the history
// is a record that syncs to every device, and is not written for nothing.

import { keptRefusal, refusalOfAnswer, sameRefusal } from './refusal.js';

/**
 * @typedef {{ status?: string, errorCode?: number, refusal?: unknown }} Settled the part of a row an answer decides
 * @typedef {{ status: string, errorCode: number | undefined, refusal: import('./refusal.js').KeptRefusal | undefined }} SettlePatch
 *   `undefined` takes the field off the row (history.js `updateBackup`)
 */

/**
 * The change Aleph's answer makes to a row, or null when it says what the
 * row says already – or when Aleph did not answer.
 *
 * A row refused before the reason was kept has Aleph's code at most: asked
 * again, it gets the reason, as long as Aleph still answers for that STORE.
 *
 * @param {Settled} record
 * @param {{ status?: string, errorCode?: unknown, details?: unknown } | null | undefined} answer
 * @returns {SettlePatch | null}
 */
export function settlePatch(record, answer) {
	if (!answer || typeof answer.status !== 'string' || !answer.status) return null;
	const why = refusalOfAnswer(answer);
	const refusal = why ? keptRefusal(why) : undefined;
	const errorCode = why?.alephCode;
	if (
		answer.status === record.status &&
		(errorCode ?? null) === (record.errorCode ?? null) &&
		sameRefusal(refusal, record.refusal)
	) {
		return null;
	}
	return { status: answer.status, errorCode, refusal };
}

/**
 * What a row says once Aleph took a new STORE for it ("Aleph erneut
 * beauftragen"): the new order, and nothing of the refusal before it.
 *
 * @param {{ status: string, itemHash: string, sender?: string }} kept
 */
export function rekeptPatch(kept) {
	return {
		status: kept.status,
		itemHash: kept.itemHash,
		...(kept.sender ? { sender: kept.sender } : {}),
		errorCode: undefined,
		refusal: undefined
	};
}
