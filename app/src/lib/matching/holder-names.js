// "Von deinen Banken gemeldet" (#29): the account holder each bank names for
// an account in the books (CAMT `Acct/Ownr/Nm`, Enable Banking's account
// name, Hibiscus' `name`; bank/import.js `holderOf`) is very likely the
// company's own name, spelled the way the banks write it into the other
// side's statement ("BEISPIEL GMBH"). Offered as a company name in Eigene
// Anweisungen, so that a transfer between our accounts is recognised without
// typing the name. Never taken by itself: a person's own name on an account
// of a sole trader may be one to keep apart, and the click decides.
// Pure; the page saves (matching/actions.js `addCompanyName`, `rejectHolderName`).

import { isOwnName } from './classify.js';

/** @typedef {Record<string, any>} Rec */

/**
 * @typedef {object} HolderNameOffer
 * @property {string} name as the first bank wrote it
 * @property {Rec[]} accounts the accounts in the books that bank names it for
 */

/** One spelling for comparing: lower case, spaces collapsed. @param {unknown} s */
export const holderKey = (s) =>
	String(s ?? '')
		.replace(/\s+/g, ' ')
		.trim()
		.toLowerCase();

/**
 * @param {object} books
 * @param {Rec[]} books.accounts
 * @param {string[]} [books.companyNames] already known: not offered again
 * @param {string[]} [books.ownNames] the people behind the company (Einstellungen)
 * @param {string[]} [books.notCompanyNames] a person said: not our company
 * @returns {HolderNameOffer[]} by name
 */
export function holderNameOffers({
	accounts,
	companyNames = [],
	ownNames = [],
	notCompanyNames = []
}) {
	const refused = new Set([...ownNames, ...notCompanyNames].map(holderKey));
	/** @type {Map<string, HolderNameOffer>} */
	const found = new Map();
	for (const a of accounts) {
		const name = String(a?.holder ?? '').trim();
		const key = holderKey(name);
		if (a?.deleted || !key || refused.has(key)) continue;
		// Known in either spelling: "le space UG" is "LE SPACE UG (HAFTUNGSBESCHRAENKT)".
		if (companyNames.some((c) => isOwnName(name, c) || isOwnName(c, name))) continue;
		const offer = found.get(key) ?? { name, accounts: [] };
		offer.accounts.push(a);
		found.set(key, offer);
	}
	return [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
}
