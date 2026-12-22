# @le-space/classify

What a blockchain movement is for the books, shared by Le Space's tools – [Belege](https://github.com/Le-Space/belege), the [Eigenbeleg](https://github.com/Le-Space/eigenbeleg-agent) API and web UI. Runs in a browser and in Node; whatever it needs from a network is handed in.

The rule ([eigenbeleg-agent#116](https://github.com/Le-Space/eigenbeleg-agent/issues/116)): a self-issued receipt (_Eigenbeleg_) only where value was **consumed** and nobody invoices. Everything else is documented by the account statement (_Kontoauszug_), as a bank statement documents a bank's fees and interest.

| Kind                                                          | Document                       |
| ------------------------------------------------------------- | ------------------------------ |
| Network fee                                                   | statement only (like a fee)    |
| Staking or mining reward                                      | statement only (like interest) |
| Own transfer, bridge                                          | statement only                 |
| Swap, wrap                                                    | statement only                 |
| Refundable deposit, escrow, a deposit into an own balance     | statement only (an asset)      |
| Payment for a service consumed (a name, storage, compute)     | **Eigenbeleg**                 |
| Payment to someone who invoices (an account without contract) | statement only; ask for theirs |

## The contract heuristic

`classifyEntries(entries, { own, contracts })` gives every `LedgerEntry` (`@le-space/ledger`) a verdict: whether it is a candidate for an Eigenbeleg (`eigenbeleg`), the `step` that decided it, and the `reason` in German and English for the CSV and the document. An outgoing payment (`transfer`, `call`) is excluded step by step:

1. the recipient is an own address (`own`, all accounts of the books or the request) → own transfer;
2. something comes back in the same transaction: **another asset** → a swap, wrap or deposit (`exchange`); **the same asset** from the recipient → a refund, netted (`refund`; wholly refunded: nothing paid);
3. the recipient is a known contract (below): `swap`, `wrap`, `bridge`, `payment-account` → the statement's (`known`); `service` → consumption, by name;
4. wholly refunded later by the same recipient in the same asset, among the entries given → netted (`refunded`);
5. the recipient holds no code → a payment to a person or a company, who may invoice (`no-contract`);
6. what remains – value that went to a contract for good and brought nothing back – is a **candidate for consumption** (`contract`).

Whether an address holds code is handed in as `contracts` (address → boolean); an address not in it is `unchecked` (no Eigenbeleg, the reason says so). `contractsToCheck(entries, { own })` lists the addresses step 5 needs, each once; `lookUpContracts(addresses, hasCode)` asks them a few at a time, with `evmHasCode(address, { url, fetch })` (`eth_getCode`) or `nearHasCode(account, { url, fetch })` (`view_account`'s code hash). The endpoint and its key are the caller's.

It is never certain – a contract may belong to a company that invoices – so every line carries its reason, and a person can drop one. `kindReason(entry)` gives the reason for a kind the statement documents without the heuristic.

## Known contracts (MIT)

`known-contracts/<chain>.json` (`ethereum`, `base`, `near`, `filecoin`): per contract its `address` (EVM in lower case), `name`, `kind`, the `project`'s site, the `source` the address was read from and the date it was `checked`. **This folder is under the MIT licence** ([known-contracts/LICENSE](known-contracts/LICENSE)), so that any wallet or bookkeeping tool can take it; the code is AGPL-3.0-or-later. `knownContract(chain, address)` finds one (mainnet).

Additions by pull request, each with a link to the project's **own** documentation or deployment file as its source. No addresses from explorers' label databases. The test checks the format, a source per entry, lower-case EVM addresses and no address twice.

```bash
pnpm --filter @le-space/classify test   # Node, and the same scenario in Chromium
```

AGPL-3.0-or-later; `known-contracts/` MIT.
