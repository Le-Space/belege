# @le-space/holdings

Holdings at a balance-sheet date, and the balance on every day, from the bookings: what each account holds of each asset, what it cost, and the value to recognise. For the annual accounts of a company that holds crypto ([belege#1193](https://github.com/Le-Space/belege/issues/1193)); the [Eigenbeleg](https://github.com/Le-Space/eigenbeleg-agent) web app can use the same code for a statement of holdings per address. Browser and Node; no dependency, no network, rates handed in. Integers only: quantities as `BigInt` of the smallest unit, money in cents.

It prepares figures from the books. Which method counts, and which rate, is for the company and its tax adviser to decide; this is not tax advice.

## The balance-sheet date

`cutoffAt({ date, time?, timeZone? })` turns the date into one instant: `time` the cut-off on that day (`23:59:59` by default, the end of the day), `timeZone` the books' time zone as an IANA name (`Europe/Berlin` by default). The result carries `date`, `time`, `timeZone`, `instant` (UTC, `2026-12-31T22:59:59Z`) and `ms`, the last millisecond that counts. A wall time the clock skips is read with the offset before the change; one it passes twice, with the earlier.

- `countsBy(movement, cutoff)`: a movement with a time (`at`) counts by its instant, one with only a day (`day`, a bank booking) by that day.
- `earlierDates('2026-06-30', 2024)` → `['2025-06-30', '2024-06-30']`: the dates before, for a fiscal year that ends on any day (29 Feb falls back to 28 Feb).
- `localDay(instant, timeZone)`, `isTimeZone(name)`.

## Holdings and cost

`holdingsAt({ movements, cutoff, since?, scope? })`. A movement is one booking:

```js
{ id, account: 'Wallet A', asset: 'FIL', decimals: 18,
  units: '12500000000000000000',     // signed, smallest unit
  costCents: 4013,                   // on what comes in: its euro value as booked
  at: '2026-05-01T08:00:00Z',        // or day: '2026-05-01'
  transfer: false }                  // true: an own transfer between two accounts
```

- `coin` (optional) says what the asset is where its symbol does not: any string, the same on every movement of one coin. Movements share a pool, a rate and a write-down only when they are of one coin; without `coin` the `asset` stands. Two tokens that both call themselves `XYZ` need two (`XYZ@ethereum:0x…`); one coin on two chains needs the same. Whatever is computed from such a movement carries its `coin`; `coinOf(x)` (`@le-space/holdings/coin`) gives it, or the asset. `rates`, `assets` and the pools' keys go by it.
- `decimals` may differ between the accounts of one asset (an exchange keeps 10 where the chain has 8 or 18). Everything is computed on one scale, the largest number of decimals among the asset's movements, with integers and without rounding: **no movement is left out for its decimals**, whatever the order of the list. A row and a disposal are given in their own account's decimals, a pool and a transfer in the asset's; `decimals` beside each `units` says which. To compare two of them use `onOneScale(a, b)` or `scaleUnits(units, from, to)` (`@le-space/holdings/scale`), which are exact or throw.
- The only movement left out is one that cannot be counted at all (no whole number of `units`, no date, a value that is no number): it is reported as `invalid`, with its `id`, account and asset.
- What comes in is an acquisition at its booked value: a purchase, the incoming side of a swap, a reward.
- What goes out is a disposal: a payment, a swap's outgoing side, a network fee.
- An **own transfer moves cost**: the sending side's lots travel to the receiving side, whatever value the receiving booking carries. The sides are paired by asset in time order. A send not received by the date is reported (`unpaired-out`) and is in no pool – also the last digits an exchange does not book, exactly (`units` and `decimals` on the warning) –; a receipt without a send (`unpaired-in`) comes in at its booked value.
- More going out than came in is reported (`negative`): a booking is missing or wrong. Nothing is made up for it.
- An acquisition the books hold without a euro value (`costMissing: true`, a rate not found) comes in at nothing and is reported (`cost-missing`); the disposals that take its units have no known result.

Both methods are computed side by side:

- `fifo`: first in, first out, lots in the order they were acquired (a lot that travelled keeps its place);
- `average`: the moving weighted average, each disposal at the pool's cost per unit at its moment.

`scope: 'asset'` (default) runs one pool per asset across all accounts, one item of the balance sheet; an account's share of the cost is in proportion to its quantity. `scope: 'wallet'` runs a pool per account and asset.

The result has `rows` (account, asset, `units`, `cost: { fifo, average }`), `pools` (the same per pool, and `fromPrevious`: what is still held from the date `since`, by method) and `warnings`.

## What each disposal realised

`holdingsAt` also returns `transfers`: every side of an own transfer up to the cut-off, in time order, with `side` (`out` or `in`), `units`, `paired` (how many of them have their other side in the movements), `cost: { fifo, average }` – the acquisition cost that left the sender's lots and arrived on the receiver's, the same on both sides of one quantity –, `unknown: { fifo, average }` (`negative`: more sent than held; `cost-missing`: units that came in without a value; never a guess) and `writeDown: { fifo, average }`, the earlier date's write-down that moved with them. Books that book a transfer at this cost, not at the day's value, realise nothing on it and leave nothing between its two sides. A receipt whose units carried a write-down names the accounts they came from (`from`); `valueHoldings` lists them as `moved`, for the books to move the write-down between the two ledger accounts.

`holdingsAt` also returns `disposals`: every movement out that is not an own transfer (a sale, a swap's outgoing side, a payment in crypto, a network fee), up to the cut-off, in time order. Each carries `units`, `proceeds` (its euro value as booked, in cents), `cost: { fifo, average }` (the acquisition cost of the units taken, by method) and `result: { fifo, average }` = proceeds − cost: above zero a realised gain, below a loss.

A result is never guessed: it is `null`, and `unknown` says why, when some of the units taken came in without a euro value (`cost-missing`), more went out than was held (`negative`), or the disposal itself has no euro value (`value-missing`, `costMissing: true` on the movement out). Under FIFO a result is known again once the lots without value are gone; under the average not while any such units are in the pool.

The euro values booked plus the results come to the cost of what is still held: at quantity 0 an account's euro balance and the results add up to nothing.

## Value

`valueHoldings({ holdings, rates, method?, previous? })`, `rates` by asset (by `coin` where the movements name one): `{ rate: '3.21', source: 'kraken', at: '2026-12-31T22:59:00Z', ref?, reason?, via? }`, EUR per whole unit.

For each pool and both methods: `cost`, `market` (quantity × rate), `value` = the lower of the two (strict lower of cost or market, as for current assets), `writeDown` = cost − value, `carried` (the write-down of the earlier date still on what is held from it) and `change` = value − (cost − carried): below zero a write-down to book now, above zero a write-up, which never goes beyond cost.

A write-down goes with its units. Hand `holdingsAt` the earlier date's `carry` as `previous` (with `since`; `valuationSeries` does): it is put on the lots held then – under FIFO on the lots that cost more than the value, in proportion to what they cost above it –, moves with them through an own transfer and leaves with a disposal, which reports it as `released: { fifo, average }`. `valueHoldings` then takes `carried` from the lots and lists the disposals since the earlier date that released something (`released`, summed in the totals). A disposal's `result` stays proceeds − cost; in books that booked the write-down, the result against the book value is `result + released`, and a ledger account kept at cost needs `released` back at the date: earlier value + acquisitions − cost of disposals + released + change = value. `method` (`average` by default) picks the figures of `total` and the per-asset `assets`; `byMethod` has both. Without a rate there is no value (`no-rate`) and the totals say they are incomplete.

`previous` is the earlier date's `carry`. `valuationSeries({ movements, dates: [{ cutoff, rates }, …], method?, scope? })` runs several dates, oldest first, carrying each to the next.

## Checked against a reported balance

`checkBalances({ movements, balances })`, each balance `{ account, asset, units, decimals?, at, source, ref? }` as a chain, an explorer or an exchange reports it at an instant: the bookings are summed up to that same instant and the difference given (`reported`, `booked`, `difference`, `ok`; `decimals` is the scale of the three). A balance a little after the balance-sheet date (the end of a UTC month, today) checks the books as well; a difference means a booking is missing or wrong before it.

## Every day

`dailyBalances({ movements, from, to, timeZone?, time?, balances?, accounts? })` gives each account and asset its balance at the end of every day of the period (`daysBetween`, both ends included, at most `MAX_DAYS`), in one walk over the bookings: `units` at the end of the day, `change` and `count` of the day, and `checks`, the reported `balances` whose instant falls on that day, compared as `checkBalances` does. A day ends at `time` (`23:59:59`) in `timeZone` (`Europe/Berlin`): a booking at 23:30 UTC on 31 Dec counts on 1 Jan in Berlin; a day-only booking counts on its day. **A day before an account's first booking has no balance** (`units: null`), not zero; `first` names that day. `accounts` lists accounts that have no booking at all.

`balancesOn({ movements, date, … })` is the same for one date: `rows` with a balance, and `without`, each with its `reason` – `before-first` (with `first`) or `no-bookings`. Where an account's first appearance is established (`accounts[].start`, an instant `at` or a `day`: the asset's first transaction on its chain, the first entry of an exchange's whole ledger, a person's statement), the reason tells the two cases apart: `not-yet` – the account did not exist on the date, nothing is missing – or `history-missing` – it had appeared by then and the books have no booking that early (`start` names the day; `noBalanceReason(date, first, start)`).

A reported balance may carry a `reason` (`source: 'manual'`, a balance typed by hand); the check keeps it.

```bash
pnpm --filter @le-space/holdings test   # Node, and the same scenario in Chromium
```

AGPL-3.0-or-later.
