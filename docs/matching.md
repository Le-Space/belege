# Matching: fiscal years, refunds, vendor accounts

How Belege decides what belongs together beyond one payment and one receipt. The whole feature list: [features.md](features.md). [Deutsch](matching.de.md).

## One year at a time

The switch above every page (_Jahr_) shows one fiscal year: its payments, its questions, and the receipts paid in it. A receipt paid in the year counts there even if it is dated earlier (an invoice from December paid in January, marked _Beleg aus 2025_). An unpaid receipt counts in its own year, and also in a year whose payment is offered for it. The matching itself looks across years. Without a choice, the switch shows the newest year with a payment. The fiscal year starts in the month set under DATEV ([`app/src/lib/year/year.js`](../app/src/lib/year/year.js)).

## Refunds

A charge and its refund pair when all of this holds:

- the same counterparty, which the refund names;
- a refund word (_Rückerstattung, Gutschrift, Storno, Refund_, …);
- within 120 days;
- on any account, the same card included;
- each side has only the other.

A full refund needs no receipt on either side; after a partial one the charge still needs its receipt. _Als Erstattung verknüpfen …_ in the payment links a pair by hand, _Keine Erstattung_ keeps one apart ([`app/src/lib/matching/refunds.js`](../app/src/lib/matching/refunds.js)).

## Own transfers between accounts (#29)

Money that moves between two of our accounts needs no receipt (SKR 03 1360, Geldtransit). It is recognised by our IBAN on the other side, or by its **counter-booking**: the same amount the other way on another of our accounts within four days, with a sign besides the amount – our company as counterparty, a transfer word in the purpose (_Umbuchung, Übertrag, Transfer, Top-up, Einzahlung_ …), or the other side naming this account. A vendor's refund to another account has no such sign and is not taken for a transfer. Two equal transfers each way are told apart by purpose, then date, when both sides pick each other ([`classify.js`](../app/src/lib/matching/classify.js), [`twins.js`](../app/src/lib/matching/twins.js)).

Where that is not enough, Belege asks instead of guessing:

- **Several counter-bookings fit**, and nothing tells them apart: the question _Umbuchung: Welche Buchung ist die Gegenbuchung?_ lists them. _Das ist die Gegenbuchung_ links the pair (as _Als Gegenbuchung verknüpfen_ does); a booking linked so is no candidate for any other. _Keine davon_ keeps the pairs apart, and the booking needs a receipt like any other. Our company name does not cover such a booking either.
- **Only one side is in the books**: our company as counterparty, or _Umbuchung_ (_Übertrag, eigenes Konto_) in the purpose, and no counter-booking on any account – the other account's statement is not imported yet. The question is _Umbuchung vermutet – Gegenkonto nicht importiert_. The payment is **not covered silently**: it counts as covered once a person answers _Ja, Umbuchung_ (no receipt, 1360, which stays open by this amount until the other side is booked), or once the other side arrives – then the counter-booking pairs it and the question settles itself. _Keine Umbuchung_ makes it a payment that needs a receipt. "Transfer", "Top-up" or "Einzahlung" alone, without a counter-booking, are no reason to ask: they are as often a vendor's top-up or a customer's payment.

Both questions wait for the grace days like a missing receipt: the other side often arrives a day later.

## Instalments (issue #258)

An invoice can be paid in parts: a customer pays our 10.000 € invoice as 3.500 + 3.500 + 3.000, or we pay a supplier in rates. The invoice stays the receipt for every part, and each payment is linked to it.

- **What is open** comes from the links alone: total minus what the linked payments add up to. Unlinking one instalment reopens exactly that part.
- **In another currency** (a USD invoice paid from euros – by bank, or in Monero valued in euros): a payment counts by the original amount where the bank names one, else by its euro amount at the ECB's reference rate of its day. Belege asks the bridge for that rate once a payment is linked to such an invoice and keeps it on the booking (`fx`), so "500,00 USD offen" is reckoned in the invoice's currency. Such a figure is an estimate (a card adds its margin, a crypto payment its own rate): a difference within 5 % of the total counts as paid, not as open or over-paid. Without a bridge, or without a rate, nothing is reckoned – euros are never taken for dollars – and the invoice counts as paid by its links.
- **The matching:**
  - a partly paid invoice stays in play;
  - a payment below what is open counts as an instalment (30 points) when the invoice is partly paid already, or when the purpose names the invoice's number and says so ("Teilzahlung", "Rate", "Anzahlung", "Restzahlung" …; the word alone is too common);
  - a payment of exactly what is open counts as its rest ("Restbetrag", the amount's points);
  - a late date is no sign against an instalment;
  - a paid invoice takes no further payment by itself.
- **"Beleg finden":** with no search text, a payment without a scored match opens on _Um den <day>_: the open receipts from 60 days before to 30 days after its booking day (by the receipt's date, else the day it came in; `FIND_PERIOD` in `matching/finder.js`, the window #617 is to use for Paperless too), not its whole year. A search text (vendor, amount as `12,34` or `12.34`, invoice number, sender …) goes to _Alle Belege_ and looks through every receipt of the books, all years, including those already assigned to another payment: they say "schon zugeordnet zu <day · amount · counterparty>" and offer "Hierher umhängen – dort fehlt er dann" or "Auch hier zuordnen (Teilzahlung)", never a plain assign. The mailbox and Paperless take the same search text.
- **By hand:** under "Beleg finden" a partly paid invoice linked elsewhere is offered again ("teilweise bezahlt · … offen") with "Als weitere Teilzahlung zuordnen"; its other links stay. Linking an invoice the usual way still moves it from another payment.
- **What you see:**
  - the payment's detail says "Teilzahlung 2 von 3 · 2025-017 · 3.000,00 € offen", then "bezahlt" (or "überzahlt um …");
  - Belege shows "teilweise bezahlt · 7.000 von 10.000 (2×)", then "in 3 Raten bezahlt".
- **Export:** every instalment carries the invoice's number in Belegfeld 1, and its file goes into the package once. The paired invoice app is told each payment and works out "teilweise bezahlt" itself.

## An own invoice paid on its payment page, in USDC or bitcoin

An invoice of the paired invoicing app can have a payment page where the customer pays in USDC on Base or in bitcoin. The app knows which transaction paid it and says so when Belege asks for the invoices ([`ucep/issued.js`](../app/src/lib/ucep/issued.js)); Belege keeps the transaction on the receipt.

- **What links the two is the transaction, not the app's word.** When a booking on an own wallet came in with exactly that transaction, it is this invoice's payment (65 points, _Zahlung laut Rechnungs-App_). Without such a booking nothing is linked. A network fee in the same transaction, which an own wallet pays when it hands the payment in itself, is a fee as before and no payment; nor is money that went out. The day does not count against it.
- **The amount.** The page asks for the invoice's euros at the price of that moment; the booking is worth the market price of the minute it came in, a few cents more or less. Up to 5 % apart (25 points) the pair is sure, and the payment counts with what the page asked for: the invoice reads as paid, not "0,43 € offen", the VAT card counts its VAT whole (Ist), and the invoicing app is told the same amount. Further apart it is a question for a person (_Betrag weicht ab_), and a payment linked by hand counts with its value.
- **The booking keeps its value.** Belege books what the coins were worth when they came in, as for every arrival. The cents between that and the invoice are shown, not booked: with two bookings (invoice, payment) they stay on the customer's personal account. Whether to book the value or the invoice's amount is for your tax adviser.
- **Undo** as for every link: _Verknüpfung lösen_, and the pair is not proposed again.

What follows – sent on to an exchange, sold, paid out to the bank – needs no receipt: the transfer is paired by its hash, the sale and the payout by the exchange's reference ([crypto.md](crypto.md)). The rule is in [`app/src/lib/matching/chain-payments.js`](../app/src/lib/matching/chain-payments.js).

## An invoice before its payment (issue #934)

Many invoices come weeks before their money: a subscription invoiced in one month and collected by direct debit in the next, with an advice of the debit in between. The payment of a month then belongs to the invoice of the month before, and the vendor's next invoice is already in the books when it arrives.

- **The invoice number in the purpose decides.** Belege reads the numbers a purpose names ("Rechnung RE-1001", "Rechnungsnr.", "RG-Nr", "Invoice no.", "Inv #" …; a date or a word is no number). When a purpose names one, an invoice with another number gets −50 points (_andere Rechnung im Zweck_): the vendor, a vendor learned from earlier links and a close date no longer take the debit for the next invoice. A bank that drops a prefix ("1001" for "RE-1001") still names it.
- **An amount that differs** while the number is the invoice's is shown, not counted: _Betrag weicht ab: 12,34 € gezahlt, Rechnung über 12,84 €_ (a price change, a fee, a discount, a partial payment). Such a pair is not sure by itself; it becomes a question.
- **Advices are no receipts.** A direct debit advice, a payment reminder, an order confirmation and a pro-forma (`document_type` `direct_debit_notice`, `payment_reminder`, `order_confirmation`, `pro_forma`) never take a payment and are no rival for the invoice; they can still be linked by hand. The receipt view says which invoice an advice belongs to (same number, same vendor), or that it names an invoice not in the books; an invoice lists its advices. A document that is the invoice and also announces the debit stays an invoice.
- **What the payment says:** _Der Verwendungszweck nennt Rechnung RE-1001 – die ist nicht in den Büchern_, instead of taking the nearest invoice; and, for a link made before, that the purpose names another invoice than the linked one, or that the linked receipt is an advice.

The code: [`app/src/lib/matching/invoice-refs.js`](../app/src/lib/matching/invoice-refs.js), with the points in `score.js`. The export is unchanged: an invoice is still booked on its payment's day (two bookings, invoice and payment, are the next steps of #934).

## Wages, wage tax, contributions, tax payments (issue #233)

These payments get no receipt of their own: the payroll run is the receipt for a wage (payslip, payroll journal), the wage-tax return for the wage tax, the contribution statement for social security, the advance return or the assessment for a tax payment. Belege recognises them and asks for no receipt; the payment's "Warum?" names the document that stands for it (`app/src/lib/matching/payroll.js`):

- **Tax payments:** the counterparty is a tax office (Finanzamt, Finanzkasse, FK …) or the purpose carries a tax number; the tax by its word (LSt, USt, KSt, GewSt …); trade tax to a municipality's cash office. The period from the purpose (`12/2025`, `IV/2025`, `2024/2025`).
- **Contributions:** the Minijob-Zentrale, the Knappschaft, a health insurer, a Berufsgenossenschaft.
- **Wages:** an outgoing payment to a person on the employees list (Einstellungen → Mitarbeiter), or with Lohn, Gehalt or Minijob in the purpose.

The account suggested (SKR 03, to be checked with the tax adviser): 1740 wages, 1741 wage tax, 1742 contributions, 1780 VAT advance payments (1790 for an earlier year), 2200 corporate tax, 4320 trade tax. On Home, taxes paid to the tax office have a line of their own; wages, wage tax and contributions are expenses.

**The document itself, linked:** on a receipt, **"Lohn- oder Steuerunterlage …"** keeps it as a payroll run (payslips, payroll journal), a wage-tax return, a contribution statement or a tax assessment or advance return, for a period (`12/2025`, `2025-Q4`, `2024`). Kind and period are proposed from its file name and text; the payments of that kind and period are ticked – by the period in their purpose, else, for a month, the month they were booked in – and one click links the document to all of them (`app/src/lib/matching/payroll-docs.js`). Nothing is linked by itself; "Keine Lohn- oder Steuerunterlage" lets it go.

**In the export,** such a payment's Buchungstext says what it is and for when: `Lohn 12/2025 Max Beispiel`, `LSt 12/2025 Finanzamt …`, `USt 2024 Finanzkasse …`, `SV-Beiträge 2025 Q4 AOK …`.

## Loans to the company (issues #232, #1258)

A shareholder lends the company money and is paid back, by bank transfer or from a private wallet. Such a booking needs no receipt of its own: the written loan agreement is the receipt.

- **By its purpose**: _Darlehen_, _Gesellschafterdarlehen_, _Kredit_ (as a word: "Kredit von Erika Mustermann", not _Kreditkarte_) or _Tilgung_.
- **By the lender**: a lender the person set up (the sealed setting `loans`: a name, optionally their own IBANs and wallet addresses) on the other side, and a word of a loan or of a repayment (_Rückzahlung_). The lender alone says nothing: the same person is paid a wage and gets outlays back.
- **By hand**: _Darlehen …_ in a payment's detail marks the booking as a loan of a lender, picked from the list or set up there by name – on a bank, an exchange or a wallet account alike. Money in is the loan paid out to the company, money out a repayment. The mark comes before every other rule and is taken back with _Kein Darlehen_.

A loan paid out in crypto comes into the holdings at the day's value, as any acquisition; a repayment in crypto is a disposal.

**The loan page** (_Zahlungen → Darlehen_) shows per lender the loan account for the fiscal year chosen at the top of the app: every payout and repayment in date order with the running balance, the balance before the year and at its end, whichever account the money went through. The loan is kept in euros: a movement in crypto counts with its euro value of the day, as booked; a booking without a rate stands in the list, is missing from the balance, and the account says so. The lender's name, own IBANs and wallet addresses are changed there, more lenders are set up there, and loan bookings that name no lender are listed apart, to be marked. Each row leads to its booking. Days are the books' days (the books' time zone, as in the export).

**A loan from before the books** has an **opening balance**, typed under _Darlehensgeber bearbeiten_: an amount in euros, the day it stands for (the balance at the end of that day – usually the last day before the first fiscal year in Belege) and its source (e.g. the annual accounts of the year before). It is stored with the lender in the sealed setting `loans`. For every period that reaches that day it replaces the loan bookings up to and including it – they are in it already; the page says how many – and the account starts from it: the balance before the year, the running balance, the year's interest and the PDF, which names the day, the amount and the source. It bears interest from the day after, as money paid out that day would. It is **principal only**: interest of earlier years that is still owed is not entered – simple interest never becomes part of the balance – and stays in the ledger's opening balance of the account of accrued interest. No booking is exported for it ([export.md](export.md)). Which amount is the right one is for the tax adviser.

**The interest** stands below the movements, line by line: from, to, days, balance, rate, interest, and the fiscal year's sum – each line is balance × rate × days ÷ days of the year, rounded to the cent (`@le-space/interest`). One balance per lender bears one rate at a time: a **default rate** in _Einstellungen → Buchhaltung → Darlehen an die Firma_, and per lender **own rates, each valid from a day** – from that day on the lender's rate holds for the whole balance, before it the default. No rate is never assumed: without one nothing is computed and the page says so; interest-free is said with 0 %. Interest is simple, never added to the balance (§ 248 BGB). The days are counted as they are over 365 or 366 (act/act) unless act/365 or 30/360 is chosen for the lender; the day money comes bears no interest yet, the day it goes back still does (§ 187 Abs. 1 BGB). A booking without a euro value holds the interest back, since the balance is not known.

**A payment of interest is not a repayment.** Money out to a lender whose purpose names interest (_Zinsen_, _Darlehenszinsen_, _interest_) and no repayment pays interest; so does money out you mark as _eine Zinszahlung_ when marking the booking. It pays off no loan: it is not in the balance and not among the movements, and the interest of the year is computed as if it were not there. The loan page and the PDF list the interest paid in the fiscal year apart, with its sum. It is proposed against the account of **accrued interest** – what the year-end lines built up – once that account is saved, never against the loan account. A purpose that names both ("Tilgung und Zinsen") stays a repayment until you say what it is.

**One transfer that pays both** is marked as _Rückzahlung und Zinsen zugleich_ with the part that is interest in euros – more than nothing, less than the payment. The rest pays the loan back and stands in the balance; the interest part stands with the interest paid. The booking is proposed against the loan account, and the export writes **two lines** that add up to the payment: the loan on its account, the interest against the account of accrued interest ([export.md](export.md)). The split is your word, never guessed: Belege does not compute how much of a payment is interest.

**The loan account as PDF** (_Darlehenskonto als PDF_ on the page) is a PDF/A-2b per lender and fiscal year: the head with lender, company, fiscal year, rates and day count, the movements between the balance before the year and at its end, the interest lines and their sum – or the reason the interest is held back. Its number is derived, never counted: `DK-<fiscal year>-<the lender's number>`, e.g. `DK-2026-1`, the same whenever it is drawn. It is meant as the receipt of the year's interest booking; the loan agreement itself it does not replace.

The year's interest goes into the closing export as DATEV lines with this PDF as their receipt ([export.md](export.md)). Not yet built (#1258): tax withheld on interest is not booked; a payment in crypto without a euro value cannot be split. To check with the tax adviser: arm's-length terms – the rate above all – and the written agreement (also § 181 BGB when the lender signs for the company), the day count and that interest is not compounded, how a loan in crypto is treated – here as a euro loan paid in kind –, the accounts, and what the lender has to declare (the interest is income of theirs, whether paid out or not is for the adviser). This is not tax advice.

## Vendor accounts

Some vendors never pair one payment with one receipt: a prepaid tariff books top-ups, and its monthly "invoices" are statements of what the credit was used for. _Lieferantenkonto ansehen_ (in a payment or a receipt) puts the vendor's payments and receipts on one timeline with a running balance: opening balance + top-ups − consumption. It names what does not add up:

- a negative balance;
- a month without a statement;
- top-ups without any statement;
- a January statement that may bill the year before.

_Als Guthabenkonto führen_ makes the statements document the top-ups: no question per top-up, and the statements count as covered. The opening balance per year can be entered ([`app/src/lib/matching/vendor-account.js`](../app/src/lib/matching/vendor-account.js)).
