// What an Akash wallet cost in one month (issue #305, step 2), from its
// bookings and its deployments (bridge `/akash/deployments`), for the
// monthly usage statement (statement.js). Pure.
//
//   - network fees: the wallet's fee bookings in the month, each with its
//     hash, AKT and euro amount as booked;
//   - top-ups: AKT burnt for ACT (Akash burn-mint, booked as a swap, #304);
//   - usage: what each deployment paid its providers in ACT. The chain keeps
//     the total per deployment, not per month: it is spread evenly over the
//     deployment's time from creation to its last settlement, and the share
//     that falls into the month is counted. ACT is a compute credit at about
//     1 USD (Akash burn-mint); its euro value is that dollar at the ECB's
//     rate of the month's last day.

import { fromMicro, micro, usageInMonth } from '@le-space/chains/akash-deployments';

/** @typedef {Record<string, any>} Rec */
/** @typedef {import('../bridge/client.js').AkashDeployment} AkashDeployment */

// The month's share of each deployment and the micro-ACT helpers are
// @le-space/chains' (akash-deployments.js), shared with the Eigenbeleg API's
// monthly consumption Eigenbeleg (Le-Space/eigenbeleg-agent#116): both say
// the same for a month.
export { fromMicro, monthRange, usageInMonth } from '@le-space/chains/akash-deployments';

/**
 * The AKT a month's top-ups burnt, as `akashMonth` totals it – for telling
 * whether a statement made before still says what the books say (a top-up
 * the chain cancelled is none any more, export/consumption.js).
 *
 * @param {{ month: string, address: string, accounts: Rec[], transactions: Rec[] }} p
 */
export const topUpsAkt = ({ month, address, accounts, transactions }) =>
	akashMonth({ month, address, accounts, transactions, deployments: [], eurPerUsd: null }).totals
		.topUpsAkt;

/**
 * @typedef {object} AkashMonth
 * @property {string} month
 * @property {string} address
 * @property {{ id: string, date: string, hash: string, akt: string, eurCents: number, memo: string }[]} fees
 * @property {{ id: string, date: string, hash: string, akt: string, act: string | null, eurCents: number }[]} topUps
 * @property {ReturnType<typeof usageInMonth>} usage
 * @property {{ feesAkt: string, feesEurCents: number, topUpsAkt: string, usageAct: string, usageEurCents: number | null }} totals
 * @property {string | null} eurPerUsd the ECB's, for ACT at ~1 USD
 * @property {string | null} rateDate
 */

/**
 * The month of one Akash wallet.
 *
 * @param {object} p
 * @param {string} p.month YYYY-MM
 * @param {string} p.address
 * @param {Rec[]} p.accounts
 * @param {Rec[]} p.transactions
 * @param {AkashDeployment[]} p.deployments
 * @param {{ rate: string, date: string } | null} p.eurPerUsd
 * @returns {AkashMonth}
 */
export function akashMonth({ month, address, accounts, transactions, deployments, eurPerUsd }) {
	const own = new Set(
		accounts.filter((a) => a.source === 'akash' && a.walletAddress === address).map((a) => a.id)
	);
	const mine = transactions
		.filter((t) => !t.deleted && own.has(t.accountId) && String(t.bookedOn ?? '').startsWith(month))
		.sort((a, b) =>
			String(a.bookedAt ?? a.bookedOn).localeCompare(String(b.bookedAt ?? b.bookedOn))
		);
	// The booked quantity, in the asset's smallest unit (AKT: 6 decimals).
	const qty = (/** @type {Rec} */ t) => {
		const units = BigInt(String(t.quantity ?? '0').replace(/^-/, '') || '0');
		const decimals = Number.isInteger(t.decimals) ? t.decimals : 6;
		return fromMicro(
			decimals >= 6 ? units / 10n ** BigInt(decimals - 6) : units * 10n ** BigInt(6 - decimals)
		);
	};
	const fees = mine
		.filter((t) => t.movement === 'fee')
		.map((t) => ({
			id: String(t.id),
			date: String(t.bookedOn),
			hash: String(t.txRef ?? ''),
			akt: qty(t),
			eurCents: Math.abs(Number(t.amountCents ?? 0)),
			memo:
				String(t.purpose ?? '')
					.split(' · ')
					.find((p) => p.startsWith('Memo: '))
					?.slice(6) ?? ''
		}));
	const topUps = mine
		.filter((t) => t.movement === 'trade' && /Akash BME/.test(String(t.swap?.via ?? '')))
		.filter((t) => Number(t.amountCents ?? 0) < 0)
		.map((t) => {
			const act = (t.swap?.got ?? []).find((/** @type {any} */ g) => g.asset === 'ACT');
			return {
				id: String(t.id),
				date: String(t.bookedOn),
				hash: String(t.txRef ?? ''),
				akt: qty(t),
				act: act?.amount ? String(act.amount) : null,
				eurCents: Math.abs(Number(t.amountCents ?? 0))
			};
		});
	const usage = usageInMonth(deployments, month);
	const sum = (/** @type {string[]} */ list) => fromMicro(list.reduce((n, v) => n + micro(v), 0n));
	const usageAct = sum(usage.map((u) => u.inMonth));
	const usageEurCents = eurPerUsd
		? Math.round((Number(micro(usageAct)) * Number(eurPerUsd.rate)) / 10_000)
		: null;
	return {
		month,
		address,
		fees,
		topUps,
		usage,
		totals: {
			feesAkt: sum(fees.map((f) => f.akt)),
			feesEurCents: fees.reduce((n, f) => n + f.eurCents, 0),
			topUpsAkt: sum(topUps.map((t) => t.akt)),
			usageAct,
			usageEurCents
		},
		eurPerUsd: eurPerUsd?.rate ?? null,
		rateDate: eurPerUsd?.date ?? null
	};
}
