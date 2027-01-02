// SPDX-License-Identifier: AGPL-3.0-or-later
// @le-space/rates: the euro rate of a day – the price at 00:00 UTC
// (CoinGecko's daily snapshot, else Kraken's daily open, else Kraken's first
// trade at or after midnight), the ECB reference rate for currencies (Bank of
// Russia, National Bank of Kazakhstan where the ECB has none), and a token's
// DEX pool at the booking's block where nobody prices it. Every answer names
// its source and moment. `fetch` and the keys are handed in. Aleph Cloud
// credits, priced in USD by Aleph, have their own rule (aleph-credits.js); an
// asset nobody quotes (DOI) a reference value set by hand (reference-rate.js).
export {
	CBR_CROSS_CURRENCIES,
	COINGECKO_PLATFORMS,
	ECB_CURRENCIES,
	ECB_FIRST_DAY,
	MAX_POOL_DEVIATION,
	MAX_RANGE_DAYS,
	NO_RATE,
	RATE_SOURCES,
	RateError,
	TARGET_CURRENCIES,
	createRateService,
	invert,
	toDecimal
} from './rates.js';
export {
	DEX_CHAINS,
	MIN_POOL_EUR,
	POOL_COMPARE_MINUTES,
	createDexRates,
	decimalOf,
	ethPerToken,
	multiplyRates,
	quotePerToken,
	v4PoolId,
	virtualReserve
} from './dex-rate.js';
export {
	ALEPH_LIST_PRICE_USD,
	alephCreditPrice,
	alephPurchase,
	alephCreditsInEur,
	plain
} from './aleph-credits.js';
export { referenceRate, withReferenceRates } from './reference-rate.js';
// The closing rate at a balance-sheet date: by hand, a stablecoin's peg, or the market at the cut-off minute.
export { USD_PEGGED, closingRate, closingRates } from './closing-rate.js';
// Rates already found, for completed days (#1106). Kept in a file by
// `@le-space/rates/rate-store-file` (Node only, not exported here).
export {
	RATE_STORE_ECB_PER_CURRENCY,
	RATE_STORE_PER_SOURCE,
	RATE_STORE_VERSION,
	createRateStore
} from './rate-store.js';
