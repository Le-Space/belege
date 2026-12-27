// "Jetzt synchronisieren": the chosen Hibiscus accounts, through the bridge,
// into the sealed store.
//
// An account in another currency than the euro (#1239) is valued like a CAMT
// statement's (import.js `valuedInEuros`): each movement keeps its amount as a
// quantity of the currency and gets its euros at the day's rate; without a
// rate it is kept with "Kurs fehlt" and no euro amount, never at 1:1.
// Movements such an account brought before, kept in the currency as if it
// were euros, are fetched again from their first day on and valued the same
// way: each then carries the change like any booking the bank changed. So is
// a movement whose rate was not reached, until it has one.

import { recordEvent } from '../activity/events.js';
import { notInEuros } from '../assets/valuation.js';
import { holderOf, importTransactions, upsertAccount, valuedInEuros } from './import.js';

export const DEFAULT_DAYS = 90;
/** A sync starts this many days before the last one, for late bookings. */
export const OVERLAP_DAYS = 7;

/** @param {Date} date @param {number} days */
function isoDaysBefore(date, days) {
	return new Date(date.getTime() - days * 864e5).toISOString().slice(0, 10);
}

/**
 * @param {object} params
 * @param {import('../bridge/client.js').BridgeClient} params.client
 * @param {{ accounts: import('../store/repository.js').Collection, transactions: import('../store/repository.js').Collection, events?: import('../store/repository.js').Collection }} params.store
 * @param {import('../bridge/client.js').BridgeAccount[]} params.accounts the chosen ones
 * @param {Date} [params.now]
 * @param {string} [params.from] YYYY-MM-DD: fetch from this day instead of the automatic start
 * @param {((asset: string, date: string) => Promise<any>) | null} [params.getRate] the day's rate,
 *   for an account in another currency (the bridge client's `rate`)
 */
export async function syncHibiscus({
	client,
	store,
	accounts,
	now = new Date(),
	from,
	getRate = null
}) {
	if (from !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(from))
		throw new Error(`Kein Datum: ${from}`);
	const today = now.toISOString().slice(0, 10);
	const totals = { new: 0, updated: 0, skipped: 0 };
	/** @type {{ accountId: string, name: string, since: string, counts: typeof totals }[]} */
	const perAccount = [];

	for (const bridgeAccount of accounts) {
		const currency = bridgeAccount.currency || 'EUR';
		const record = await upsertAccount(store.accounts, {
			source: 'hibiscus',
			sourceAccountId: bridgeAccount.id,
			ibanLast4: bridgeAccount.ibanLast4,
			// eslint-disable-next-line belege/no-german -- stored in the books, see the follow-up on #192
			name: bridgeAccount.name || `Konto ···${bridgeAccount.ibanLast4}`,
			currency,
			// As a CAMT account in another currency: each booking's amount in it, valued in euros.
			...(currency !== 'EUR' ? { asset: currency, decimals: 2 } : {}),
			...(holderOf(bridgeAccount.holder) ? { holder: holderOf(bridgeAccount.holder) } : {})
		});
		let since = from
			? from
			: record.lastSyncedOn
				? isoDaysBefore(new Date(`${record.lastSyncedOn}T00:00:00Z`), OVERLAP_DAYS)
				: isoDaysBefore(now, DEFAULT_DAYS);
		if (currency !== 'EUR') {
			// From before #1239, or from a day whose rate was not reached: fetched
			// again, so they are valued too.
			const first = (
				await store.transactions.list({
					where: (t) =>
						t.accountId === record.id && !t.deleted && (notInEuros(t) || Boolean(t.rateMissing))
				})
			)
				.map((t) => String(t.bookedOn ?? ''))
				.filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day))
				.sort()[0];
			if (first && first < since) since = first;
		}
		const fetched = await client.transactions(bridgeAccount.id, since);
		const incoming =
			currency === 'EUR'
				? fetched
				: await valuedInEuros(/** @type {any[]} */ (fetched), currency, getRate);
		const counts = await importTransactions({
			transactions: store.transactions,
			events: store.events,
			account: {
				id: record.id,
				source: 'hibiscus',
				fingerprintAccount: `hibiscus:${bridgeAccount.id}`
			},
			incoming
		});
		await store.accounts.put({ ...record, importEnabled: true, lastSyncedOn: today });
		totals.new += counts.new;
		totals.updated += counts.updated;
		totals.skipped += counts.skipped;
		perAccount.push({ accountId: record.id, name: record.name, since, counts });
	}
	await recordEvent(store.events, 'bank-sync', {
		source: 'hibiscus',
		accounts: perAccount.length,
		accountIds: perAccount.map((a) => a.accountId),
		since: perAccount.map((a) => a.since).sort()[0] ?? null,
		...totals
	});
	return { totals, perAccount };
}
