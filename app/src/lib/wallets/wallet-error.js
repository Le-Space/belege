// Why a wallet could not be read, in words a person can act on: the plan's
// volume used up, the key refused, a throttle, a page in place of data. From
// the bridge's code (@le-space/chains), never from the node's body; the key
// is in no message anyway. A code without words of its own keeps the bridge's
// message, which names the host at most.

import { t } from '#lib/i18n/index.js';

/** The codes with words of their own (`integrationen.wallets.errors.*`). */
const WORDS = /** @type {Record<string, string>} */ ({
	WALLET_ALCHEMY_QUOTA: 'alchemyQuota',
	WALLET_QUOTA: 'quota',
	WALLET_ALCHEMY_RATE_LIMIT: 'rateLimit',
	WALLET_RATE_LIMIT: 'rateLimit',
	WALLET_ALCHEMY_AUTH: 'alchemyAuth',
	WALLET_ALCHEMY_DENIED: 'alchemyDenied',
	WALLET_TOO_LARGE: 'tooLarge',
	WALLET_TIMEOUT: 'timeout',
	WALLET_UNREACHABLE: 'unreachable',
	WALLET_NOTHING_READ: 'nothingRead',
	WALLET_KEY_MISMATCH: 'keyMismatch',
	WALLET_KEY_INVALID: 'keyInvalid'
});

/** What came in place of JSON → its words. */
const NOT_JSON = /** @type {Record<string, string>} */ ({
	html: 'notJsonHtml',
	empty: 'notJsonEmpty'
});

/**
 * The host a message from @le-space/chains begins with, if it does; for
 * Alchemy's codes, Alchemy.
 *
 * @param {string} message
 * @param {string} code
 */
function hostIn(message, code) {
	if (code.startsWith('WALLET_ALCHEMY')) return 'Alchemy';
	const m = /^([a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?)\s/i.exec(message);
	return m ? m[1] : t('integrationen.wallets.errors.theSource');
}

/**
 * @param {unknown} error
 * @returns {string}
 */
export function walletErrorText(error) {
	const e = /** @type {any} */ (error);
	const message = e instanceof Error ? e.message : String(error);
	const code = typeof e?.code === 'string' ? e.code : '';
	const params = {
		host: hostIn(message, code),
		status: Number.isInteger(e?.httpStatus) ? e.httpStatus : '?',
		count: Number.isInteger(e?.count) ? e.count : 0
	};
	if (code === 'WALLET_NOT_JSON') {
		return t(`integrationen.wallets.errors.${NOT_JSON[e?.bodyKind] ?? 'notJson'}`, params);
	}
	const key = WORDS[code];
	return key ? t(`integrationen.wallets.errors.${key}`, params) : message;
}

/**
 * A read that brought not a single movement, although this wallet has
 * bookings from it: the source failed without saying so. Nothing is booked
 * or changed, and the sync is no success (no green check with "Neu: 0").
 */
export class NothingReadError extends Error {
	/** @param {number} count the wallet's bookings from this source */
	constructor(count) {
		super(`the source gave no movements, although ${count} are booked`);
		this.name = 'NothingReadError';
		this.code = 'WALLET_NOTHING_READ';
		this.count = count;
	}
}
