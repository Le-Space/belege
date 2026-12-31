# @le-space/pay

Taking a payment, for Le Space's tools: what an amount costs in the asset the payer chose, where to send it, and whether it arrived. The [Eigenbeleg](https://github.com/Le-Space/eigenbeleg-agent) API sells its documents with it, and other services can take payments with the same code.

It keeps no state, sells nothing and names no price: prices, routes, texts and records are the caller's. Fetch, clock, endpoints and keys are handed in. Amounts are integers of the smallest unit (`bigint`) or decimal strings, never floats.

| Import                      | Runs in       | What                                                                                                 |
| --------------------------- | ------------- | ---------------------------------------------------------------------------------------------------- |
| `@le-space/pay`             | browser, Node | quotes, networks, payments, addresses, ElectrumX, and `decodeInvoice`, in one import                 |
| `@le-space/pay/quote`       | browser, Node | an amount in an asset at a rate, rounded up, with a validity                                         |
| `@le-space/pay/btc-quote`   | browser, Node | the BTC/USD rate of the moment                                                                       |
| `@le-space/pay/networks`    | browser, Node | Bitcoin and Doichain: address formats, fee limits, servers, explorers                                |
| `@le-space/pay/electrum`    | browser, Node | a connection to an ElectrumX server over WebSocket                                                   |
| `@le-space/pay/stablecoins` | browser, Node | the dollar token per network; units of it as an x402 price                                           |
| `@le-space/pay/lightning`   | browser, Node | BOLT11 invoices, x402's request binding and proof for Lightning, a receive-only client for phoenixd  |
| `@le-space/pay/redact`      | browser, Node | keys out of log lines and errors                                                                     |
| `@le-space/pay/x402`        | **Node only** | the server's side of x402: networks, schemes, facilitators, the relayer's gas, Lightning as an offer |
| `@le-space/pay/testing`     | browser, Node | a chain and a Lightning node in memory, for tests                                                    |

## An amount in another asset

```js
import { createQuote, quoteHolds, unitsFor } from '@le-space/pay';

unitsFor({ cents: 1190, rate: '90000', decimals: 8 }); // 13223n: 11.90 EUR in satoshis at 90,000 EUR per BTC
unitsFor({ amount: '11.90', rate: '0.92', decimals: 6 }); // 12934783n: the same in USDC at 0.92 EUR

const quote = createQuote({
	cents: 1190,
	rate: '0.92',
	decimals: 6,
	validSeconds: 900,
	source: 'where the rate is from'
});
// { units, rate, source, at, validUntil }: keep it with the order
quoteHolds(quote); // until validUntil; { graceSeconds } for a payment on its way
```

`rate` is what one whole coin or token costs, in the currency of the amount, as a decimal string. The result is the least number of units that covers the amount: rounded up, in integers, never below one. Anything that is no amount or no rate throws.

`satsFor('$0.005', '90000')` is the same for a dollar price in satoshis. `createBtcQuote({ fetch, now, log })` reads Kraken's last trade (`api.kraken.com`), keeps it for 60 seconds at most, and answers `null` rather than an old rate. Another address that answers like Kraken's ticker goes in as `url`.

## Bitcoin and Doichain

```js
import { BITCOIN, checkPayment, paymentUri, receiveAddresses, withServer } from '@le-space/pay';

const address = receiveAddresses(BITCOIN, zpub)(7); // the order's own address, from the account's public key
paymentUri(BITCOIN, { address, amount: quote.units, label: 'Bestellung 7' }); // bitcoin:bc1q…?amount=…&label=…
```

- `receiveAddresses(network, zpub)` gives the native SegWit addresses a wallet shows for the account (BIP84). A private key is refused.
- `checkPayment({ network, server, txid, address, amount, minConfirmations })` says whether a transaction pays that address at least that amount, and how deep it is. A transaction that can still be replaced does not count.
- `buildPayment` signs a payment from a key's own address, `broadcast` sends it. The key signs and nothing else: it is in no result and no error.
- The server is an ElectrumX server over WebSocket. For Doichain four are named (`big-parrot-60.doi.works`, `ugly-bird-70.doi.works`, `pink-deer-69.doi.works`, `itchy-jellyfish-89.doi.works`), and a checkpoint tells the valid chain from the other one. For Bitcoin none is: the caller names it. A server sees the script hashes it is asked for and the caller's IP address.
- `explorerUrl` in an answer is a link for a person (`mempool.space`, `doi-explorer.le-space.de`); the package never opens it.

## x402 on a server

```js
import { x402HTTPResourceServer } from '@x402/core/server';
import { createX402 } from '@le-space/pay/x402';
import { assetAmount } from '@le-space/pay/stablecoins';

const x402 = await createX402({
	networks: ['eip155:8453'],
	evm: { payTo: '0x…', relayerKey } // relayerKey: read by the caller, from where it keeps its secrets
});
const routes = {
	'POST /pay/*': {
		// a dollar price ('$0.005'), units of the token, or a function of the request that gives either
		accepts: [
			x402.accept('eip155:8453', async (context) =>
				assetAmount('eip155:8453', await unitsOf(context.path))
			)
		]
	}
};
const http = new x402HTTPResourceServer(x402.server, routes); // or @x402/express's paymentMiddleware
```

| Network                            | Token | Who verifies and settles                                                                                                                                      | Who pays the gas         |
| ---------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| `near:mainnet`, `near:testnet`     | USDC  | this server                                                                                                                                                   | its relayer              |
| `eip155:8453` (Base)               | USDC  | this server; with an API key of Coinbase's (`cdp`), their hosted facilitator (`api.cdp.coinbase.com`), which screens both addresses and may decline a payment | its relayer, or Coinbase |
| `eip155:1` (Ethereum)              | USDC  | this server                                                                                                                                                   | its relayer              |
| `eip155:314` (Filecoin)            | USDFC | this server                                                                                                                                                   | its relayer              |
| `hedera:mainnet`, `hedera:testnet` | USDC  | a hosted facilitator (`api.blocky402.com`, `api.testnet.blocky402.com`, or another by `hedera.facilitatorUrl`)                                                | the facilitator          |

- **Checked at the start:** a setting that is missing or wrong throws before anything listens. The error names the setting by the environment variable Le Space's services read it from (`PAY_TO_EVM`, `EVM_RELAYER_KEY`, …) and never its value; the package itself reads no environment.
- **Only what is used:** `@x402/core` is needed for this subpath, `@x402/evm` and `viem`, `@x402/near`, `@x402/hedera` (each `^2.33.0`, viem `^2.48.11`) only for a network that is configured. They are optional peer dependencies, so the server and this package share one copy.
- **What a payer reads** (`guardFacilitator`): a reason code or a fixed text, never an error of a node or a facilitator; those go to `log`, without keys. `reasons` names texts of the caller's own that may pass.
- **The relayer's gas** (`createRelayerWatch`): reads the balance of `x402.gasRelayers`, tells `onChange` when it falls below a warning line, and takes a network out of the 402 below a pause line. The wording and the way of a notice are the caller's.
- **Lightning** (`createLightning`): an invoice per request as one more offer of the 402, paid to the caller's own node through a credential that can only create invoices. The body bytes must be kept (`keepBody`). `createLightningStore` keeps one file per payment, so a proof counts once; it holds no preimage, no invoice and no payer.

Hosts this subpath contacts, besides the two facilitators above: the RPC of each configured network. For NEAR that is `near.rpcUrl` or the default of `@x402/near`; for an EVM network `evm.rpcUrls`, else Alchemy (`*.g.alchemy.com`) where a key is given, else the chain's public RPC as viem names it. `evm.fetch` is used for the EVM RPCs. x402's own clients (NEAR, the hosted facilitators) take no fetch and use the process's.

What the caller keeps: the prices and what they are for, the routes and their description, the invoices and the books, and the decision which networks to offer.

```bash
pnpm --filter @le-space/pay test   # Node, and the same scenario in Chromium
```

The tests use made-up keys, rates and orders, BIP84's and the Lightning scheme's published test vectors, and chains, nodes and facilitators in memory; nothing goes to the network. Hedera's own scheme is not installed here (92 packages come with it): the tests hand in a stand-in, and Eigenbeleg's API tests the real one through this package.
