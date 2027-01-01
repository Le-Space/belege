// A token a person marked as fake, by its chain and contract – never by its
// symbol, which any contract can claim (settings `matching.fakeTokens`,
// matching/actions.js `markFakeToken`). Its transfers are `token-spam`
// (matching/classify.js): no rate asked, no receipt, out of the exports and
// the holdings. Nothing decides this but the person: the app suggests it at
// most, because a token that came in unasked may still be a real receipt.
// Pure.

import { walletChain } from './chains.js';

/** @typedef {Record<string, any>} Rec */

/** An EVM contract. @param {unknown} c */
export const isEvmContract = (c) => /^0x[0-9a-f]{40}$/i.test(String(c ?? ''));

/**
 * `<chain>:<contract>`: how a token is named in the settings. An EVM contract
 * is the same in any case; elsewhere (a Solana mint) the case matters.
 *
 * @param {unknown} chain
 * @param {unknown} contract
 * @returns {string | null}
 */
export function tokenKey(chain, contract) {
	const known = walletChain(String(chain ?? ''));
	const c = String(contract ?? '').trim();
	if (!known || !/^[^\s:|]{3,128}$/.test(c)) return null;
	return `${known.id}:${isEvmContract(c) ? c.toLowerCase() : c}`;
}

/** A stored value cleaned: only what `tokenKey` makes. @param {unknown} list @returns {string[]} */
export function cleanTokenKeys(list) {
	if (!Array.isArray(list)) return [];
	const keys = list.map((v) => {
		const [chain, ...rest] = String(v ?? '').split(':');
		return tokenKey(chain, rest.join(':'));
	});
	return [...new Set(keys.filter((k) => k !== null))].slice(-1000);
}

/**
 * The contract of the unlisted token a booking moved: what the sync kept on
 * it; on one from before, what its id names, else its account's. Null for a
 * listed asset, a coin, a fee.
 *
 * @param {Rec} tx
 * @param {Rec | null} [account] the booking's account
 * @returns {string | null}
 */
export function contractOf(tx, account = null) {
	if (tx.movement === 'fee' || !walletChain(tx.source)) return null;
	if (tx.unlistedToken?.contract) return String(tx.unlistedToken.contract);
	if (!account?.tokenContract || account.asset !== tx.asset) return null;
	const inId = /:erc20:(0x[0-9a-f]{40}):/i.exec(String(tx.sourceId ?? ''))?.[1];
	return inId ?? String(account.tokenContract);
}

/**
 * The key of the token a booking can be marked by: an unlisted token's
 * transfer. A leg of a swap is none – something real was given or got for it,
 * and that stays in the books.
 *
 * @param {Rec} tx
 * @param {Rec | null} [account]
 * @returns {string | null}
 */
export function markableToken(tx, account = null) {
	if (tx.movement !== 'transfer') return null;
	const contract = contractOf(tx, account);
	return contract ? tokenKey(tx.source, contract) : null;
}

/**
 * Whether to suggest the mark: an unlisted token came in, nobody prices it,
 * and nothing in the books says what it was. A suggestion only.
 *
 * @param {Rec} tx
 * @param {{ account?: Rec | null, classified?: boolean }} [known] `classified`: the books know what it is
 */
export function looksUnasked(tx, { account = null, classified = false } = {}) {
	return (
		!classified &&
		!tx.receiptId &&
		!tx.noReceipt &&
		!tx.booking?.confirmedAt &&
		Boolean(tx.rateMissing) &&
		/^[1-9]\d*$/.test(String(tx.quantity ?? '')) &&
		markableToken(tx, account) !== null
	);
}

/**
 * What marking a token (or taking the mark back) touches: how many bookings,
 * and which months with one of them were exported before. Those files stay as
 * they are; exported again, such a month may differ.
 *
 * @param {string} key
 * @param {{ transactions: Rec[], accounts: Rec[], events?: Rec[] }} books
 * @returns {{ bookings: number, exportedMonths: string[] }}
 */
export function markEffect(key, { transactions, accounts, events = [] }) {
	const byId = new Map(accounts.map((a) => [a.id, a]));
	const own = transactions.filter(
		(tx) => !tx.deleted && markableToken(tx, byId.get(tx.accountId)) === key
	);
	const exported = new Set(
		events.filter((e) => e.kind === 'export' && !e.deleted).map((e) => String(e.month ?? ''))
	);
	const months = new Set(own.map((tx) => String(tx.bookedOn ?? '').slice(0, 7)));
	return {
		bookings: own.length,
		exportedMonths: [...months].filter((m) => exported.has(m)).sort()
	};
}
