// Monero, from the wallet's own export (CSV), read in the browser. Monero hides
// amounts, senders and receivers on its chain: nothing can be read by an
// address, as for the other chains. The wallet knows its history; it exports
// it, and the file goes no further than this page.
//
// The reading – the Monero GUI's and the CLI's export, recognised by their
// header; only confirmed transfers; an outgoing transfer's fee as an entry of
// its own (`<hash>:fee`) – is `@le-space/chains/monero`, shared with the
// Eigenbeleg web UI and CLI. This module books what it reads, through the same
// booking as every wallet (wallet-sync.js).
//
// The CLI's `running balance` is the wallet's own balance after each transfer
// (#287): the months' balances come from it, and its last value is the
// balance – figures the wallet worked out, not the sum of what was read here,
// so the statement reconciles against something independent. The GUI export
// has none: there the balance is the sum of the transfers.

import {
	DECIMALS,
	csvFields,
	fromPiconero,
	moneroEntries,
	parseMoneroExport,
	toPiconero
} from '@le-space/chains/monero';

export { csvFields, fromPiconero, moneroEntries, parseMoneroExport, toPiconero };

/**
 * "Verlauf importieren": a Monero wallet's export into the books, through the
 * same booking as every wallet sync (wallet-sync.js `bookWalletHistory`): one
 * account for XMR, each entry valued at its day's rate (the bridge asks
 * CoinGecko), the known ones skipped – importing the same file twice adds
 * nothing.
 *
 * @param {object} params
 * @param {{ rate: (asset: string, date: string, options?: any) => Promise<any> }} params.client
 * @param {any} params.store
 * @param {import('./wallet-sync.js').Wallet} params.wallet chain `monero`
 * @param {string} params.text the export file's content
 * @param {Date} [params.now]
 */
export async function importMoneroExport({ client, store, wallet, text, now = new Date() }) {
	const { bookWalletHistory } = await import('./wallet-sync.js');
	const { format, transfers, skipped } = parseMoneroExport(text);
	const { entries, balance } = moneroEntries(transfers);
	// The wallet's own running balance, where every transfer carries one (CLI).
	const own = transfers.length > 0 && transfers.every((t) => t.running !== null);
	const points = own
		? [...transfers]
				.sort((a, b) => a.height - b.height)
				.map((t) => ({ time: t.time, value: String(t.running) }))
		: [];
	const booked = await bookWalletHistory({
		client,
		store,
		wallet,
		result: {
			entries,
			balances: [
				{
					asset: 'XMR',
					amount: own ? fromPiconero(BigInt(points[points.length - 1].value)) : balance,
					decimals: DECIMALS
				}
			],
			...(own
				? {
						balanceHistory: [
							{ asset: 'XMR', decimals: DECIMALS, points, source: /** @type {const} */ ('history') }
						]
					}
				: {}),
			source: `monero-${format}`,
			// The whole history the wallet knows: nothing pruned, nothing unread.
			unknownAssets: 0,
			history: {
				earliestHeight: transfers.length ? Math.min(...transfers.map((t) => t.height)) : 0,
				earliestTime: entries[0]?.time ?? null,
				pruned: false
			},
			endpoints: {}
		},
		now
	});
	return { ...booked, format, transfers: transfers.length, skipped };
}
