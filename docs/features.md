# Features

**English** · [Deutsch](features.de.md)

What Le Space Belege does today, by category. The app shows the same list, shorter, in its consent screen (_Was Le Space Belege kann_).

## Privacy and storage

- **Passkey instead of a password.** Every record and every receipt file is sealed (AES-GCM) with keys derived from the books' root, which your passkey opens through the vault; no private key is stored on the device. See [keys.md](keys.md).
- **Local-first.** The books live in this browser (OrbitDB and Helia on IndexedDB). Le Space runs no server for them.
- **The network under your hand.** The badge in the header shows what is online. One click pauses everything; own devices and the invoicing app switch on and off one by one ([#180](https://github.com/Le-Space/belege/issues/180)).

## Keys and backup

- **More than one way in.** Add further passkeys – a security key, say – and write down 24 recovery words. Every passkey and the words open the same books, also on an empty device.
- **Backup to Aleph Cloud,** sealed before it leaves the device. After the first full backup only what is new goes up; on request Belege backs up by itself, five minutes after the last change. The card shows whether everything is backed up and how long the credits last; when they last less than 30 days, the app's header warns. See [backup.md](backup.md).
- **Restore** with a passkey or the words of these books. Belege merges and deletes nothing.
- **New keys for the books,** after a member left, say. Older backups still restore afterwards.
- **Move** into the books of another passkey, with a sealed move file.

## Payments

- **Bank transactions** from [Hibiscus](https://github.com/willuhn/hibiscus) through the bridge (allowed accounts only), **banks in Europe through Enable Banking** (your own application, through the bridge, released accounts only; [banking.md](banking.md)), **CAMT.053 statements** imported in the browser, and **company credit cards** as accounts of their own, their statements read from the issuer's CSV.
- **One fiscal year at a time**, with a year switch. Bookings that belong together (both sides of a transfer, a trade's legs, a fee) are one click apart.
- **Private payments** from the business account are marked, documented and settled ([#172](https://github.com/Le-Space/belege/issues/172)).

## Receipts

- **From everywhere:**
  - the accounting mailbox (IMAP, read-only), uploads and a shared folder the app checks every minute – the AI reads new files there only while “read at once” is on;
  - your own **Paperless-ngx** ([#318](https://github.com/Le-Space/belege/issues/318)), through the bridge (`pnpm setup:paperless`): what it added since the last fetch, when the Belege page opens and on a click. The original file is the receipt, so a mail attachment that also reached Paperless is caught as a duplicate by its bytes; a scan or photo without a text layer is read with the text Paperless recognised. While Paperless is on, Belege does not read the mailbox itself – Paperless' mail rules do – unless you switch that on, and then documents with the tags you name are left out. On a payment, _Beleg finden → Paperless_ asks Paperless' own full-text search (the search text, else the counterparty) and takes a hit over like an upload: read and linked to that payment, kept as from Paperless;
  - customer portals through a browser on the bridge's Mac: Vodafone MeinKabel, and portals of your own by recording the way once;
  - on a click, a search in the private mailbox from the booking.
- **Checked.**
  - Mails that fail DKIM/SPF wait for a confirmation, and signs of a scam are named.
  - Copies of one invoice are marked, and any receipt can be set aside.
- **E-invoices (XRechnung)** ([#160](https://github.com/Le-Space/belege/issues/160)): an XML invoice in UBL or CII, uploaded or from the mailbox, is kept as the original and read at once without AI – seller, number, dates, VAT, lines, total. It is shown as a plain view of its fields and goes into the export as the XML it came as. A **ZUGFeRD / Factur-X** PDF is read from the XML it carries, which is kept beside the PDF and exported with it; a PDF from a sender not confirmed is opened only after the confirmation. Factur-X MINIMUM and BASIC WL are read but named as no EN 16931 e-invoice.
- **Eigenbeleg:** a self-made receipt for a payment without one. For crypto it carries the hash, both addresses and the gas, with the transaction as a QR code.

## Matching

- **A score** from amount, invoice and customer number, IBAN, vendor and date. Sure pairs are linked; the rest become questions on Home.
- **No receipt needed for:**
  - own transfers between accounts, recognised by counter-booking, reference or IBAN, including twins, across chains (IBC, bridges, swaps across chains) and by hand; a question with the candidates where several counter-bookings fit, and _Umbuchung vermutet – Gegenkonto nicht importiert_ where only one side is in the books ([matching.md](matching.md#own-transfers-between-accounts-29));
  - bank fees;
  - refunds, paired with their charge;
  - dust;
  - your own rules.
- **The invoice number in the purpose decides** before vendor and date; a payment says when it names an invoice that is not in the books. Advices (direct debit advice, reminder, order confirmation, pro-forma) never take a payment and hang on the invoice they name.
- **Vendor accounts** for prepaid and collective billing: a timeline with a running balance that names what does not add up.
- **Learning:** from your links, which counterparty is which vendor, and which fees are fees.

## AI – only on a click (✦)

- **Seven places:**
  1. reading a receipt's text;
  2. _Mit KI weitersuchen_ in the private mailbox;
  3. _KI-Vorschlag_ for a receipt;
  4. _KI-Vorschlag_ for the other side of an own transfer;
  5. _Ungereimtheiten erklären_ in a vendor account;
  6. _Reise prüfen_ on a trip;
  7. _Konto vorschlagen_ for a payment's account.
- **Bulk runs:** _Alle neuen auslesen_ and _KI-Vorschläge für alle offenen Rückfragen_.
- **Your own model**, set up in the bridge: by default Ollama on your computer; a provider on the internet such as DeepSeek (China) only if you choose it. Text is redacted before it is sent – that limits what leaves, it does not make it anonymous; a local model sends nothing. Le Space runs no AI.
- **Usage in view:** tokens and cost per day, week, month and receipt. See [ai.md](ai.md).

## Crypto

- **Sources:** Kraken, and own wallets on Cosmos chains (Nym, Akash, including Akash's older history), EVM chains (Ethereum, Base, Arbitrum, OP Mainnet, Polygon; Blockscout or Alchemy) Bitcoin (xpub/ypub/zpub), Filecoin (by address, through Filfox; with USDFC and swaps on SushiSwap), NEAR (by account id, through NearBlocks; with USDC and wNEAR) and Monero (by importing the wallet's export).
- **Every booking in euros**, with the exact quantity and the rate of its day with its source:
  - CoinGecko, Kraken or the ECB (for the ruble, the Bank of Russia; for the tenge, the National Bank of Kazakhstan; else a cross rate through the ruble);
  - a DEX pool at the booking's block (Uniswap V2, V3 and V4, against ETH or USDC);
  - the trade's other side, or the burned old tokens of a migration;
  - by hand, with where the rate is from.
- **Recognised:** DEX swaps, swaps across chains, token migrations and dust, with lookalike senders named.
- **Aleph Cloud credits** as a monthly statement per account. See [crypto.md](crypto.md).
- **Filecoin Pay** (storage in Filecoin Onchain Cloud) as a monthly usage statement per wallet: what the payment contract settled with which provider out of the wallet's balance. See [crypto.md](crypto.md).
- **Daily balances** ([#1208](https://github.com/Le-Space/belege/issues/1208)): every crypto account's balance at the end of any day, in euros at the day's rate, checked against what the sources reported and against a balance typed by hand; the accounts without a balance on the day and why; one account day by day; CSV. See [crypto.md](crypto.md#daily-balances-1208).

## Pre-accounting and export

- **Every booking** gets an SKR 03 account and a BU key: suggested, confirmed by you. Your own chart of accounts can be read in.
- **VAT on Home** ([#195](https://github.com/Le-Space/belege/issues/195)): per month or quarter and for the year, the input VAT from the receipts (19 % and 7 %, by receipt date), the output VAT from the invoices of the invoicing app – when the money comes in (Ist, the default) or on the invoice date (Soll), as set under Buchhaltung – and the VAT payable or refund. An own invoice among the receipts – uploaded or from the mailbox – is recognised by the company names, the model's `[FIRMA]` mark or the own VAT ID under Buchhaltung ([#354](https://github.com/Le-Space/belege/issues/354)): its VAT counts as output VAT, never as input VAT; the receipt says so and can be set otherwise. **International and special cases** are told apart and shown with their receipts: intra-EU supplies with the lines for the EC Sales List (ZM) per period and customer VAT ID, third-country turnover, §13b in Germany, exempt turnover and intra-EU acquisitions; what cannot be told without guessing (an EU invoice without the customer's VAT ID, say) is named with a link. Foreign VAT, §13b, invoices not paid yet and invoices whose VAT the app did not send are named apart. A small business (§19 UStG) sees its turnover against the limits instead. A help for the advance return, not the return itself.
- **Every month a ZIP:** a DATEV Buchungsstapel (EXTF) for your bookkeeping, the receipts as PDFs, and a statement per account. See [export.md](export.md).
- **The GoBD:** what Belege does for them and what it does not, with a template for the procedure documentation. See [gobd.md](gobd.md).

## Travel expenses

- **Trips** ([#213](https://github.com/Le-Space/belege/issues/213)) with their receipts, the statutory meal allowances by times and countries (meals provided, the three-month rule), mileage – a family member's car flagged for the tax adviser – and hospitality bills with their split. A receipt in another currency counts in euros, by its payment, its outlay or a rate.
- **Recognised, never assigned by itself:** a travel cost's kind, route, countries and times from the reading, border crossings from the tickets; without AI, from its words in eleven languages; trips proposed by dates and route; appointments from calendar invitations (title, place and times only).
- **A monthly statement** as a numbered German PDF, booked on SKR 03 travel accounts by the legal form against the traveller's clearing account, its payout linked to it. See [travel.md](travel.md).

## Devices and working together

- **The same books on phone and computer.** A device gets them only after it proves the books' key, and only when the books know it or someone lets it in. Devices are added by QR code and removed with one click. See [device-proof.md](device-proof.md).
- **Where devices meet** ([#148](https://github.com/Le-Space/belege/issues/148)):
  - at the public Le-Space relays;
  - at a relay in your own bridge, in your own network only (`pnpm setup:relay`, WebRTC-Direct, no certificate to install);
  - without any relay, by scanning two QR codes – right in the network menu at the top; the invite is a link the phone's camera opens, and once unlocked the menu there shows the answer (on an iPhone better from the home-screen app, which keeps its books apart from Safari);
  - or all of them, with a device the books do not know yet let in only by QR or through the own bridge's relay.
- **The bridge from the phone too.** The bridge has a node of its own and is reached through the relays, also with no browser open on the computer; or an open tab on the computer passes it on to the own devices. Belege installs as an app (PWA), and the app shell works offline.
- **Members** ([#641](https://github.com/Le-Space/belege/issues/641)): a second person joins your books with their own passkey. You choose when admitting:
  - **Schreibt mit** (writes along), the bookkeeping, say: reads, writes under their own name and backs up; your bridge only if you tick it.
  - **Liest mit** (reads along), an assistant, say: reads and syncs, nothing else.

  You can take a member out at any time. See [keys.md](keys.md#members).

- **Invoicing app (UCEP):** it makes Eigenbelege for Belege and learns which of its invoices were paid. An invoice cancelled there comes with its Storno, as a pair that cancels out ([#1319](https://github.com/Le-Space/belege/issues/1319)). One paid on its payment page in USDC or bitcoin is linked to the booking that came in with that transaction ([matching.md](matching.md#an-own-invoice-paid-on-its-payment-page-in-usdc-or-bitcoin)). An invoice it issued as XRechnung comes with its XML, kept beside the PDF as the original and exported with it ([#515](https://github.com/Le-Space/belege/issues/515)).
- **A view for an AI assistant** on this computer, Claude Code say: it sees a year's payments, receipts and questions instead of working from screenshots. You choose what it sees and for how long; the bridge keeps the share in memory only and counts every read. What it reads goes to its provider as conversation content.

## Language

- **German and English** ([#192](https://github.com/Le-Space/belege/issues/192)), switched in the header at once and offline; the first visit follows the browser's language. Amounts, dates and crypto quantities follow the language. Documents for German bookkeeping stay German: the Eigenbeleg, the statements and the DATEV export.
