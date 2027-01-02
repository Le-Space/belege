# Performance

How the books behave as they grow, measured. German: [performance.de.md](performance.de.md).

## The benchmark

`pnpm --filter @belege/app bench:books` (`BENCH_SIZES=1000,10000` by default) builds the E2E build, opens it in Chromium with a virtual passkey, writes made-up books through the real store (`window.__belegeE2E.bench`, only in E2E builds) and times what the app does with them. Every name and amount is invented. Results land in `app/bench/results/<date>-<size>.json`. It is not part of CI: at today's speed, 10 000 bookings take hours.

The books per size _n_: _n_ bookings over a year on two accounts, about 0,6 _n_ read receipts (80 % of them for a booking), _n_ Verlauf entries, and a re-sync that updates the newest tenth of the bookings once.

## Baseline, 26 September 2026 (before any fix)

1 000 bookings, 590 receipts, 1 000 events. Intel i9-9880H (8 cores), headless Chromium; another test suite ran on the machine at the same time, so the times are somewhat high.

|                                                    |                             |
| -------------------------------------------------- | --------------------------- |
| write 1 000 bookings / 590 receipts / 1 000 events | 15 s / 13 s / 26 s          |
| update the newest 100 bookings                     | 15 s (145 ms each)          |
| `refresh()` (all lists, every classification)      | 7,9 s; 1,9 s after matching |
| read the newest / the oldest booking               | 0,1 s / 1,1 s               |
| update the oldest booking                          | 2,4 s                       |
| **first matching run**                             | **18 min**                  |
| unlock to Home                                     | 4,6 s                       |
| IndexedDB                                          | 11 MB (no receipt files)    |

A micro company reaches 1 000 bookings in one to two years.

## After the first fixes of #78

Same books (1 000 bookings), same machine, nothing else running. `app/bench/results/2026-09-26-1000-*.json`.

|                                | baseline | refresh once after a burst | + id index in `SealedDocuments` |
| ------------------------------ | -------- | -------------------------- | ------------------------------- |
| **first matching run**         | 18 min   | 3.1 min                    | **24 s**                        |
| `refresh()`                    | 7.9 s    | 1.4 s                      | **24 ms**                       |
| update the newest 100 bookings | 14.5 s   | 1.9 s                      | **1.0 s**                       |
| read the oldest booking        | 1.1 s    | 0.8 s                      | **< 1 ms**                      |
| update the oldest booking      | 2.4 s    | 1.4 s                      | **10 ms**                       |
| write 1 000 bookings           | 15 s     | 8.6 s                      | 9.3 s                           |
| unlock to Home                 | 4.6 s    | 3.5 s                      | 3.0 s                           |

- **Refresh once after a burst:** a write schedules `refresh()` 250 ms after the _last_ write (at the latest every 2 s during a long burst), not 100 ms after the first; nothing during a matching run, which refreshes when it ends; a refresh asked for while one runs runs once more afterwards instead of side by side.
- **The index:** `SealedDocuments` walks the log once, on the first read, into key → newest version, and keeps that up to date with its own writes; an entry from elsewhere (replication) makes the next read walk again. Reads hand out copies.
- **Changes at the same time:** building the index also tells which records two devices changed at the same time (`store/concurrent.js`), without a second read. In Node that takes less than 0.12 s for 50 000 made-up entries of three devices in which every one of 10 000 records is affected. With 2 500 sealed entries the build took the same with and without it (median 0.41 s). It was not measured separately in the browser.
- Still open: writing (about 9 ms a record: sign, encrypt, IndexedDB), the one walk of every log at unlock, and matching (24 s at 1 000 is still all pairs) – the next steps of #78.

## Opening the books (#1110)

`pnpm --filter @belege/app bench:startup` (`STARTUP_TX=10000`, `STARTUP_RC=2000`, `STARTUP_RUNS=2` by default) writes made-up books – 10 000 bookings over 24 months on twelve accounts, 2 000 receipts in three versions each (imported, read with about 3 KB of text, linked), 1 600 matches, 6 380 Verlauf entries; about 25 000 log entries, 96 MB of IndexedDB without receipt files – reloads the page, unlocks and times the click until Home shows its numbers. Same machine as above.

| unlock to Home | `main` | index from the log's hash set, blocks read in batches |
| -------------- | ------ | ----------------------------------------------------- |
| run 1          | 19.4 s | 5.9 s                                                 |
| run 2          | 18.2 s | 6.0 s                                                 |

- Almost all of an unlock is the first read of every collection: `SealedDocuments` builds its index from the whole log, every version ever written. Keys, storage, the node, the identity and opening the nine collections take about half a second together.
- That read was bound by IndexedDB, not by the sealing: each entry a block read through Helia – `has`, then `get`, two transactions – and the log followed one entry at a time. Opening both seals and decoding is about a tenth.
- Now the index is built from the log's own set of entry hashes, the blocks read from the LevelBlockstore 500 in one transaction (`store/block-reader.js`) and opened 64 at a time, then ordered as the walk orders them (`sealed-documents.js`). Reading in parallel through Helia alone gained little: the collections were already read side by side, and two transactions per block were the limit.
- Reading the hash set's blocks 64 at a time through Helia, without the batches, gave 13.2 s and 12.0 s (`2026-12-08-startup-10000-parallel-index.json`); on `main` the same books took 13–19 s across the day's runs.
- Next (#1110): a sealed snapshot of each index, so an unlock reads one blob per collection and the entries since.

## Why

- `SealedDocuments` has no index: `get` walks back from the heads, `all` walks the whole oplog with every superseded version; each entry is an IndexedDB read, an AES-GCM decrypt and a CBOR decode. The oldest record costs ten times the newest.
- Every write schedules `refresh()` 100 ms later, and the next write schedules it again: while an import, an extraction or a matching run writes, the app re-reads every collection about ten times a second. Writing becomes quadratic.
- Matching writes every match and question one by one (each update first scans for the old version) and pairs all open receipts with all open transactions without pre-selection.

What to change, in this order, each measured against this baseline: #78 (refresh once after a burst, an id index in `SealedDocuments`, matching candidates by amount and date). Beyond the browser: #79.
