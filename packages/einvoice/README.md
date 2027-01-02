# @le-space/einvoice

An invoice as an e-invoice, one writer for Le Space's tools – the [invoice app](https://github.com/Le-Space/invoice) and the invoice that comes with every paid request of the [Eigenbeleg](https://github.com/Le-Space/eigenbeleg-agent) API ([eigenbeleg-agent#124](https://github.com/Le-Space/eigenbeleg-agent/issues/124)):

- **CII XML** (UN/CEFACT D16B) as an **XRechnung 3.0** or for a **ZUGFeRD / Factur-X** in the **EN 16931** profile (`ciiXml`, `facturxXml`). One XML, two guidelines (BT-24); an XRechnung is EN 16931 with more rules, so it passes both.
- **Factur-X PDF/A-3b** around a page the caller drew (`makeFacturX`): XMP with the Factur-X extension schema, an sRGB output intent, the XML as an associated file, a file id from the XML (the same invoice is the same bytes). `readFacturXml` reads the XML back out. A buyer addressed by a Leitweg-ID (a German public body) gets the XRECHNUNG profile, everybody else EN 16931 (`facturxProfile`).
- **The checks** KoSIT would otherwise reject an invoice for (`einvoiceProblems`), each with its rule (`BR-DE-6`, `BR-AE-02`, `PEPPOL-EN16931-R010` …) and the field it is about, so a form can say what to fill in before an invoice is issued. `profile: 'en16931'` leaves out what only XRechnung asks for (contact, phone, e-mail addresses, buyer reference, IBAN).
- **The totals** a printed page and the XML both add up from (`computeTotals`): integer units of the currency in BigInt, VAT per rate, rounded once, half away from zero.
- **VAT modes** (`taxMode`): `standard` (19 %, 7 %, 0 % per line), `reverse-charge` (AE, both VAT ids, the § 13b UStG note), `not-taxable` (O, a B2B service outside the EU, § 3a Abs. 2 UStG, no VAT id on either side), `intra-eu-supply` (K), `export` (G), `exempt` (E, the § 4 number named), `kleinunternehmer` (§ 19 UStG). The exemption texts are a first wording, not tax advice.
- **A small-amount invoice** (§ 33 UStDV, at most 250 € gross, `isSmallAmount`) may leave the buyer out and needs no e-invoice; EN 16931 needs the buyer's name (BR-7), so without a buyer there is none, and `ciiXml` says so (`buyerName`).

Credit notes (type 381, `creditNoteFor`), invoices paid before they were written (`paid`: everything prepaid, nothing due, no IBAN asked for), payment terms with a due date, and an invoice in another ISO currency with its VAT in euros beside it (BT-111) are written too. A crypto currency has no ISO 4217 code, so an invoice in one has no e-invoice (`BR-CL-04`); write it in euros at the rate of the day.

An invoice that can also be paid online names the page (`paymentLink`, an https URL). EN 16931 has no field for a payment link, so it goes into the text of the payment means (BT-82, `ram:Information`) beside the account, in every guideline: `Online bezahlen: https://…`, the link last, so a program finds it as the text's only URL. The account stays, the transfer stays possible, and without a link the XML is the same as before. A credit note and an invoice already paid carry none; a link nobody can follow is a problem (`paymentLink`).

What it does not do: numbering, storage, the PDF's layout, the VIES check of a VAT id. Those are the caller's.

```js
import {
	ciiXml,
	einvoiceProblems,
	facturxProfile,
	facturxXml,
	makeFacturX
} from '@le-space/einvoice';
import { PDFHexString, PDFName, PDFString } from 'pdf-lib';

const invoice = {
	number: '2026-00000-001',
	issueDate: '2026-10-20',
	deliveryDate: '2026-10-15',
	taxMode: 'reverse-charge',
	paid: { on: '2026-10-20', via: 'USDC (Base)', reference: '0x…' },
	seller: { name: 'Wolkenfabrik Hosting GmbH', vatId: 'DE123456789' /* address, contact … */ },
	buyer: { name: 'Muster Handels GmbH', country: 'AT', vatId: 'ATU12345678' /* … */ },
	lines: [{ description: 'Eigenbeleg', quantity: 1, unit: 'Stück', unitPrice: '741' }] // cents, net
};
einvoiceProblems(invoice); // [] or [{ code: 'buyerVatId', rule: 'BR-AE-02', field: 'buyer.vatId' }, …]
const xrechnung = ciiXml(invoice); // throws while a problem is left

// A Factur-X: draw the page (with @le-space/pdf's fonts, say), then
makeFacturX(
	pdf,
	{ PDFName, PDFString, PDFHexString },
	{
		xml: facturxXml(invoice),
		profile: facturxProfile(invoice),
		title: 'Rechnung 2026-00000-001',
		date: new Date('2026-10-20T09:00:00Z'),
		producer: 'Example'
	}
);
```

```bash
pnpm --filter @le-space/einvoice test    # Node, and a scenario in Chromium
pnpm --filter @le-space/einvoice kosit   # the samples through KoSIT (Java 11+)
pnpm --filter @le-space/einvoice samples out/   # the samples as XML and PDF, for veraPDF
```

In CI (`.github/workflows/packages.yml`) KoSIT checks every made-up sample (`test/support/samples.js`) as an XRechnung and the XML read back out of each Factur-X by its profile, and veraPDF checks every Factur-X against PDF/A-3B.

Moved from Le-Space/invoice (`src/core/xrechnung.js`, `facturx.js`, `xrechnung-rules.js`, `tax-modes.js`, the totals of `money.js`, `scripts/kosit.sh`; Le-Space/invoice#19, #54), which uses it from here on. AGPL-3.0-or-later.
