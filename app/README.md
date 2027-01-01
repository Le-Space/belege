# @belege/app

The belege web app: SvelteKit (Svelte 5, static adapter, SPA), all data in the browser.

```bash
pnpm dev          # from the repo root
pnpm test:unit    # vitest, Node
pnpm test:e2e     # Playwright, Chromium with a virtual passkey (PRF)
```

This README covers the architecture, the interface, bank import, receipts and matching. The
other areas – crypto wallets, travel, export, sharing, the phone – are in
[docs/features.md](../docs/features.md).

## Architecture

- **Identity = passkey.** A WebAuthn passkey is the identity: its P-256 key gives the DID
  (`did:key:…`, via `@le-space/orbitdb-identity-provider-webauthn-did`). Create a passkey, or
  restore on a new device from the authenticator alone; the credential (public data only) is kept
  in `localStorage` so a reload only has to unlock.
- **Encryption at rest, from the passkey.** On every unlock the passkey is asked for its PRF output
  (one prompt). HKDF-SHA-256 derives from it the AES-GCM key every database is sealed with
  (`info = belege/db-key/v1`) and the database names (`belege/db-name/v1:<collection>`), so an
  address cannot be guessed from the DID; receipt files get a key of their own
  (`belege/blob-key/v1`). So is the books' secret (`belege/books-secret/v1`). Nothing derived is stored. No PRF, no data: there is no plaintext fallback.
- **The books write as themselves (#496).** OrbitDB signs every entry as the books' own identity,
  an Ed25519 key from the books' secret (`createSecretSigner`), the root of each collection's
  access controller (`src/lib/store/books-access.js`). The passkey signs nothing for OrbitDB; its
  DID is shown and is the `author` of every record.
- **No private key at rest.** The books' key is made again at every unlock and lives in a
  session-only keystore (`src/lib/session-identities.js`); the libp2p peer key is a fresh Ed25519
  key per session with no datastore to land in (`src/lib/network.js`). The keystore database an
  earlier build wrote (`belege/orbitdb/keystore`) is deleted at unlock. What stays in
  `localStorage` is public: the credential (id, public key, DID, PRF input) and flags; books from
  before #496 may still have the passkey's signature over their earlier identity
  (`webauthn-identity-proof:*`). Passkey prompts: create 2, unlock 1, restore on a new device 3.
- **Persistent storage.** Helia on `LevelBlockstore`/`LevelDatastore` (IndexedDB
  `belege/helia-blocks`, `belege/helia-data`), OrbitDB logs under `belege/orbitdb`; no keystore.
- **Data layer** (`src/lib/store/`): sealed OrbitDB documents databases `transactions`,
  `receipts`, `partners`, `accounts`, `settings`, `matches`, `questions`, `events`, `travel`, indexed by a ULID `id`; every record has `createdAt`, `updatedAt`,
  `deleted` (soft delete) and `author` (DID); money in integer cents. `sealed-documents.js` keeps
  an index of the newest version of every record (docs/performance.md); the stock documents
  database seals as well since `@orbitdb/core` 4.0.3, but walks the log on every read.
- **Offline unless device sync is on.** By default libp2p runs with gossipsub for OrbitDB but
  no transports, no bootstrap and no discovery (`src/lib/network.js`).
- **Installable (PWA, issue #141).** `static/manifest.webmanifest`, icons from `static/favicon.svg`
  (`node scripts/pwa-icons.mjs`, needs Inkscape), and a service worker (`src/service-worker.js`,
  rules in `src/lib/pwa/cache-rules.js`) that caches the app shell of one version and nothing with
  data: the bridge, relays and every API go to the network. It is registered by
  `src/lib/pwa/pwa.svelte.js` (not by SvelteKit, not in the dev server): a new version waits for
  "Neu laden", since switching under an open session would lock the books. Offline, the page still
  loads and the books unlock from this browser.
- **Own devices** (`src/lib/sync/`, issue #123): a switch on the consent screen, off by default
  and per device. When on, the next unlock starts an online node: WebSocket to the Le-Space
  relay, a reservation there, WebRTC for the direct connection. Its peer key is derived from the
  PRF answer and a per-device salt (`belege.device-salt`). Every device of one passkey opens the
  same sealed databases, so OrbitDB replicates them; the relay sees ciphertext only. Devices
  write themselves into the settings (`device:<peer id>`) and dial the ones they know every 30 s;
  the first one is added under Integrationen → Eigene Geräte, by scanning the other's QR code
  (`belege-device:<id>`, read with the browser's `BarcodeDetector`; the image stays on the device) or
  by pasting its id. "Entfernen" soft-deletes the device's record: every device hangs up on it and
  its connection gater refuses it, and the removed device switches its own sync off once it learns
  (switched on there again later, the newer switch wins). It ends syncing, not access: whoever holds
  the passkey can open the books. Once a device is
  connected directly, every database's sync restarts once, because OrbitDB exchanges heads only
  once per peer, and what a relayed exchange lost comes then. The blocks behind the heads come over the
  books' Bitswap, through a relay too; receipt files never go through a public relay
  (`src/lib/sync/books-bitswap.js`). Nothing is
  redacted between own devices.
- **The desktop's bridge for own devices** (`src/lib/sync/remote-bridge.js`, issue #142): with
  "Bridge dieses Rechners für eigene Geräte freigeben" (a flag in that browser, from the next unlock),
  the device-sync node offers the UCEP extension `belege-bridge`. Its one command `request` forwards a
  fixed list of reading and asking routes to the own bridge with the desktop's token – no pairing,
  setup, shares, portals or deleting – and only for devices in the book's device list. On another
  device the bridge client tries 127.0.0.1 first and then a connected own device that serves the
  extension (`bridgeFetch`); the token never leaves the desktop. UCEP's limits hold (64 KiB request,
  1 MiB answer direct, 64 KiB relayed, 60 s); the bridge's own node states a request of up to
  1 MiB in its manifest, which the app reads and sizes long calls by (`sync/bridge-limit.js`,
  #976).
  `e2e/device-sync.spec.js` runs two browsers of one passkey through the test relay; since a
  virtual authenticator does not carry the PRF secret across contexts, E2E builds read a fixed
  PRF answer from `globalThis.__belegeTestPrf`.

Several files are ported from [Le-Space/simple-todo](https://github.com/Le-Space/simple-todo)
`apps/invoice01`; each says so in its header, with what changed.

## Interface

- **Look**: the Le-Space brand tokens and layout of Le-Space/simple-todo `apps/escrow01`
  (`src/app.css`), light and dark (`.dark` on `<html>`, chosen in the header). Two brand values
  miss WCAG AA for text and are adjusted there; `src/lib/contrast.spec.js` checks every text pair.
- **Consent first** (`src/lib/ConsentModal.svelte`): on a first visit, before the passkey. Plain
  sentences for everyone, the technical detail only with "Technisch" (`technical-view.js`).
  "Verstanden" stores the flag `belege.consent`; the footer and "Nur dieses Gerät" reopen it.
  Bump `CONSENT_VERSION` in `consent.js` when what it says changes.
- **Strings** live in `src/lib/i18n/de.js`; English is one more file of the same shape.
- **Footer**: "Gebaut mit Le Space", the build commit and its instant (from `git log`, in the
  reader's zone, UTC on hover) and "Quellcode" linking to this repository.

## Bank import

- **Hibiscus through the bridge** (`src/lib/bridge/`, `src/lib/bank/hibiscus-sync.js`): pair on
  Integrationen with the code the bridge prints; the token goes into the sealed `settings`
  collection. A sync asks for 90 days the first time, then from a week before the last sync.
- **CAMT.053** (`src/lib/bank/camt.js`): parsed in the browser with `DOMParser`; the account comes
  from the statement's IBAN, kept only as its last four digits and a hash.
- **No duplicates** (`src/lib/bank/import.js`): matched by source, account and source id, else by a
  fingerprint of account, date, amount, purpose and counterparty (the bridge computes the same),
  with a repeat count so two identical bookings on one day stay two. Re-imports update changed
  bookings and skip the rest; soft-deleted bookings do not come back.
- **Zahlungen**: months with count and receipt coverage, bookings by day, search, account filter,
  "Nur ohne Beleg"/"Alle".
- The E2E spec `e2e/bank-import.spec.js` runs a fake Hibiscus and the real bridge in test mode.

## Receipts

- **Sources** (Belege page): "E-Mails abrufen" asks the bridge for the mails to the accounting
  address in the chosen months (default: this month and the last) and imports every PDF or image
  attachment as one receipt, and a mail without one as a receipt of its text; parts already
  imported are not downloaded again. "Belege hochladen" (button or drag & drop) and "Ordner
  freigeben" (File System Access API, Chromium only; the handle is kept unencrypted in IndexedDB
  `belege/folder`, read permission is asked again each session) add files.
- **Sealed files** (`src/lib/receipts/blob-store.js`): a file is sealed with AES-GCM under the blob
  key (HKDF `belege/blob-key/v1` from the PRF answer, a fresh nonce per file), cut into 1 MiB raw
  blocks, and listed by a dag-cbor root block in Helia's blockstore; the root CID is the record's
  `fileCid`. No block holds plaintext; reads never go to the network.
- **Records** (`receipts`): `source` (`mail`/`upload`/`folder`), `sourceRef`, `mailId`,
  `receivedAt`, `from`, `subject`, `excerpt`, `fileCid`, `fileName`, `mime`, `size`, `sha256` (of
  the plaintext, for dedup), `authVerdict`, `outgoing`, `confirmedByUser`, `extraction` (the LLM's
  JSON), `extractionModel`, `extractionError`, `vendor`, `amountCents`, `currency`, `documentDate`,
  `invoiceNumber`, `status` (`neu`, `ausgelesen`, `rückfrage`, `zugeordnet`, `ignoriert`), plus the
  common fields. No duplicates by `sha256`, soft-deleted ones included.
- **Auslesen**: the PDF's text layer (pdf.js via unpdf, `isEvalSupported: false`) goes to the
  bridge with subject, sender and file name as hints; the bridge redacts, asks the LLM, checks the
  answer. The file never leaves the browser. "Alle neuen auslesen" runs them one by one.
- **Unverified senders**: a mail whose sender did not pass DKIM/SPF (and that is not from Sent)
  comes in as `rückfrage` with a warning; it is neither previewed nor read until confirmed, and
  the bridge checks the same on its side.
- **View**: sources with counts, receipts by month ("Ohne Datum" last), search (vendor, amount in
  both spellings, date, invoice number, file), status badges ("Nicht zugeordnet" once read), page 1
  of a PDF on a canvas, images as they are, a mail's text.
- The E2E spec `e2e/receipts.spec.js` runs a fake IMAP server with a synthetic mailbox, a fake LLM
  and the real bridge in test mode.

## Matching

`src/lib/matching/`, pure except `engine.js` and `actions.js`. It began as a phase-0 spike (in git history, [docs/phase-0.md](../docs/phase-0.md)).

- **Score** (`score.js`) of a receipt against a booking: amount 40 (absolute cents, same
  currency), invoice number in the purpose or end-to-end id 50, customer number 20 (both with
  separators stripped, at least 5 characters), vendor IBAN 15 (full, or the last four digits),
  vendor name 20 (word overlap without legal forms; 10 when the name only shows in the purpose),
  date window 10 (invoice date −5 … due/debit date +10; +30 for our own invoices without a due
  date), −30 more than 60 days outside it, −40 for the wrong direction. Our own invoices (vendor =
  our company name) and credit notes expect incoming money.
- **Sure** at ≥ 90 and 30 ahead of every rival – the receipt's other bookings and the booking's
  other receipts – so equal monthly amounts are only taken when the invoice number decides.
  Otherwise a question with up to three candidates (≥ 40). Payment reminders never take a booking
  and never block their invoice.
- **No receipt needed** (`classify.js`), in this order: own rules ("Eigene Anweisungen":
  counterparty/purpose contains → ignore with a reason, or private), bank fees (booking type
  Abschluss, Entgelt, Mehrwertsteuerbelastung – the statement is the receipt), own transfers
  (counterparty IBAN typed in as ours, or a CAMT account's IBAN by its hash, or a Hibiscus
  account's last four digits together with the counter-booking on that account, or our company
  name → 1360), loans (a person's mark on the booking first of all; else "Darlehen", "Kredit" or
  "Tilgung" in the purpose, or a lender set up by the person and a word of repayment).
- **Records**: `matches` (`transactionId`, `receiptId`, `score`, `reasons`, `state`
  `auto`/`confirmed`/`rejected`) and `questions` (`kind` `unsure-match`/`missing-receipt`/
  `unknown-sender`, `receiptId`, `transactionId`, `candidates`, `state` `open`/`answered`,
  `answer`), sealed like everything else; `transactions.receiptId`, `transactions.noReceipt` and
  `receipts.status` (`zugeordnet`) follow them.
- **Engine** (`engine.js`): after a sync or CAMT import, a mail fetch, reading receipts, saving the
  instructions, and on "Abgleich starten" (Home). Idempotent (a second run writes nothing). It
  never overrides a person: confirmed stays, a rejected pair ("Zuordnung lösen", "keiner davon")
  is never proposed again, answered questions stay answered; open ones that no longer apply are
  closed as settled.
- **Interface**: Zahlungen shows coverage per month, "Nur ohne Beleg" and badges; a click opens the
  booking with its receipt and preview, other payments to the same counterparty, "Beleg
  zuordnen", "Zuordnung lösen", "Kein Beleg nötig" and "Im privaten Postfach suchen" (the bridge's
  `/mail/search`: the counterparty's first telling word, the amount, the booking day ± 14 days;
  only on that click, only the hits are read; a hit is imported sealed, read and matched). Home
  has the "Beleg-Agent" card with open questions and progress; `/rueckfragen` answers them.
  "Eigene Anweisungen" live under Integrationen.
- The E2E spec `e2e/matching.spec.js` runs fake Hibiscus, fake IMAP (with a receipt billed to the
  personal address), fake LLM and the real bridge.

## Transparency: how things happen

Two things happen that a person should be able to follow, and they are different:

- **The AI reads receipts, nothing else.** "Auslesen" sends a receipt's text to the bridge's
  `POST /extract`; the bridge redacts it and asks the LLM for the fields (vendor, amount, dates,
  invoice number). The answer carries what was done (bridge/README.md), and the receipt keeps it
  in `extractionInfo` (model, second attempt and why, duration, tokens of every attempt,
  redactions by kind) and `extractionSent` (the redacted text exactly as it was sent), sealed.
  The Belege detail shows "Ausgelesen mit deepseek-flash · 1,4 s · 812 Tokens · 7 Stellen
  geschwärzt", the second attempt when there was one, and, folded, "An die KI gesendet
  (geschwärzt)".
- **The app matches, by points.** Matching is `src/lib/matching/` alone, deterministic, no LLM.
  `explain.js` turns the stored reasons and score into German: the Zahlungen detail says "Warum
  diese Zuordnung?" ("Betrag gleich (−15,46 EUR) · Rechnungsnummer … im Verwendungszweck ·
  Anbieter … · Datum passt – 140 Punkte, automatisch zugeordnet" / "von dir bestätigt"), which
  rule made a booking need no receipt ("Eigene Umbuchung: Das Gegenkonto ist dein Konto ···1234"),
  and for an open question the candidates with their points. "Technisch" adds the points per
  reason and the thresholds.
- **Integrationen → "KI – Beleg-Auslesen"**: provider host, models, "API-Key: eingerichtet ✓ /
  fehlt", the number of redaction terms, the mail server id of the sender check (or "nicht
  gesetzt"), the last extraction and the totals (calls, tokens) from the log; all from the
  bridge's `GET /llm/status`, which never carries the key. **No key entry in the browser**, by
  decision: a key in the page is readable by any script that ever runs there. The key stays in
  the bridge's keychain and is changed with `pnpm setup:llm`; model choice and terms too.
- **Verlauf** (`/verlauf`, from Home and the footer): the sealed `events` collection
  (`src/lib/activity/`), newest first, filters Auslesen / Abgleich / Abruf / Entscheidungen, each
  entry linking to its receipt and booking. Written by the actions themselves: bank sync and CAMT
  import (counts), mail fetch (window, counts), uploads and folder imports, a changed sender
  verdict, each extraction, a matching run (a manual one always, an automatic one only when it
  changed something), and each decision (confirm, link, unlink, reject, no receipt and back,
  confirm sender, an answer, an upload onto a booking). An event holds ids and numbers; field
  names that could carry a secret or a receipt's text are refused.
- **Grace period**: a booking without a receipt becomes a "Fehlender Beleg" question only once it
  is older than N days (Eigene Anweisungen, default 7, 0 = at once; a booking of 1 September is
  asked about from the 9th). Until then it counts as uncovered and shows "wartet noch (x Tage)".
- **Home**: "Abgleich starten" shows where it is and then "12 zugeordnet · 3 Rückfragen · 8 ohne
  Beleg-Pflicht", with a link to the Verlauf.

## One booking, one click further

- **Portal öffnen** (`matching/portal.js`): when the purpose names the vendor's portal
  ("www.vodafone.de/meinkabel") or a partner record has a `portalUrl`. Only a written-out host with
  a known top-level domain, always https, no query; never `javascript:`, `data:`, an IP,
  `user:password@` or an e-mail address. The host is shown; the link opens a new tab with
  `rel="noopener noreferrer"`.
- **Beleg hochladen und dieser Zahlung zuordnen** (`receipts/attach.js`): a file picked or dropped
  onto the detail view is stored like any upload (sealed, deduplicated), read, and linked to that
  booking as `confirmed` even with few points; the points are shown, and another amount or an
  invoice number missing from the purpose is warned about.
- **Ordner jetzt prüfen** (`receipts/folder-watch.js`): with a shared folder, the detail view
  checks it on a click, and the session every 60 s while the page is visible – only new paths are
  read, only with permission already granted (the timer never asks), new files are read and
  matched.

### Gaps

- **Images**: the app itself has no OCR. A scan or photo that comes from Paperless-ngx is read
  from Paperless' OCR text (`receipts/extract.js`); one uploaded, mailed or taken from a folder is
  stored and shown, but not read ("Bild – Auslesen folgt"). Scanned PDFs without a text layer and
  without Paperless' text are marked the same way.
- **HTML-only invoices**: a mail without an attachment is read from its first 2 KB of text only;
  longer HTML invoices lose their tail, and tables lose their layout.
- **Portal downloads**: "your invoice is online" mails only link to a vendor portal. Vodafone
  MeinKabel has a connector (Integrationen → Kundenportale, see
  [bridge/README.md](../bridge/README.md#kundenportale)); for every other portal the receipt still
  has to be downloaded by hand ("Portal öffnen") and uploaded onto the booking.
- **Tables**: pdf.js glues table rows together (docs/phase-0.md); dates in tables can be read
  wrong.
- **Matching**: an invoice paid in instalments carries several payments until they add up to it
  (`matching/instalments.js`, [docs/matching.md](../docs/matching.md)); a booking can carry
  several receipts, the list shows the first. Card payments on a card statement from a second bank
  match once that statement is imported. Four digits of a Hibiscus account
  count as ours only with the counter-booking; enter full IBANs under "Eigene Anweisungen"
  otherwise. Private-mailbox hits are imported only by hand.
- The folder watch skips a path it imported before, so a file replaced under the same name is not
  read again; it runs only while the app is open.
- The Verlauf keeps every event; there is no pruning yet.
