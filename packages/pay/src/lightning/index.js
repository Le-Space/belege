// SPDX-License-Identifier: AGPL-3.0-or-later
// Bitcoin over Lightning: a BOLT11 invoice decoded and checked, an invoice tied to one HTTP
// request (x402 `exact` on `lnbtc`), the check of a paid proof, and a node that only creates
// invoices. The server's part, which offers and redeems them, is x402/lightning.js.
export { DEFAULT_EXPIRY, InvoiceError, decodeInvoice } from './bolt11.js';
export {
	BindingError,
	DOMAIN,
	PROFILE,
	headerValueHash,
	httpBinding,
	isHttpParams,
	jcs
} from './binding.js';
export {
	ASSET,
	NETWORKS,
	PAYMENT_FLOW,
	PAY_TO,
	SCHEME,
	SKEW_SECONDS,
	TRANSFER_METHOD,
	checkProof,
	consumptionKey,
	invoiceProblem,
	networkOf,
	preimageProblem
} from './proof.js';
export { ReceiverError, phoenixdReceiver } from './phoenixd.js';
