# Accounts and the monthly DATEV export

_Deutsch: [export.de.md](export.de.md)_

Once a month, Belege makes one ZIP for the bookkeeping: the month's bookings as a **DATEV Buchungsstapel** (EXTF CSV) for import into your **bookkeeping**, and the receipts as files. The ZIP is made in the browser and downloaded; nothing goes to a server, and nothing goes to the language model.

```
DATEV_2026-09.zip
├── HINWEIS.txt                             the notice confirmed before the download (NOTICE.txt in English)
├── DATEV/EXTF_Buchungsstapel_2026-09.csv   Windows-1252, for the import
├── Belege/2026-09-001_Kabelnetz_Beispiel_GmbH.pdf
├── Belege/2026-09-002_….pdf
├── Belege/2026-09-003_Aleph_Cloud_Eigenbeleg.pdf  a month's consumption Eigenbeleg (see below)
├── Kontoauszuege/KA-2026-09-1200_Konto_A.pdf     one statement per account with a booking in the month
├── Kontoauszuege/KA-2026-09-1340_Kraken_BTC.pdf
└── Uebersicht_2026-09.csv                  UTF-8, for people: every booking, its account, receipt number, how the receipt was linked
```

The statements can be left out on the export page; they are in by default. A private payment from the business account adds its note as `Aktennotizen/<date>_<counterparty>_<id>.txt`, its document (#172). A package with test bookings in it is named `TEST_DATEV_…`, one of sample bookings only `BEISPIEL_DATEV_…`: neither is for the books.

An e-invoice (XRechnung, #160) goes into the ZIP as the XML it came as, `Belege/<number>_<vendor>.xml`: for an e-invoice the XML is the original to keep. A ZUGFeRD / Factur-X invoice goes in as its PDF and, under the same number, its embedded XML. So does an invoice the invoicing app issued as XRechnung: its PDF, and its XML as the original (#515).

A receipt that is a mail without an attachment (a shop's receipt written in the mail itself) is kept as the mail was received, sealed like any file (#288): `Belege/<number>_<vendor>.eml` goes into the ZIP, and beside it a PDF made from it – sender, day, subject and the mail's whole text (the plain-text part, else the HTML part turned into text; never its HTML). A receipt imported before Belege kept the original has only the excerpt taken at the fetch, at most about 2,000 characters; it gets its original when its mail is fetched again, or with _Original holen_ in the receipt, as long as the mail is still in the mailbox – the receipt says when it no longer is. Until then the PDF is made from the excerpt and says when that was cut, and the overview names the PDF as made from the mail. The bridge hands out a whole mail only when it was sent to the accounting address.

## Before the export

1. **Ledger accounts of the bank accounts** – _Einstellungen → Buchhaltung (DATEV)_: for each bank account the number it has in your bookkeeping ("Sachkonto"). The field shows 1200, 1210, … (SKR 03) as a placeholder only.
2. **Header values** – same place: Beraternummer and Mandantennummer (defaults 1001 and 1, usual for a company doing its own books – check what your bookkeeping expects), the month the fiscal year starts (January), the Sachkontenlänge (4).
3. **An account for every booking** – in each booking under _Konto_. The app suggests, you confirm with _Übernehmen_:
   - own transfer → **1360** Geldtransit, bank fee → **4970** Nebenkosten des Geldverkehrs, both without a BU key;
   - a swap of one asset for another (`crypto-swap`: a DEX trade, a swap across chains, two legs linked by hand) → **1360** too, each leg, without a BU key: the legs offset there, and what is left on 1360 is the difference between them. Two legs of the same euro value on two ledger accounts are exported as one line between them, like an own transfer; the outgoing leg is a disposal all the same and gets its [result line](#crypto-disposals-the-realised-gain-or-loss-1224) (#1233). What counts as an own transfer, and so goes on 1360 without the model: two of our accounts by IBAN, counter-booking or reference (the two legs of a Kraken trade share one), an exchange's withdrawal to an own wallet (same hash, or the wallet's address), a bridge or IBC transfer between own wallets, an address marked as own money at an exchange or custodian. Where the other side is neither in the books nor known as ours, nothing is guessed: no suggestion. Tokens delegated to staking (`crypto-stake`) and a token migration get no suggestion – 1360 would not balance for an unbonding, which returns without a transaction;
   - a reward that came in – staking or earn on an exchange, a staking or mining reward on an own wallet → **2700** Sonstige Erträge; a purchase of Aleph credits (the payment Aleph names for it, `docs/crypto.md`) → **4960** Mieten für Einrichtungen; both without a BU key. Both accounts are set under _Einstellungen → Buchhaltung (DATEV)_ – which one is right is for the tax adviser. Neither has a receipt to learn from: confirming another account on such a payment makes it the setting's account from then on;
   - a private payment from the business account or its repayment → the account of the legal form (#172); wages, payroll tax, contributions and tax payments → their account where one is known (#233); a travel statement's line → its account (#213);
   - _gelernt_: the account you gave this vendor last time (found by the receipt's vendor or the counterparty on the statement);
   - otherwise nothing: pick from the SKR 03 list (search by number or name) or type any 4–8 digit number.

   The BU key comes from the linked receipt: VAT 19 % → 9, 7 % → 8 on money out; 19 % → 3, 7 % → 2 on money in; `reverse_charge` → 94 on money out, none on money in; no key without VAT, with several or foreign rates, or on an Automatikkonto (8400, 8300). Without a receipt, the key learned for the vendor. The keys can be changed in the settings.

   **A private share** (#935): a payment that is partly private use – a telephone or internet bill – takes a percentage and an account under _Konto_ ("Privatanteil … % auf Konto …"). The export then writes **two bookings that add up to the payment**: the business part on the expense account with the BU key, the private part on the share's account without a key, so no input tax is deducted on it; both with the payment's date and receipt number, and a Buchungstext that says which part it is. Empty means the whole payment is business. The share is suggested: what you confirmed for this vendor last time (also "whole"), else the books' rule under _Einstellungen → DATEV_ – one percentage for a landline or fixed internet connection, one for mobile and everything else, and the account – applied to bills whose payment or receipt names such a service. The rule is off until a percentage and an account are set. The percentages and the account are your tax adviser's to decide; the app picks neither.

The export page lists what is missing. **It exports only when every booking of the month has a confirmed account and every bank account its ledger account.** It also waits for a rate on every crypto booking (no euro amount without one, #162; a rate by hand without its origin is only named), for every booking to belong to a bank account of the books, and for books without sample data beside the month's real bookings – in whichever month the sample lies, since its purchase, loan and closing rate would reach the year-end lines. Fees and transfers are no exception: their suggestion is automatic, but it is confirmed – one click, _Konten aus Umbuchung, Bankgebühr und Reisekostenabrechnung übernehmen_, does all of them, travel statements' accounts included. (The alternative, a setting that takes automatic accounts unconfirmed, was left out: one more switch, and a wrong classification would reach the books unseen.) One exception, confirmed by the person (#305): a wallet's **network fees** – the chain itself names them a fee, a cent or so for every transaction it sends – can be put on their account once for all, with _Für alle Netzwerkgebühren übernehmen_ in a fee's account block. Every network fee not confirmed yet takes the account, and so does each one a later sync brings; _Regel aufheben_ takes it off those again, while a fee confirmed by hand keeps its own. Bank and exchange fees are not covered. Bookings without a receipt, receipts linked to nothing (not in the ZIP), copies of receipts already linked, and receipts whose sender is not yet confirmed (not in the ZIP) are warnings: the export goes, but have a look.

### Optional: a suspense account for bookings without an account (#323)

Pre-assignment stays the default. Where a booking is still unclear at the month's end, the export can put it on a **suspense account** instead of waiting, as is common when a batch is imported without every contra account settled:

- **Setting:** _Einstellungen → Buchhaltung (DATEV) → Sammelkonto für Buchungen ohne Konto_, an account number, empty by default. Belege suggests none: which account (in SKR 03 usually one of the transit or unclear items) is for the tax adviser to say.
- **Export page:** _Buchungen ohne Konto auf das Sammelkonto … exportieren_, offered only with that setting, off by default, remembered in this browser.
- **On:**
  - a booking without a confirmed account no longer blocks; the check list warns how many go onto the suspense account;
  - each goes into the batch against that account, **without a BU key**, its Buchungstext starting with `Ungeklärt:`; its receipt goes into the ZIP as usual;
  - the overview marks it _auf Sammelkonto, umbuchen_; the Verlauf counts them.
- **Unchanged:**
  - an own transfer whose other side is in the books goes against that bank's ledger account, as always;
  - a bank account without its ledger account still blocks;
  - bookings without a receipt stay a warning.

The suspense account carries no input VAT and no expense account: the VAT return and the profit are right only once it is re-booked, and it must be empty by the year-end. Which account, and who re-books, is to be agreed with the tax adviser. This is no tax advice.

### The notice before every download (#1053)

The export is still in development: it is not checked for every constellation and not certified by DATEV. Above the download button the page says so, and asks for every export: _Ich prüfe den Export selbst, bevor ich ihn weitergebe._ Without the tick the button stays disabled; after a download the tick is gone again. Check the ZIP, and after the import into DATEV the bookings, for completeness and correctness yourself, or have your tax adviser check them.

Each confirmation is kept in the books' sealed settings with the version of the text, the time, the month and the app's release – never in this browser's storage – and so goes into every backup and to every own device. Le Space has no server and keeps no copy. The copy that travels with the export is `HINWEIS.txt` (`NOTICE.txt` in English) in the ZIP: the same text, the month, when the ZIP was made, the app's release and when the notice was confirmed.

**Report an error**: _Fehler melden_ beside the button opens your mail program with a mail to belege@le-space.de. Filled in are only the month, the app's release and how many bookings and receipts each check counted. No amount, name or purpose goes in by itself; what you add is up to you.

### Optional: invoice and payment as two bookings (#934)

Off by default: one line per payment, as described above. Under _Einstellungen → Buchhaltung_, _Rechnung und Zahlung getrennt buchen (offene Posten)_ makes an **invoice that comes before its payment** two bookings:

|         | Belegdatum         | Amount        | Konto                                               | Gegenkonto            | BU key            | Belegfeld 1        |
| ------- | ------------------ | ------------- | --------------------------------------------------- | --------------------- | ----------------- | ------------------ |
| invoice | the invoice's date | the invoice's | Kreditoren 70000 (our own invoice: Debitoren 10000) | the confirmed account | the confirmed one | the invoice number |
| payment | the booking day    | the payment's | the bank's ledger account                           | 70000 / 10000         | none              | the same           |

- _Leistungsdatum_ on the invoice line is the end of the receipt's service period where it has one. DATEV takes it only together with _Datum Zuord. Steuerperiode_ (column 116), the day that decides the VAT period (#1241): for an own invoice the day of the supply, for a supplier's invoice the later of the supply and the invoice date (input VAT needs both). DATEV says the Leistungsdatum is to be used in agreement with the tax adviser – confirm this choice with them.
- Belegfeld 1 is the invoice's own number, so DATEV can clear the open item; characters the field does not take become "-". The receipt's number in the ZIP is then in _Beleginfo – Inhalt 1_. Without a usable invoice number both lines carry the ZIP's number.
- A difference between invoice and payment (a discount, a fee, a price change) stays on the personal account, to be booked in the bookkeeping.
- Input VAT always goes with the invoice line. Our own invoices with VAT on payment (_Ist_, the default of _Versteuerung_) carry _Abw. Versteuerungsart_ "I".
- Which receipts: an invoice in euros dated before the day of its payment, not paid by card or PayPal and not marked as paid. Advices are no invoices. A receipt of the payment's own day stays one line.
- The invoice line goes into the stack of the **invoice's month**, the payment line into the payment's. An invoice paid in a later month is in its month's stack once the payment is linked and its account confirmed; the check list says so when a payment's invoice line lies in an earlier month (export that month again if it went out before) and when a later payment still lacks its account.
- The personal accounts are one collective account each, 70000 "Diverse Kreditoren" and 10000 "Diverse Debitoren" with a Sachkontenlänge of 4, changeable in the settings. A personal account has exactly one digit more than the ledger accounts in DATEV, so the defaults follow the Sachkontenlänge: 700000 / 100000 with 5, and so on (zeros at the end, as DATEV lengthens account numbers; #1241). A ledger account put there instead stays as typed – decided until the tax adviser decides. Meant for books with a balance sheet; cash-basis accounts (EÜR) need no open items.

Off, the export is byte for byte what it was before the setting existed (`app/src/lib/export/invoice-bookings.spec.js`).

### Optional: only the crypto bookings (#294)

A bookkeeping program that reads the bank accounts itself (bank import, HBCI, PSD2) cannot read wallets or exchanges; Belege's bank bookings would arrive there twice. The export page's choice _Buchungen_ has three options, and this browser remembers it:

- **Alle Buchungen** (the default): as described above, byte for byte the same as before the choice existed (`app/src/lib/export/crypto-scope.spec.js`).
- **Nur Krypto-Buchungen**: only the bookings on own wallets and exchange accounts – their payments, fees, rewards, swaps, euro deposits and withdrawals. An own transfer between a crypto account and a bank account goes in on the crypto side **against Geldtransit** (1360, or what your chart of accounts calls Geldtransit, 1460 in SKR 04), not against the bank's ledger account: the program that reads the bank books the bank's side itself, and against the bank's ledger it would be booked twice there. Book the bank's side there against the same Geldtransit account, and Geldtransit evens out. In the package alone it stays open by design: the overview says so on the line (its other side is not in the package and must be booked against Geldtransit <number> there); the check list does not count it as an open transfer and nothing blocks. A transfer between two crypto accounts stays one line, from the lower ledger account, against the other's ledger. Only the receipts linked to these bookings go into the ZIP, plus all of the month's consumption Eigenbelege (Aleph, Filecoin Pay, Akash – always crypto), numbered after the bookings' receipts as with all bookings, also in a month of usage without a top-up; only the crypto accounts' statements; and the checks look at these bookings only: a bank booking without an account does not block. The ZIP and its overview are named `DATEV_2026-09_Krypto.zip` and `Uebersicht_2026-09_Krypto.csv`.
- **Ohne Krypto**: the opposite – the bank accounts only, a transfer to a wallet or exchange on the bank's side against Geldtransit (the wallet's or exchange's side is booked against it where the crypto bookings are), no consumption Eigenbelege. `…_ohne_Krypto.zip`.

Receipt numbers stay unique across all three: a receipt keeps the number its first export gave it. With invoice and payment as two bookings, an invoice goes in with its payment's account: an invoice paid from a wallet is in the crypto package, one paid by the bank is not. The Verlauf names the choice. _Offene Posten_ below are not filtered: an invoice paid by the bank that is still open stays open, whichever package goes out.

### A fee and its VAT as two bank lines (#927)

Some banks charge VAT on their account fees and book the settlement as **two lines on the same day**: the fee, net, and beside it the VAT on that fee, whose purpose names the rate and the net amount (made up: _Abschluss per 31.10._ −12,34 € and _19 % Umsatzsteuer auf EUR 12,34_ −2,34 €). Together they are one invoice of 14,68 € gross.

**How Belege recognises the pair**, by a plain rule: both bookings on the same account, money out, in euros, on the same day or a day apart and in the same month; one purpose names a tax word (USt, Umsatzsteuer, MwSt, VAT), a rate and an amount; the other booking has exactly that amount; and the tax is rate × net within a cent. Without a rate in the purpose, the ratio gives it. Only 19 % and 7 % count, the rates the books have keys for. Never by words alone, and never when more than one booking fits: what the rule does not match exactly is left to you.

The payment then shows _Gebühr und Umsatzsteuer gehören zusammen_ on both bookings, with the sum and the rate, and two ways to book them:

| Way                     | Fee                                 | VAT line                       | In the export                            |
| ----------------------- | ----------------------------------- | ------------------------------ | ---------------------------------------- |
| one booking (suggested) | 4970 with the input VAT key (9 / 8) | 4970 with the same key         | **one line**, the gross amount, with key |
| two bookings            | 4970 without a key                  | 1576 (7 %: 1571) without a key | two lines                                |

Why: a key on the net fee alone would take 19 % out of 12,34 € once more – DATEV would make 10,37 € expense and 1,97 € tax, with the 2,34 € on top. The fee alone on 4970 gives the input tax away. One gross line with the key is one invoice as DATEV expects it; the two lines apart are correct as well, but the input tax has no base amount there, and some offices get a note for a direct posting on a tax account. **Which of the two is for your tax adviser to decide.**

- The accounts come from the fee's own suggestion (a learned or confirmed account, else 4970 for a bank fee) and from your chart of accounts by name (SKR 04: 6855 and 1406 / 1401); the keys from _Einstellungen → DATEV_.
- Books that deduct no input tax (Kleinunternehmer) get only one way: both lines as expense, no key, nothing joined.
- The joined line goes on the later of the two days, with the fee's text and "inkl. 19% USt", the fee's receipt (or the statement) in Belegfeld 1. The bank's balance and the statement do not change: the bank statement in Belege keeps both lines as the bank booked them; only the Buchungsstapel joins them.
- _Paar aufheben_ gives back two plain bookings without an account; _Kein Paar_ keeps the rule from suggesting these two again. A pair you confirmed is not touched by the rule.
- With _Nur Krypto-Buchungen_ or _Ohne Krypto_ (#294), the pair follows the scope of its account: both lines sit on the same account, so both are in the package or neither is.
- A booking without such a pair is exported byte for byte as before (`app/src/lib/export/vat-pair-export.spec.js`).

### The day of a chain or exchange booking (#1236)

A wallet's or an exchange account's booking that has a moment (a block's time, the exchange's ledger time) belongs to the day that moment has in the books' time zone – the one of the Bestandsliste's cut-off (_Bestände zum Stichtag_ → settings, default Europe/Berlin) –, not to the UTC day its source names. Month, fiscal year and _Belegdatum_ follow it: a movement on 31.12. at 23:30 UTC is booked on 01.01. in January's export. The export and the Bestandsliste so count the same movements up to the balance-sheet date (§ 252 Abs. 1 Nr. 5 HGB). It holds at every month's end, not only the year's. A bank booking keeps the bank's day.

- The monthly and yearly statements list by the same day. A source's month-end balance is taken at the end of the UTC day; it is carried to the end of the books' day by the movements booked in between, so start, bookings and end still fit and a missing movement still shows as a gap.
- The day's rate of a booking is unchanged: it is the one stored with it (its moment's, or its UTC day's).
- **A month exported before this version** can differ by the movements in the last hour (in summer: two hours) of its last UTC day: they are in the following month now, dated its first day. Export both months again if there were any, or tell the tax adviser which lines moved.
- Tests: `app/src/lib/holdings/books-day.spec.js`.

### The write-down and write-up of crypto holdings at the balance-sheet date (#1221)

The export of the **fiscal year's last month** (not the bank-only package) adds the Bestandsliste's write-down and write-up (_Krypto-Bestände zum Stichtag_, see [crypto.md](crypto.md)) to the Buchungsstapel. The same lines are a download of their own on that page (_DATEV-Buchungen Ab-/Zuschreibung_, `EXTF_Buchungsstapel_Bewertung_BL-<date>.csv`). Code: `app/src/lib/holdings/datev-lines.js`.

|            | Belegdatum             | Konto                                   | Gegenkonto                       | Belegfeld 1        |
| ---------- | ---------------------- | --------------------------------------- | -------------------------------- | ------------------ |
| write-down | the balance-sheet date | the crypto account's ledger account (H) | the write-down account (expense) | `BL-<date>/<rows>` |
| write-up   | the balance-sheet date | the crypto account's ledger account (S) | the write-up account (income)    | `BL-<date>/<rows>` |
| release    | the balance-sheet date | the crypto account's ledger account (S) | the realised-gain account        | `BL-<date>`        |

- **The same figures as the list**, no second computation. With the scope _per asset_ (the default), one line per asset and ledger account: all accounts holding an asset on one ledger account give one line, the asset's change. Spread over several ledger accounts, each gets the sum of the list's own rows on it (its _Ab-/Zuschreibung_ column, which the list splits by units held), so every line can be ticked off against printed rows. With _per wallet_, one line per row.
- _Buchungstext_: `Abschreibung FIL 31.12.2026 BL Z. 1+2`; a closing rate set by hand adds `; Kurs manuell: <reason>` (cut at 60 characters), and the whole reason is in _Beleginfo – Inhalt 2_. _Beleginfo – Inhalt 1_: `Bestandsliste BL-<date>, Zeile 1, 2`.
- **The two accounts** are saved in _Einstellungen → Buchhaltung (DATEV)_, prefilled with a proposal (SKR 03 4880 / 2715, SKR 04 6270 / 4915, or the accounts the imported chart names for a write-down on and write-up of current assets); see [below](#the-accounts-of-these-lines-one-place-booked-only-once-saved-1230). Which is right is the tax adviser's call.
- **Release of an earlier write-down** (#1232): units written down at the balance-sheet date before and gone since – sold, swapped, paid with – had a book value below their cost, but their disposal's result is booked against cost ([above](#crypto-disposals-the-realised-gain-or-loss-1224)). Without more, the loss would be counted twice and the ledger account stay below the list's value. So the write-down goes with the units: on the lots held at that date (under FIFO on those that cost more than the value, in proportion), through own transfers, and out with a disposal. One line per asset and ledger account books the sum back at the balance-sheet date, in the fiscal year of the disposals: _Buchungstext_ `Auflösung Abschr. Abgänge FIL 31.12.2026`, against the account of a realised gain, so it needs those two accounts saved as well. After it, the ledger account equals the list's _Ansatz_; an asset sold altogether ends at nothing. It is booked here and not with the disposal because it needs the closing rates of the date before, which only the Bestandsliste asks for. Whether the tax balance sheet follows the write-down, and with it this line, is the tax adviser's call.
- **A write-down that went with transferred units** (#1234): an own transfer is booked at cost ([below](#own-crypto-transfers-at-acquisition-cost-1234-1235)), so a write-down made on its units at the date before stays on the sender's ledger account – below nothing once the units are gone – and the receiver's stands above the list's value by it. One line per asset and pair of ledger accounts moves it after the units at the balance-sheet date: _Buchungstext_ `Umbuchung Abschr. Vorjahr FIL 31.12.2026`, the receiver's ledger account (H) against the sender's, _Belegfeld 1_ the list's number; no income and no expense, so it needs none of the accounts above. None where both accounts share a ledger account. The Bestandsliste (page and PDF) names the amount. Not covered: units on their way across a balance-sheet date (sent before it, received after) – the list reports them as not received, and their write-down is not carried over that date; settle such a case with the tax adviser.
- **Nothing is booked** before the cut-off has passed, while a closing rate (or an earlier date's rate whose write-down is carried) is missing, while an account holding crypto has no ledger account, or while the two accounts were never saved; the download says why.
- **Each line once per file**: the lines follow from the list and carry its number and rows as their key; a key goes into one Buchungsstapel once. That holds **within one file only**: a new export is the whole batch again, and imported into DATEV a second time every line is there twice (#1240). Import either the month's export or the separate file, not both, and delete the old batch in DATEV before importing a new export ([below](#a-month-exported-again-what-was-exported-is-kept-1238)).

### Crypto disposals: the realised gain or loss (#1224)

A crypto booking goes out at the euro value of its day – an own transfer at the cost of its units ([below](#own-crypto-transfers-at-acquisition-cost-1234-1235)). When units leave other than by an own transfer – a sale, a swap's outgoing side, a payment in crypto, a network fee booked on its own – the export adds **one line per disposal** for the difference to their acquisition cost (by the books' method, FIFO unless _Einstellungen → Buchhaltung (DATEV)_ says the moving average; see [crypto](crypto.md#realised-gain-or-loss-of-a-disposal-1224)):

- on the disposal's day, with its Belegfeld 1;
- _Konto_ the asset's ledger account, _Gegenkonto_ the gain account (S, the ledger account rises) or the loss account (H, it falls), no BU key;
- Buchungstext `Kursgewinn FIFO Abgang 5 FIL` / `Kursverlust gl. Durchschnitt Abgang 5 FIL`; the overview names the value booked, the cost and the method.

One line per disposal, not one per month: each result stays next to the booking it comes from and can be checked against it. The lines are derived from the books every time: from unchanged books an export made again gives the same lines and never one more in the file. Books that changed since – a booking found later with an earlier date, a rate valued again, another cost method – give other results; the export page then names the difference to what was exported ([below](#a-month-exported-again-what-was-exported-is-kept-1238)). A result of 0 gives no line. A disposal whose cost is not known (something came in without a rate, more went out than was booked, or it has no rate itself) gets **no line, never a guess**: the check list names it (_Krypto-Abgänge ohne bekannte Anschaffungskosten_), as a hint, not a blocker. Months exported before keep what they had; export them again to add the lines.

**The accounts** are saved beside the method, prefilled with the account of that name in your chart of accounts (_Erträge_ / _Verluste aus dem Abgang von Gegenständen des Umlaufvermögens (außer Vorräte)_), else **2725 / 2325** (SKR 03) or **4905 / 6905** (SKR 04) – a crypto asset is not a currency, its disposal is the realisation of an asset (#1237). Until they are saved, the lines are held back: the check list names the disposals (_Krypto-Abgänge mit Kursgewinn oder -verlust: ihre Buchung wartet …_), and the export goes without them (#1230, below). These are proposals to confirm with the tax adviser, not the right accounts for every company.

**A trade on an exchange** (#1247): its two legs share the exchange's reference and are recognised as an own transfer between the two exchange accounts, so they are exported as one line between the two ledger accounts. The leg that gives a crypto asset away – a sale against euros, crypto against crypto – is a disposal all the same and gets its result line on that asset's ledger account; the leg that comes in is an acquisition at its value. Only what moves between two accounts of the same asset (wallet ↔ exchange, spot ↔ earn, a bridge), or an own transfer whose other side is not in the books, is no disposal. Before this fix such a sale got no result line: export a month with one again to add it.

### Own crypto transfers: at acquisition cost (#1234, #1235)

An own transfer of a crypto asset between two of our accounts – exchange to wallet, wallet to wallet, spot to earn – **realises nothing** and is exported at the **acquisition cost of the units it moves**, not at the euro value of its day. The cost is what the books' method gives those units (FIFO unless the moving average is chosen), in the Bestandsliste's pool (per asset or per wallet): it comes from `@le-space/holdings` (`transfers`), the code the Bestandsliste and the realised results compute with (`app/src/lib/holdings/transfers.js`).

- **Both sides carry the same amount**, whatever each was valued at on its day: one line between the two ledger accounts, or – two sides in two months, also across the fiscal year's end – each side in its month against Geldtransit, which is even once both months are booked. Nothing stays on Geldtransit, and no balancing line is written.
- **The ledger accounts keep carrying acquisition cost.** At the day's value, the price gain up to the transfer moved from the sender's ledger account to the receiver's. At cost, the crypto ledger accounts of an asset add up to the cost the Bestandsliste lists; with one ledger account per asset, or with the scope _per wallet_, each ledger account equals its rows. With the scope _per asset_ and several ledger accounts for one asset, the list splits the asset's cost over its accounts by their units, so a single ledger account need not equal its rows – with or without a transfer.
- **Traceable**: the line's _Beleginfo_ says `Umbuchung zu Anschaffungskosten (FIFO); Tageswert 90,00 EUR`, the overview names the method and the day's value, and the account's statement – the line's receipt – shows the same cost, marked _AK_ in the rate column ([Monthly statements](#monthly-statements)). The booking itself keeps its day's value and rate in the payment list: that is what moved, at the market.
- **Cost not known** (units that came in without a rate, more sent than was booked, or a counter-booking in the same asset that the holdings do not count as a transfer): **no line at a guess, and no fallback to the day's value**. Both sides are held back – they are not in the Buchungsstapel – and the check list names them (_eigene Krypto-Umbuchungen ohne bekannte Anschaffungskosten_), as a hint, not a blocker; the overview lists them as not in the stack. Add the missing rate or booking and export the month again.
- **A network fee paid in the asset** is no part of the transfer's amount: booked on its own, it is a disposal of those units – an expense at its day's value, with its realised result ([above](#crypto-disposals-the-realised-gain-or-loss-1224)).
- **Fewer units arrive than were sent** (a bridge kept some, and no fee booking says so): the two sides carry different costs, each goes against Geldtransit, and the cost of the units that did not arrive stays there. The Bestandsliste reports them as sent and not received; book them out in the bookkeeping as what they were.
- **The other side not in the books** (own money at an exchange or custodian Belege does not read, a payment contract): what goes out leaves at cost, and Geldtransit carries that cost – the check list says it stays open. What comes in from there is, for the books, an acquisition at its day's value.
- **What stays at its value**: a trade's leg against euros or another asset, also where the two legs are paired like a transfer (a Kraken trade, by its reference) – the euros paid or received are the amount; and every transfer of euros.
- **One rule, and what a confirmed account means** (#1256): what counts as an own transfer that moves cost is decided in one place (`app/src/lib/holdings/books.js`, `ownTransferRule`), and the Bestandsliste, the realised results, the export and the statements all ask it: a crypto booking **recognised** as an own transfer whose other side is the same asset on another own account, or is not in the books. It goes by the recognition, not by the account the booking was confirmed on (decided on #1256): FIFO and the statements cannot disagree.
  - Confirmed on **Geldtransit** (or what the chart calls so), or **directly on the other own account's ledger account** (1341 against 1340): the pair is one line between the two ledger accounts, as above.
  - Confirmed on **another account**: the booking keeps that account as its _Gegenkonto_ and is booked there **at cost** – the holdings moved the cost, so the ledger account must too. Its other side then cannot pair with it and stays on Geldtransit by the same cost. The check list names both sides (_eigene Umbuchungen, bei denen eine Seite auf ein anderes Konto als Geldtransit bestätigt ist_), the overview and the statement say it on the line. If it is a transfer, set the account to Geldtransit; if it is none – a payment, a withdrawal that only looked like a transfer – undo the link between the two bookings: it is then a disposal at its day's value with its result. Until one of the two is done, an expense or private account would carry acquisition cost, not the value of the day: **check such a line with the tax adviser.**
  - Confirmed on **Geldtransit without being recognised** as a transfer (two sides never linked): the holdings know no transfer, so the booking keeps its day's value – what goes out is a disposal with its result, what comes in an acquisition. The statement says so on the line and the check list names it (_Krypto-Buchungen auf Geldtransit, nicht als eigene Umbuchung erkannt_); link the two bookings to make it a transfer at cost.
  - **A trade's outgoing leg whose other side is not in the books** (the exchange's euro account, or the other asset's, is not set up) and that was said to be an own transfer: it goes out at cost like a transfer, so **no result is known**. The statement calls it _Handel_, says why there is no result, the year's statement keeps its _Realisiertes Ergebnis_ and names what is missing, and the check list lists it. Add the exchange's other account to the books.
  - Months exported before this differ in exactly these lines: a transfer confirmed on another account stood at its day's value and stands at cost now; the comparison with the last export shows it as changed (#1238). Books where every own transfer was confirmed on Geldtransit export byte for byte as before.
- **A written-down position**: the transfer stays at cost – the month's export does not know a write-down. The write-down goes with the units; where the two accounts have different ledger accounts, the export of the fiscal year's last month moves it after them ([above](#the-write-down-and-write-up-of-crypto-holdings-at-the-balance-sheet-date-1221)).
- **Months already exported** carry such transfers at the day's value. Exported again, they differ in exactly this: every own crypto transfer at cost with its Beleginfo, a pair that was two lines against Geldtransit now one line between the two ledger accounts, and the same amounts on the statements. Every other line is unchanged, and a second export of the new kind is byte for byte the same. In a bookkeeping that holds the old lines, replace the month's stack, or re-book the difference per transfer – the unrealised gain that was moved to the other ledger account, and what was left on Geldtransit – with the tax adviser.

### The accounts of these lines: one place, booked only once saved (#1230)

The realised gain and loss (#1224), the write-down and write-up at the balance-sheet date (#1221) and the exchange difference of bank accounts in another currency (#1222) each need two accounts. All six are in _Einstellungen → Buchhaltung (DATEV)_, beside the cost method, in the group _Jahresabschluss: Krypto und Fremdwährung_; the Bestände page links there and holds no account fields of its own.

- **Prefilled with a proposal**: the account of that name in your imported chart of accounts (_Erträge/Verluste aus dem Abgang von Gegenständen des Umlaufvermögens_, _Erträge/Aufwendungen aus der Währungsumrechnung_, _Abschreibungen auf sonstige Vermögensgegenstände des Umlaufvermögens_, _Erträge aus Zuschreibungen des Umlaufvermögens_; not their variants for § 3 Nr. 40 EStG or a tax-only value), else SKR 03 or SKR 04 by your chart (an SKR 04 chart: Geldtransit 1460 or bank 1800):

  |                       | SKR 03      | SKR 04      |
  | --------------------- | ----------- | ----------- |
  | realised gain / loss  | 2725 / 2325 | 4905 / 6905 |
  | write-down / write-up | 4880 / 2715 | 6270 / 4915 |
  | exchange gain / loss  | 2660 / 2150 | 4840 / 6880 |

  A field shows where its proposal comes from until it is saved.

  Checked against DATEV's Kontenrahmen valid for 2026 (SKR 03 Art.-Nr. 11174, SKR 04 Art.-Nr. 11175; #1237): 2725 / 2325 and 4905 / 6905 are _Erträge_ / _Verluste aus dem Abgang von Gegenständen des Umlaufvermögens (außer Vorräte)_; 2660 / 2150 and 4840 / 6880 are _Erträge_ / _Aufwendungen aus der Währungsumrechnung_ (§ 256a HGB, shown apart under § 277 Abs. 5 Satz 2 HGB) and stay the proposal for the exchange difference of a foreign-currency bank account only; 4880 and 6270 are _Abschreibungen auf sonstige Vermögensgegenstände des Umlaufvermögens (soweit unüblich hoch)_; 2715 and 4915 _Erträge aus Zuschreibungen des Umlaufvermögens (außer Vorräte)_. Two things stay the tax adviser's call, and the page says so: whether a write-down is _unüblich hoch_ (4880 / 6270) or of _übliche Höhe_ (4886 / 6910), and whether a payment token is treated like foreign cash – then the currency-translation accounts _nicht § 256a HGB_ (2661 / 2151, 4847 / 6881) are a middle way.

- **A proposal that changed is said, never applied** (#1237): until this version the realised result was proposed on the currency-translation accounts (2660 / 2150, 4840 / 6880) and the SKR 04 write-down on 6280, which is _Forderungsverluste_. Books that saved one of these keep it – a saved account is never changed silently – and the group shows a hint at that kind: what is proposed now and why, and to ask the tax adviser which applies and whether lines already exported need rebooking. The hint goes once the account is changed.

- **Booked only once saved**: a kind of line goes into the export only after its two accounts were saved with _Konten übernehmen_. The general _Speichern_ of the page never confirms a proposal. Until then the export holds the lines back and says so (_Krypto-Abgänge mit Kursgewinn oder -verlust: ihre Buchung wartet …_, and below the download which year-end lines are held back), with a link to the settings; the Bestände page says the same. An empty field never books to a default. Emptying a field of a saved kind holds that kind back again.
- **What was set before moves unchanged and counts as saved**: the gain/loss accounts of _Einstellungen → Buchhaltung_ (#1224), the write-down accounts and the exchange-difference accounts of the Bestände settings (#1221, #1222) – each kind whose two accounts were set. Books that left #1224's fields empty and relied on the silent fallback (or set only one of the two) see the proposal, not saved.
- **Saving accounts changes no file already exported.** Exporting such a month again while a kind is held back writes none of its lines; once saved, a new export holds them – each once in the file (the lines follow from the books and carry their key), and the export page lists them as new against the last export (#1238).

Code: `app/src/lib/holdings/year-end-accounts.js`. **Confirm the accounts with your tax adviser** – the proposals decide nothing.

### The accounts of a loan to the company (#1258)

Somebody – a shareholder, mostly – lends the company money. _Einstellungen → Buchhaltung (DATEV)_ has a group _Darlehen an die Firma_ with three accounts, under the rule of the year-end accounts above: each field shows a proposal (the account of that name in your imported chart, else SKR 03 or SKR 04), and nothing is booked to an account before _Konten übernehmen_ saved it.

|                                   | SKR 03 | SKR 04 | Name in DATEV's chart                              |
| --------------------------------- | ------ | ------ | -------------------------------------------------- |
| The loan (liability)              | 0730   | 3510   | _Verbindlichkeiten gegenüber Gesellschaftern_      |
| Interest expense                  | 2114   | 7316   | _Zinsen für Gesellschafterdarlehen_                |
| Accrued interest (owed, not paid) | 1665   | 3640   | _Verbindlichkeiten gegenüber GmbH-Gesellschaftern_ |

Checked against DATEV's Kontenrahmen valid for 2026 (SKR 03 Art.-Nr. 11174, SKR 04 Art.-Nr. 11175). The charts also have sub-accounts by remaining term (0731 / 0740 / 0750, 3511 / 3514 / 3517; 1666 and 3641 _Restlaufzeit bis 1 Jahr_) and a second interest account, 2117 / 7317 _Zinsen an Gesellschafter mit einer Beteiligung von mehr als 25 % bzw. diesen nahe stehende Personen_. Which applies is the tax adviser's call.

Once the loan account is saved, a booking that is a loan – recognised by its purpose or marked by hand ([matching.md](matching.md)) – is **proposed** against it, the payout and the repayment alike, without a tax key; as every proposal it is exported only after you took it over. The loan account alone can be saved: a loan without interest needs no more. The interest accounts are for the year's interest lines, which are not built yet (#1258); nothing is booked to them today.

### The year's interest on a loan in the closing export (#1258)

The export of the **fiscal year's last month** carries the year's interest on every loan to the company, beside the other lines of the balance-sheet date:

- **One line per lender**, dated at the balance-sheet date: the interest expense account in debit against the account of accrued interest. The interest stays a liability of its own; it is not added to the loan.
- **Belegfeld 1** carries the number of the lender's loan account, `DK-<fiscal year>-<lender's number>` (e.g. `DK-2026-1`), and the ZIP holds that account as PDF/A under **`Darlehen/Darlehenskonto_DK-2026-1.pdf`** – movements, running balance and the interest line by line ([matching.md](matching.md)). It is the receipt of the line.
- The amount is the sum the loan page shows: one computation, not a second one.
- **Held back, with the reason on the export page**, rather than booked half: no interest rate set for the loan (a rate is never assumed), a booking of the loan without a euro value, or the two interest accounts not saved. A link leads to where it is fixed. An interest-free loan (0 %) and a lender without a balance in the year have no line.
- Like the exchange difference, the lines are in the package of all accounts and of the bank accounts, not in the crypto-only package, so they are not booked twice.
- The lines are **recorded and compared like any export** (#1238/#1245): exported again after a payout, a repayment, a rate or the day count changed, the page shows the difference with the reason "the loan's movements, rate or day count changed". The interest accounts, the default rate and the lenders' opening balances are among the settings the record keeps.
- **A lender's opening balance is never a line.** A loan from before the books in Belege starts from the balance typed on the loan page ([matching.md](matching.md)); it is no booking of the year – the ledger's own opening balance (EB-Wert) of the loan account carries it. It only shapes the year's interest; changed after an export, the interest line shows in the comparison.

When the interest is paid out, the payment is told apart from a repayment ([matching.md](matching.md)) and proposed against the account of accrued interest, so that account is paid off and the loan is not. A transfer marked as paying both goes out as **two lines** that add up to it – the loan paid back on the confirmed account, the interest part against the account of accrued interest, both with the same receipt number. The account's statement shows the payment once, with a note under it that names both parts and their accounts. While that account is not saved, the payment goes out as one line on the loan account and the check list says so. Not booked by Belege: tax to be withheld on the interest, where it applies. Not tax advice – whether the interest is deductible as booked, the accounts and the lender's side are for the tax adviser.

## A month exported again: what was exported is kept (#1238)

Realised results, closing rates and the carried write-down are derived from the books at every export. A booking found later with an earlier date (a wallet added, an older period synced), a rate valued again, a closing rate from another source or another cost method can therefore change what a new export of a month holds. Belege **records what every export contained and says what differs** – it locks nothing.

- **What is kept, with every export:** per line a stable key and the values that matter – date, amount with its side, account, contra account, BU key, _Belegfeld 1_ – and a short hash of the rest of the line (posting text, cost centre, Beleginfo), so any other change is seen. Plus when it was exported, the settings that shaped the lines (cost method, valuation per asset or per wallet, the choice of bookings, the accounts of the result, valuation and exchange-difference lines, Geldtransit, suspense account, invoice bookings, statements, collected fees, account length, start of the fiscal year), and the SHA-256 of the `EXTF_Buchungsstapel` file as it lies in the ZIP. No copy of the file and no posting text: a record is small.
- **Where:** in the export's entry of the Verlauf – a record of the books like any other: sealed before it is written, synced between your devices, in the backup. Nothing of it is in the browser's open storage.
- **A history, never replaced:** every export adds a record. _Exporte dieses Monats_ on the export page lists them with date, choice of bookings, number of lines and checksum; with the checksum a file can be matched to its export.
- **The comparison:** once a month was exported, the export page compares the month with its last export of the same choice of bookings (a crypto package is compared with a crypto package) and lists lines **new**, **gone** and **changed** (old → new, field by field), with the reason where the books tell it: an own crypto transfer exported at its day's value stands at acquisition cost now (#1234; a side that had its own line against Geldtransit is contained in the line of its counter-booking), the cost method was changed, a booking with an earlier date came into the books after the export, the booking's rate was changed, rates or holdings behind a result changed, a setting or the accounts were changed, the booking came later or was deleted. Unchanged books give no difference, and the same lines byte for byte (only the header's time of creation differs).
- **An exchange and a wallet with different numbers of decimals:** up to version 0.83.1 one side of such an asset was left out of the holdings, so results were missing or wrong and transfers stood at the day's value. An export made then is compared like any other: the lines that change name this as their reason. The export already made and its record stay as they are.
- **The lines of the balance-sheet date** need the closing rates and are computed at the download. When they differ from the last export, the first click downloads nothing and shows the differences; the next click exports all the same.
- **You decide:** export again (_Erneut exportieren_), or leave it. **A new export is always the whole batch, not the difference.** Imported a second time, every line is in DATEV twice – the format has no key against that, and as far as we could find DATEV does not detect a batch imported twice (not confirmed by a DATEV document). So **delete the old batch in DATEV before importing the new one**, which is possible only while it is not locked (_festgeschrieben_). If it is locked, settle the correction with your tax adviser: Belege writes no correction lines yet.
- A month exported before this record existed is listed without lines; comparing starts with its next export. The separate file of the year-end lines from the Bestände page is not recorded – the month's export is.
- The header's _Festschreibung_ flag stays 0: Belege hands over bookings that are not locked; locking happens in DATEV.

**Not built, and what it would need – a hard lock (Festschreibung) with correction lines:** (1) a lock per exported month that the person sets, and from then on the month's lines are read from the record, not derived again; (2) for a difference, a correction as lines of its own – a reversal (_Generalumkehr_) and a new line, or a difference line – in the stack of the current period, which needs the posting text of the old line kept and a rule the tax adviser confirms; (3) the Bestandsliste frozen with its rates, sources and carried write-down once its lines are exported, later dates reading the carry from there; (4) a change of the cost method only at the start of a fiscal year, with a transition line; (5) a rule for bookings that arrive in a locked period. Code: `app/src/lib/export/record.js`. What this means for the GoBD: [gobd.md](gobd.md).

## Cancelled invoices (#1319)

When an invoice was cancelled in the invoicing app before it was paid, _Rechnungen abgleichen_ takes both documents over: the invoice and its cancellation document (Storno), each with its PDF and, where there is one, its XRechnung. Belege connects the two as a pair that cancels out, and each says which one it belongs to.

- **In the ZIP** both lie under `Belege/`, each in the month of its own date. When the two fall in different months, each goes in its own. Their numbers come after those of the bookings.
- **In the overview** each has a line of its own that names the document it cancels out with.
- **In the Buchungsstapel** there is neither. Whether your bookkeeping needs the invoice and its reversal on the debtor account for an unpaid pair is a question for your tax adviser – above all with VAT on the invoice date (Soll), or with invoice and payment booked apart.
- **VAT:** on payments received (Ist), an unpaid pair is no turnover. On the invoice date (Soll), the invoice counts on its date and the Storno on its own.
- **When money came in,** the pair is not settled: the link stays, and the export says that you may have to refund it. The invoice goes into the ZIP with its payment, the Storno once you link the refund to it.
- **Not included** are packages of crypto bookings only, and months without a single booking: there is no export for them.

Which Storno belongs to which invoice is the invoicing app's to say, once it sends it. Otherwise Belege connects the two only when it is unambiguous: the same customer, exactly the opposite amount, the same currency, the Storno not dated before the invoice, and one candidate on each side. When several fit, Belege does not guess and says so on the receipt.

Earlier versions set a cancelled invoice aside. It stays so, because Belege cannot tell whether you did it yourself. _Wieder aufnehmen_ brings it into the export.

## Open items (#934)

Below the export, _Offene Posten_ lists what is open on a day – the end of the chosen month unless you pick another – grouped by month:

- **invoices without a payment**: dated on or before the day, and no payment booked on or before it is linked. Our own invoices are receivables, the others liabilities. An advice (a direct debit advice, a reminder, an order confirmation, a pro-forma) is no invoice and is not counted; nor is a receipt set aside, one not yet confirmed, the copy of another one, or a document that asks for no payment. An invoice of ours cancelled unpaid is open until the day before its Storno, and neither is from then on (#1319);
- **payments without their invoice**: booked on or before the day, with no invoice dated on or before it – none linked, only an advice, or an invoice dated later (paid in advance). A booking that needs no receipt (an own transfer, a fee, _Kein Beleg nötig_) is never open.

The list books nothing and changes no export. Sums count euro amounts only.

## Import into your bookkeeping

Bookkeeping programs and DATEV import a Buchungsstapel through their DATEV import (the menus are named differently from program to program; their help has it under "DATEV"). Import `DATEV/EXTF_Buchungsstapel_<month>.csv`, check the bookings in the import preview, then attach the receipts from `Belege/` by their number (the number is in _Belegfeld 1_ and at the start of the file name). The first import is a test: do it in a copy of the company, or check every line before you post.

## The format

- EXTF, version 700, category 21 "Buchungsstapel", format version 13. Line 1: 31 header fields; line 2: the 125 column headings; then one line per booking with 125 fields (the first 14 are filled, KOST1 where there is a cost centre, and _Festschreibung_ = 0 in column 114).
- `;` between fields, CRLF after each line, text in double quotes with inner quotes doubled, empty fields completely empty. Windows-1252 (ANSI); a character it lacks loses its accent, Cyrillic and Greek are written in Latin letters (`Москва` → `Moskva`), and what is still missing (Arabic, Chinese) becomes `?`. The PDFs in the ZIP (receipts made from a mail, statements, Eigenbelege) carry text in any script their fonts have – Latin, Cyrillic, Greek, Arabic – with IBM Plex Sans, DejaVu Sans Mono and Noto Sans Arabic embedded as subsets (`packages/pdf`, `@le-space/pdf`). The Eigenbelege are PDF/A-2b.
- Amount positive, decimal comma, no thousands separator. Every line is in euros and _WKZ Umsatz_ stays empty (the header's currency): a movement of an account in another currency is valued in euros at its day's rate before it is a line, whichever way it came (statement file, Enable Banking, Hibiscus; #1239). A bank booking still kept in another currency without a euro value blocks the export until a new sync has valued it. **S/H refers to _Konto_**, the bank's ledger account: money in is S, money out is H. _Gegenkonto_ is the confirmed account.
- _Belegdatum_ `DDMM` = the booking date (DATEV takes the year from the fiscal year, and every line lies in the stack's period). _Belegfeld 1_ = the receipt number `YYYY-MM-NNN` (at most 36 characters). _Buchungstext_ = the receipt's vendor, else the counterparty, else the purpose (at most 60). A crypto booking adds the quantity (`… 0,015 BTC`), cut in front of it so it is never lost; wages, payroll tax, contributions and tax payments say what they are and for when instead (#233).
- A booking with several receipts: the first receipt's number in _Belegfeld 1_, all of them in the ZIP.
- _KOST1_ (Kostenstelle): the cost centre of the booking's account, given per own wallet under _Integrationen → Eigene Wallets_ (letters and digits, at most 36). None on a transfer exported once between two banks.
- A booking without a receipt of its own (a bank or exchange fee, an own transfer, a staking reward, an income without an invoice yet): its account's statement number `KA-YYYY-MM-<ledger account>` in _Belegfeld 1_. The statement is in `Kontoauszuege/`. With the statements left out, _Belegfeld 1_ of such a booking stays empty rather than name a document that is not there.
- **An own transfer** whose other side is in the books is exported **once**, from the bank account with the lower ledger number, against the other bank's ledger account (1200 → 1210, not via 1360: with one line, 1360 would stay open). The other side is listed in the overview as "nicht im Buchungsstapel". When the two sides fall in **two months** (out on the 30th, in on the 1st), each side goes in its own month against 1360 (#29): each bank's ledger account then shows in every month what its statement shows, and a month exported before the other side came in stays right; once both months are booked, 1360 is even. A transfer whose other side is not in the books keeps 1360, which stays open by its amount – the check list says so (_own transfers whose other side is not in the books_): import the other account's statement, or book its side in the bookkeeping; if the other side comes later in the same month, export the month again. An own transfer of a crypto asset is booked at the cost of its units, so its two sides carry the same amount however each was valued ([Own crypto transfers](#own-crypto-transfers-at-acquisition-cost-1234-1235)); two sides of different amounts – fewer units arrived than were sent – go each against 1360. **SKR 04:** Geldtransit is 1460 there. With your chart of accounts read in, every account it calls "Geldtransit" counts as the transfer account like 1360: a transfer confirmed on 1460 is exported once the same way, and a side across a month's end goes against 1460. The suggestion when confirming stays 1360 – change it to 1460.
- **A NEAR storage deposit made for a swap** (#968) – sent at most five minutes before it to a contract the swap involves – is exported as the swap's gas is: a fee line of its own on the account the swap's gas is booked on, covered by the swap's receipt; such a deposit can be got back by unregistering from the contract, but booking it with the swap's costs is the usual practice for these small amounts. A deposit for a transfer (it registered the receiving account at the token) follows the transfer's gas the same way; one for the wallet's first receipt of a token, and a storage deposit of its own, are network fees under the network fee rule: a fee line each, no receipt needed.
- Network fees an Akash usage statement covers (#305, [crypto.md](crypto.md)) go in as one collective booking per statement, account, contra account, BU key and cost centre: their sum, on the last fee's day, with the statement's receipt number, as _Netzwerkgebühren Akash MM/YYYY (n Tx)_. The statement lists each; a single fee stays as it is. It can be switched off on the export page; it is on by default.
- Receipt numbers are given in booking order and kept on the receipt once exported: a second export of the month gives the same numbers, a receipt added later gets the next one. What else a second export holds, and what it means for the import: [above](#a-month-exported-again-what-was-exported-is-kept-1238).
- Code: `app/src/lib/export/datev.js` (all of the format, one module), `plan.js` (what goes in, the check list), `build.js` (the ZIP, with [fflate](https://github.com/101arrowz/fflate), loaded only on the export page), `cp1252.js`; accounts in `app/src/lib/booking/`.

### What was checked against a source, and what not

- **Header, columns and field rules** are checked against DATEV's own description of the DATEV-Format on its developer portal (#1241): [Header](https://developer.datev.de/de/file-formats/details/datev-format/format-description/header) and [Buchungsstapel](https://developer.datev.de/de/file-formats/details/datev-format/format-description/booking-batch), read 2026-12-26. Every field there has a regular expression; `app/src/lib/export/datev-format.fixtures.js` holds the 31 header fields, the 125 columns and DATEV's example header, and `datev-format.spec.js` checks the whole header, the column order and every field a booking carries against them. The module was first written from the open-source Ruby gem [ledermann/datev](https://github.com/ledermann/datev); structure, format version 13, code page and field rules were right, five points were not and are fixed:
  1. header field 8 _Herkunft_ is `"RE"`;
  2. header field 27 _Sachkontenrahmen_ is `"03"` or `"04"` once _Einstellungen → Buchhaltung (DATEV)_ names the chart (_Kontenrahmen_), else empty;
  3. _Festschreibung_ is 0 in the header (field 21) **and** in column 114 of every booking – an empty column 114 means "locked automatically" in DATEV's description. The import locks nothing; the tax adviser locks the batch;
  4. the personal accounts have one digit more than the ledger accounts (above);
  5. a _Leistungsdatum_ (column 115) is never written without _Datum Zuord. Steuerperiode_ (116).

  The header's empty text fields 10, 24, 30 and 31 are `""` as in DATEV's example. Fields 9 and 18 (Exportiert von, Diktatkürzel) stay empty.

- **The headings of line 2** are those of the gem's example file (`Basis-Umsatz` and `WKZ Basis-Umsatz` as the task for this export asked; column 116 is named as DATEV names it). DATEV's table names fourteen columns differently (_Umsatz_, _Basisumsatz_, _KOST-Menge_, …; the fixture lists both). DATEV reads the fields by position, not by heading.
- **The proposed year-end accounts** are checked against DATEV's Kontenrahmen for 2026 (#1237, above). The other **SKR 03 names** in the catalogue were compared with the public account pages of buchungssatz.de, not with DATEV's chart. **BU keys** 9/8/3/2 and 94 for §13b are the commonly documented SKR 03 keys (DATEV community, tax-software help pages); not checked with DATEV itself.
- **Not yet tried with a real import**, into DATEV or a practice client at the tax adviser's. Until one is, this stays unverified:
  - whether DATEV accepts the file as a whole, and what it does with header 0 and column 114 = 0 (expected: not locked);
  - a field without content in a booking is completely empty, where DATEV's expression for a text field would take `""`;
  - a BU key is written with one to four digits (`"9"`), where the portal prints exactly four;
  - the headings of line 2 where they differ from DATEV's table;
  - _Datum Zuord. Steuerperiode_ as chosen above, and a _Leistungsdatum_ outside the stack's period;
  - a _Bezeichnung_ or text with characters outside DATEV's `\w` (umlauts).

  The first real import is the test; note its result here.

## Monthly statements

Every account with a booking in the month gets a statement as a PDF: bank accounts, exchange accounts and wallets alike (`app/src/lib/export/statement.js`, drawn by `statement-pdf.js`). It lists every booking of the month on that account, with its receipt number or what stands in for one (_Umbuchung_, _Gebühr_, _Ertrag_), and below them the closing part: opening + in − out = closing, in the account's asset or in euros, and numbered notes ([crypto.md](crypto.md) describes the yearly statement's). The file is PDF/A-2b. A wallet's network fees of the month stand as one collective line from two fees on (#1044) – _Netzwerkgebühren · 27 Transaktionen_, its sum below it with _Sammelposten NG-YYYY-MM-<asset>_, on the last fee's day, its receipt column naming what its fees name – grouped as the payment list groups them (`@le-space/ledger`'s `groupNetworkFees`). After the totals, an annex lists every fee of every collective line with its date and time, full transaction hash, quantity, rate and value. A single fee stays a line of its own. The statement number and each fee's _Belegfeld 1_ do not change; the totals are those of every booking. An own transfer of a crypto asset stands at the acquisition cost the export books (#1234): _AK_ in the rate column in place of the day's rate, and a note says so; a transfer whose cost is not known keeps its day's value, and the note says it is not in the export.

**The contra account and the reason, per line** (#1256), on the monthly and the yearly statement: a narrow column _Gegenkto._ names the ledger account each booking was booked against – the confirmed one, or the proposal with a star (_1360\*_, explained in the notes: not confirmed, so not in the export as shown). A small grey line under a booking names an own transfer's other account (_Umbuchung an Konto B (1341)_) and says why a line stands as it does: its other side is not in the books; it was confirmed on another account than Geldtransit and stands there at cost; it is a trade's leg (_Handel_ in the Beleg column, not _Umbuchung_: a disposal at its day's value, its result booked on its own); it is on Geldtransit without being recognised as a transfer and so keeps its day's value; its cost is not known. The year's statement of a crypto account has its _Realisiertes Ergebnis_ whenever the account had a disposal, and also when units left in a trade whose other side is not in the books – then with what is missing. The statement built on Zahlungen and the year's statements take the chart's Geldtransit accounts like the export page, so a transfer confirmed on 1460 (SKR 04) reads the same everywhere. The statement is the same whichever export options are set.

A crypto account also shows the quantity and the rate of every booking; a note names the rates' sources, and for a rate entered by hand where it is from ([crypto.md](crypto.md)). The euro amounts of a month stand by kind (additions and disposals at the day's rate, own transfers at cost), without a total: it would mix the two. A trade reads by what it did to the account's asset (_Verkauf gegen EUR_, _Kauf gegen EUR_, _Tausch in ETH_). The start and end balance in the asset come from the source where it has them, and say so: Kraken's ledger, where every entry carries the balance after it _(laut Kraken)_; for the native coin of an EVM wallet read through Blockscout, the explorer's own balance history, fees the transaction lists lack included _(laut Explorer)_; for another wallet read in full, its own history summed – only where that sum is exactly the balance the chain reports today – or, for Monero's CLI export, the wallet's own running balance _(laut Wallet)_. Where both of a month's balances are the source's, the month is reconciled: the start plus the month's bookings must give the end, and a gap is named in its month. Anything else is worked back from the last balance the exchange or wallet reported and marked _(errechnet)_: it is only right if every movement since is booked (#287). Kraken's balances are kept from the next sync on; for earlier months, sync again from the month's first day.

The closing balance is reconciled where something independent can be compared: for Kraken, the start plus the month's bookings must give Kraken's end; for a wallet whose whole history every sync reads, all its bookings from nothing must give the end worked back from today. Where they agree, the balance says _abgestimmt_. Where not, the statement prints what the bookings give and the _Differenz – nicht abgestimmt_, and Export names the account: a movement is missing (a fee the source does not report, say), or a booking was deleted. A bank account, whose history does not start at nothing, and a pruned node's partial history stay _errechnet_, unchecked.

For a bank account, the statement lists what Belege holds; it does not replace the bank's own statement.

## Eigenbeleg

For a payment that has no receipt from the other side, for example fees paid on a blockchain that issues no invoices, the detail of the payment offers **Eigenbeleg erstellen** (`app/src/lib/receipts/self-receipt.js`; the document and its PDF from `packages/eigenbeleg`, `@le-space/eigenbeleg`). You write what was paid and why there is no receipt; a crypto payment starts with a reason filled in. Belege then draws a PDF/A-2b, in the layout of the Eigenbeleg service's documents, with:

- its own number range (`EB-YYYY-NNN`), date, amount and account;
- the recipient or payer;
- for a crypto payment: quantity, rate with its source, and the transaction reference; for an own wallet's booking the whole transaction: the full hash, sender and receiver with their full addresses, and every movement of it the books know, the fee included (#126), and the explorer link as a QR code;
- what was paid and why no receipt exists;
- who wrote it and when, with a line to sign.

The PDF is stored like an uploaded receipt and linked to the payment as your decision. The export numbers it like any other receipt and puts it into `Belege/`.

With the invoicing app paired under _Integrationen_, _Über die Rechnungs-App erstellen_ has the invoicing app write the Eigenbeleg instead, with its number range and your letterhead; Belege links it to the payment.

An Eigenbeleg is not an invoice and gives no input-tax deduction.

### Consumption Eigenbelege at the month's close (#1034)

Where a prepaid balance pays for services and nobody invoices them – Aleph Cloud credits, a balance in Filecoin Pay, an Akash wallet's deployments – the month's **consumption** needs an Eigenbeleg. Which movements need one comes from `@le-space/eigenbeleg` (`needsEigenbeleg`, the same default as the Eigenbeleg agent's, Le-Space/eigenbeleg-agent#119): consumption only. Network fees, staking rewards, swaps, deposits and own transfers get none; the statement is their receipt, as above.

What is created when:

- **When the chain is read:** nothing. The month may still be open, a later sync may add bookings, rates and the confirmed account may change. A booking the consumption Eigenbeleg will cover – an Aleph credit purchase, a deposit into or withdrawal from Filecoin Pay, an Akash wallet's network fee – shows _Eigenbeleg nötig – wird zum Monatsabschluss erstellt_ while it has no receipt, with **Jetzt erstellen** for whoever wants it at once (a month that is over only).
- **At the export:** the export page lists every Aleph account, Filecoin Pay payer and Akash wallet of the books under _Eigenbelege für Verbrauch_. _Verbrauch lesen_ asks the bridge for each account's month, as the cards under _Integrationen_ do; the page then says how many Eigenbelege it will create, with the consumption's value and the top-ups each covers, and creates them when you confirm. An account without consumption in the month gets none.
- **Not automatically:** for a month that is not over; for an account whose wallet's balance differs from its bookings (the balance check under _Eigene Wallets_ shows a gap) – the page names the wallet; for an Aleph account whose history does not add up. The export itself is not held up: until they are created, the check list warns that they are missing from the ZIP.

The document is the card's own (Aleph's, Akash's and Filecoin Pay's usage statement, `EB-YYYY-NNN`), made by the same function: whichever comes first, the card's button or the export, the other finds it and makes no second one. It is stored as a sealed receipt like any other and linked to the month's top-ups of the account, which then carry its number in _Belegfeld 1_; which bookings those were is kept on the receipt. It goes into `Belege/` with an export number, also in a month with consumption and no top-up. A second export of the month **reuses** it – the same file, the same numbers – and links a top-up booked since. When the month's top-ups are no longer those it was linked to, the export page says so and changes nothing: correct it on the card, or leave it. Code: `app/src/lib/export/consumption.js` (which accounts, which state), `consumption-run.js` (reading, creating, linking).

## Crypto movements in an open format

Below the DATEV export, _Kryptobewegungen_ downloads every booking of your wallets and exchange accounts – all years or one – as **JSON** or **CSV** in the open [crypto-ledger format](../schema/README.md). The schema and its examples are MIT licensed, so other tools can read and write the same files.

- One account per wallet (CAIP-10, chain as CAIP-2) or exchange account (`kraken`, `kraken/earn`); Belege's accounts per asset are joined under their address.
- One movement per booking: the quantity as signed decimal text, the fee as a movement of its own, the euro value with rate, source and moment as booked – `null` where no rate is known yet. Deleted bookings are left out.
- The transaction hash on wallet movements and on an exchange's deposits and withdrawals, so both sides of a transfer can be paired; an exchange's own reference as `ref`.
- The file is made in the browser and downloaded; nothing is sent anywhere.

**Reading a file in.** _crypto-ledger-Datei einlesen_ takes such a file as JSON, at most 50 MB – from another tool, or from Belege on another device – and books its movements on the accounts a sync of the same wallet or Kraken account uses, so the two know each other's bookings by their ids.

- Values come from the file as they are, with their rate and source; a movement without one is kept with its euro amount open ("Kurs fehlt").
- The import only adds: a movement whose id the account already has – synced, imported before, or deleted by hand – is skipped and never rewritten. Reading the same file twice adds nothing.
- A chain or exchange Belege does not read yet is named and left out. The file must be valued in EUR.

## To check with the tax adviser

- The **procedure documentation** and what the GoBD ask of your books: [gobd.md](gobd.md), with a [template](procedure-documentation.md).
- Whether, and up to which amount, Eigenbelege are accepted for payments without a receipt (blockchain fees, lease payments).
- The **accounts**: the catalogue is a starting point (e.g. 4964 is "Aufwendungen für die zeitlich befristete Überlassung von Rechten (Lizenzen, Konzessionen)" – right for software subscriptions?).
- The **BU keys**, above all **§13b**: 94 is the usual key for a service from abroad at 19 %; others (e.g. for goods from the EU) exist. Which Automatikkonten your chart has (8400 and 8300 are treated as such: no key).
- **Beraternummer, Mandantennummer**, Sachkontenlänge and fiscal year, as your bookkeeping has them.
- Whether the booking date as _Belegdatum_ is right for you, or the receipt's date.
- **Invoice and payment apart** (#934): whether your books use it at all, personal or collective accounts and their numbers, and the input VAT timing for invoices paid before the service or received after it.
- **A fee and its VAT as two bank lines** (#927): one gross booking with the input VAT key, or the fee as expense and the tax on the input VAT account.
- **An own crypto transfer confirmed on another account than Geldtransit** (#1256): Belege books it at the acquisition cost of its units against the confirmed account, because the recognition as an own transfer holds. Whether such a booking is a transfer at all – or a payment or withdrawal to be booked at its day's value with a realised result – and whether a trade's leg whose other side is not in the books may leave without a result until that account is added.
- **Crypto disposals** (#1224): FIFO or the moving average, kept from year to year, and the accounts for the realised gain and loss (proposed: SKR 03 2725 / 2325, SKR 04 4905 / 6905; the write-down: 4880 / 6270 or, for a usual amount, 4886 / 6910).
- **Loans to the company** (#1258): the accounts (proposed: SKR 03 0730 / 2114 / 1665, SKR 04 3510 / 7316 / 3640; by remaining term or 2117 / 7317 instead?), arm's-length terms and the written loan agreement (also § 181 BGB when the lender signs for the company), how a loan paid out or repaid in crypto is treated, and what the lender has to declare.

## Your own chart of accounts

Under _Einstellungen → Kontenplan_ the app reads the chart of accounts of your bookkeeping program; from then on "Konto" suggests your accounts with your names instead of the built-in SKR 03 list, and marks a number that is not in your chart.

- **A program with a DATEV interface:** its export of the _Kontenbeschriftungen_ (a file that starts with `EXTF`, data category 20; optionally only a range of accounts) → read the CSV file in. The menus are named differently from program to program.
- **Otherwise:** any CSV or text file with a column of account numbers (4–8 digits) and a column of names, separated by semicolon, comma or tab. UTF-8 and Windows-1252 are both read.

The chart is kept sealed in your books in the browser, like every record. _Entfernen_ goes back to the SKR 03 list.

**Ledger accounts from the chart.** When the chart is taken, and whenever the settings are opened, every bank, exchange or wallet account that has no ledger account yet gets the one the chart names for it: the chart account whose name holds the last four digits of the IBAN, else every word of the account's own name ("1310 Kraken BTC" for "Kraken BTC"; an asset's ticker and its name are one word, so "Kraken Bitcoin" fits too). Only when that is unambiguous – one chart account for one account, used by no other; longer personal accounts (Debitoren, Kreditoren) are not looked at. A bank account whose own name does not fit ("Main", "Kontokorrent") is found by its bank where a CAMT statement or Enable Banking named it. It is written to the books at once, marked "Aus deinem Kontenplan übernommen" in the settings and noted in the Verlauf. Check the numbers: they go into the export.

A wallet the chart calls by another name is found by what it holds: an asset account by its asset and chain when the chart has exactly one such account, and then – since those tell what the chart calls the wallet – its other assets under that name.

Where nothing was taken over, the field offers the free chart accounts that share most with the account's name and bank; a click fills one in, and "Speichern" keeps it.

**A new wallet** is offered a ledger account in the form, for the chain's own asset: the chart account that names the wallet or its chain, else the next free number after the ledger accounts of your other wallets, with the note that the bookkeeping has to open that account first. The field can be changed or emptied.

**Every asset its own ledger account.** Each asset account of a wallet or an exchange has a ledger account of its own; one without gets a suggestion in the table – the chart account that names the wallet (or the exchange) and the asset, else the next free number. Two different assets on one ledger account are flagged above the table, with a number for the one that should move; nothing changes until it is taken and saved. The export reads the ledger account when it runs, so months not yet exported follow a new number; months already with the tax adviser need a reposting there, or a new export (`docs/crypto.md`, "Every asset its own ledger account").
