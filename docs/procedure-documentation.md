# Template: procedure documentation for a small business using Belege

_Deutsch: [procedure-documentation.de.md](procedure-documentation.de.md)_

> **This is a template, no tax advice and no legal advice.** No tax adviser has reviewed it. Filled in, it describes your procedure. It does not by itself put your books in order. Have your tax adviser look at it. What the GoBD ask and where Belege has gaps is in [gobd.md](gobd.md).

The German version comes first: a German tax office works in German. This translation is for people who prefer to read or prepare it in English.

## How to use the template

1. Copy the text from "Procedure documentation" on into a document of your own. **Do not put the filled-in document into a public repository.**
2. Fill in every marked place:
   - `[FILL IN: …]`: only you know this.
   - `[CHOOSE: … / …]`: keep what is true and strike out the rest.
3. Text without a mark describes what Belege does for everybody (checked against the code of version 0.83.1, 2026-12-30). Check it when you use a newer version.
4. Describe **what you really do**, not what you would like to do. Document and practice must match ([GoBD][gobd], Rz. 154).
5. With every change: a new version, an entry in the version history, and the old version kept.

The structure follows the GoBD, Rz. 153 (general description, user, technical system and operations documentation), with the internal controls (Rz. 102) and the version history (Rz. 154) added.

Examples in _italics_ are made up, and so is the company _Beispielwerkstatt GmbH_. Replace or delete them.

---

## Procedure documentation

| Item                 | Content                                                  |
| -------------------- | -------------------------------------------------------- |
| Business             | `[FILL IN: name, legal form]` _(Beispielwerkstatt GmbH)_ |
| Address              | `[FILL IN]`                                              |
| Responsible          | `[FILL IN: name, position]`                              |
| Tax adviser          | `[FILL IN: firm, contact]`                               |
| Version              | `[FILL IN: number]` _(1.0)_                              |
| Valid from           | `[FILL IN: date]`                                        |
| Checked and approved | `[FILL IN: name, date]`                                  |

### 1. General description

#### 1.1 The business

- What it does: `[FILL IN]` _(repairs and sells tools)_
- Fiscal year: `[FILL IN]` _(calendar year)_
- Determination of profit: `[CHOOSE: balance sheet / cash accounting (Einnahmen-Überschussrechnung)]`
- VAT: `[CHOOSE: on invoices issued (Soll) / on payments received (Ist) / small business (Kleinunternehmer)]`
- Bookings a month, roughly: `[FILL IN]`

#### 1.2 What Belege is for and what not

Belege is pre-accounting. It collects payments and receipts, links them, keeps a confirmed account for each payment, and hands over a month as a DATEV batch with the receipt files. Posting, locking and closing happen in the financial accounting.

| Task                                   | System                                                           |
| -------------------------------------- | ---------------------------------------------------------------- |
| Collect payments and incoming receipts | Belege                                                           |
| Write outgoing invoices                | `[FILL IN: program]`                                             |
| Financial accounting, locking          | `[FILL IN: program]`, kept by `[CHOOSE: us / the tax adviser]`   |
| Cash                                   | `[CHOOSE: no cash transactions / FILL IN: cash book, procedure]` |
| Payroll                                | `[FILL IN: program or provider / not applicable]`                |
| Long-term storage of the originals     | `[FILL IN: system and place]`                                    |

Belege has no cash book. Cash transactions go through the procedure named above.

#### 1.3 The way of a receipt

```mermaid
flowchart LR
    A[A receipt arrives] --> B[Belege: file and SHA-256]
    C[A payment on the account] --> D[Belege: booking]
    B --> E[Link]
    D --> E
    E --> F[Confirm the account]
    F --> G[Check list and export]
    G --> H[Financial accounting: import, check, lock]
    G --> I[Store the export ZIP]
```

#### 1.4 Who does what

| Task                        | Person      | Deputy      |
| --------------------------- | ----------- | ----------- |
| Bring in receipts           | `[FILL IN]` | `[FILL IN]` |
| Link and confirm accounts   | `[FILL IN]` | `[FILL IN]` |
| Check and export the month  | `[FILL IN]` | `[FILL IN]` |
| Import and lock             | `[FILL IN]` | `[FILL IN]` |
| Check backup and restore    | `[FILL IN]` | `[FILL IN]` |
| Passkeys and recovery words | `[FILL IN]` | `[FILL IN]` |

### 2. User documentation

How to use Belege is described in its documents. In the edition of the version in use they are part of this documentation: [features](features.md), [bank accounts](banking.md), [matching](matching.md), [export](export.md), [AI](ai.md), [outlays](outlays.md), [travel](travel.md), [crypto](crypto.md). `[FILL IN: where a copy of the documents is kept]`

#### 2.1 Bringing in receipts

| Way in              | How it gets to Belege                                         | When                              |
| ------------------- | ------------------------------------------------------------- | --------------------------------- |
| E-mail              | `[CHOOSE: fetched from the receipts mailbox / file uploaded]` | `[FILL IN]` _(every working day)_ |
| Customer portal     | `[FILL IN]`                                                   | `[FILL IN]`                       |
| Paper               | `[CHOOSE: none / scanned as in 2.2]`                          | `[FILL IN]`                       |
| Document management | `[CHOOSE: none / fetched from Paperless]`                     | `[FILL IN]`                       |

- Belege stores the file as it arrives, with its SHA-256. The same file does not come in twice.
- An XRechnung stays XML. For ZUGFeRD the PDF and the embedded XML are kept.
- When the e-mail itself is the receipt, it is kept as `.eml`. A mail that only carries an attachment is not kept by Belege. Mails with other content that must be kept are here: `[FILL IN]`
- A mail whose sender cannot be verified waits for a confirmation. It is confirmed only after a check by: `[FILL IN]`
- Belege takes no files above 15 MiB. They are here: `[FILL IN]`

#### 2.2 Scanning paper

`[CHOOSE: There is no paper. / This instruction applies:]`

- Who scans: `[FILL IN]`
- When: `[FILL IN]` _(on the day it arrives)_
- What: `[FILL IN]` _(all invoices and till receipts, fronts and written-on backs)_
- With what and in which quality: `[FILL IN]`
- Legibility and completeness checked by: `[FILL IN]`
- Errors are written down in: `[FILL IN]`
- The paper is then `[CHOOSE: kept in … / destroyed after …, except: …]`

#### 2.3 Bringing in payments

| Account                 | Way                                                              | When        |
| ----------------------- | ---------------------------------------------------------------- | ----------- |
| `[FILL IN]` _(Konto A)_ | `[CHOOSE: CAMT.053 file / Hibiscus / Enable Banking / card CSV]` | `[FILL IN]` |
| `[FILL IN]` _(Konto B)_ | `[FILL IN]`                                                      | `[FILL IN]` |

- Every bank line becomes a booking of its own. Belege recognises lines it already has and does not add them twice.
- When the bank changes a booking later, Belege marks it. Its account must then be confirmed again.
- **Belege does not keep the bank's file.** The originals (CAMT, CSV, PDF statements) are here: `[FILL IN: place, who, when]`

#### 2.4 Linking and confirming accounts

- Belege links sure pairs of payment and receipt by fixed rules. It puts unsure ones to a person as a question.
- An account is a suggestion until a person confirms it.
- AI: `[CHOOSE: not used / used, model and provider: …]`. It runs only on request and only suggests.
- When a receipt is missing, this happens: `[FILL IN]` _(ask for it; an own voucher with a reason only when there can be none)_
- Questions are settled by: `[FILL IN]`

#### 2.5 Exporting and handing over a month

1. All payments and receipts of the month are in. Cut-off: `[FILL IN]` _(the 10th of the following month)_
2. Compare the balances in Belege with the bank's statements.
3. Work through the check list on the export page. Bookings without a confirmed account hold the export back. `[CHOOSE: The suspense account for unclear bookings is off. / It is on, account: … Settled by: …]` Missing receipts are only a hint and are handled like this: `[FILL IN]`
4. Download the export. The ZIP holds the batch, the receipts, statements made by Belege and an overview. Each receipt carries a number `YYYY-MM-NNN`.
5. Store the ZIP unchanged: `[FILL IN: place]`
6. Handed to the financial accounting by: `[FILL IN]` _(the end of the following month)_, in this way: `[FILL IN]`
7. Import, check and lock there: `[FILL IN: who, by when]`

#### 2.6 Corrections after the export

Belege does not lock an exported month. So:

- After the export nobody changes a booking of the month any more, except by this rule: `[FILL IN]` _(only with a note and after talking to the bookkeeping)_
- The export page shows what differs since the last export. It is checked: `[FILL IN]` _(before every new export, for all months of the year)_
- **Batch not locked yet:** delete the old batch in the financial accounting, export again, import again. Both ZIPs are kept.
- **Batch locked:** the correction is posted in the financial accounting, with a reference to the original booking. Belege writes no lines for it.
- When a booking or a receipt arrives late for a locked month: `[FILL IN: settle with the tax adviser]`

### 3. Technical system documentation

#### 3.1 Structure

- Belege is a web app. It runs in the browser. The books are in the browser's storage on every admitted device. Le Space has no copy of the books.
- Overview and diagrams: [architecture.md](architecture.md). Source code: [github.com/Le-Space/belege](https://github.com/Le-Space/belege).
- Bridge, the program that fetches from bank and mailbox: `[CHOOSE: none / on the computer … / hosted at …]`

| Device                    | Operating system, browser | Who uses it | Books on it |
| ------------------------- | ------------------------- | ----------- | ----------- |
| `[FILL IN]` _(office PC)_ | `[FILL IN]`               | `[FILL IN]` | `[FILL IN]` |
| `[FILL IN]`               | `[FILL IN]`               | `[FILL IN]` | `[FILL IN]` |

#### 3.2 Program version

- The version is in the app's footer. Every version has a [release page](https://github.com/Le-Space/belege/releases) with its IPFS CID, a fingerprint of its files. With it the version can be checked: [verify.md](verify.md).
- A new version waits until somebody presses _Neu laden_ (reload).
- Versions in use: see table 6.2.

#### 3.3 Data and encryption

- The books consist of collections: payments, receipts, partners, accounts, settings, links, questions, history, trips.
- Every record carries an id, the time it was made and last changed, and the identity that wrote it. All of the owner's devices write under one shared identity, each member under its own. The times come from the device's clock.
- Records and receipt files are encrypted. A passkey of the books opens the keys, or else the 24 recovery words ([keys.md](keys.md)).

#### 3.4 Changes and deletions

- A change appends a new version to a signed log chained by hashes. Earlier versions stay in it. A deletion is a mark.
- The app shows only the latest version. There is no view of earlier versions.
- When two devices changed the same payment, receipt or link at the same time, the app shows both versions and a person chooses. The choice is a new version and appears in the history.
- The history names fetches, imports, decisions and exports. It does not contain every change.
- Moving the books and "new keys for the books" take over only each record's latest version. Before that, a full backup is made and kept: `[FILL IN: place]`

#### 3.5 Interfaces

| From              | To                   | Format                                          | Used                 |
| ----------------- | -------------------- | ----------------------------------------------- | -------------------- |
| Bank              | Belege               | CAMT.053, card CSV, Hibiscus or Enable Banking  | `[CHOOSE: yes / no]` |
| Receipts mailbox  | Belege               | IMAP, read only                                 | `[CHOOSE: yes / no]` |
| Invoicing program | Belege               | `[FILL IN]`                                     | `[CHOOSE: yes / no]` |
| Belege            | Financial accounting | ZIP with a DATEV batch (EXTF, CSV) and receipts | yes                  |
| Belege            | Language model       | text of the receipt or booking                  | `[CHOOSE: yes / no]` |
| Belege            | Backup               | sealed file                                     | see 4.2              |

#### 3.6 Settings that decide the result

| Setting                                              | Value       | Valid from  |
| ---------------------------------------------------- | ----------- | ----------- |
| Chart of accounts                                    | `[FILL IN]` | `[FILL IN]` |
| Ledger accounts of the bank accounts                 | `[FILL IN]` | `[FILL IN]` |
| Invoice and payment as two bookings                  | `[FILL IN]` | `[FILL IN]` |
| Suspense account for unclear bookings                | `[FILL IN]` | `[FILL IN]` |
| Rate source and valuation method for crypto, if used | `[FILL IN]` | `[FILL IN]` |

Belege keeps the settings used with every export. There is no view of earlier settings. So every change is noted here, too.

### 4. Operations documentation

#### 4.1 Access

- The books open with a passkey. There is no password.
- Passkeys: `[FILL IN: how many, where, who]` _(one on the office PC, a security key in the safe)_
- Recovery words: `[FILL IN: made on, where they are kept]`. **The words themselves are never in this document.**
- Members of the books: see 5.1.
- When somebody leaves: take the member out and give the books new keys (mind 3.4 first). Responsible: `[FILL IN]`

#### 4.2 Backup

| Backup                                  | Place       | How often   | Checked by  |
| --------------------------------------- | ----------- | ----------- | ----------- |
| `[CHOOSE: Aleph Cloud / file / folder]` | `[FILL IN]` | `[FILL IN]` | `[FILL IN]` |
| `[FILL IN: second, independent backup]` | `[FILL IN]` | `[FILL IN]` | `[FILL IN]` |

- A backup holds the books' databases with their logs and the receipt files, sealed ([backup.md](backup.md)).
- On Aleph Cloud it stays only while there are credits. The balance is checked by: `[FILL IN]`
- The backup into a folder runs only while Belege is open. The folder keeps only the newest chains.
- Restore on an empty device practised: `[FILL IN: how often, last on, result]`

#### 4.3 Retention

| Document                                       | Place       | Period                     |
| ---------------------------------------------- | ----------- | -------------------------- |
| Accounting vouchers                            | `[FILL IN]` | 8 years                    |
| Bank statements and the bank's files           | `[FILL IN]` | `[FILL IN: 8 or 10 years]` |
| Export ZIPs                                    | `[FILL IN]` | `[FILL IN: 8 or 10 years]` |
| Books in Belege, with a device that opens them | `[FILL IN]` | `[FILL IN: 8 or 10 years]` |
| Books and locking of the financial accounting  | `[FILL IN]` | 10 years                   |
| This documentation, all versions               | `[FILL IN]` | 10 years                   |

The periods start at the end of the calendar year and can run longer ([§ 147 (3) and (4) AO][ao147]). Before anything is deleted, ask: `[FILL IN]`

Place of the data: the books are readable on the devices in 3.1, in: `[FILL IN: country]`. Backups are: `[FILL IN: place; on Aleph Cloud it cannot be chosen, sealed; the tax adviser's view of …]`

#### 4.4 Failures and changes

- Device lost or broken: get the books from a backup or a second device. Responsible: `[FILL IN]`
- Belege not available: collect receipts and statements in `[FILL IN]`, bring them in later.
- Change to another program: first export all months, make a full backup, and keep a device with the books until `[FILL IN: settle with the tax adviser]`.

#### 4.5 A tax audit

- Contact: `[FILL IN]`
- First the financial accounting: `[FILL IN: who gives which access]`
- From Belege: the months' export ZIPs with batch, overview and receipts. Looking at a device: `[FILL IN: which device, who unlocks it]`
- Belege has no export of its own for auditors and no read access limited to a period. Whoever is admitted as _Reads along_ sees the whole books.

### 5. Internal controls

#### 5.1 Permissions

| Person      | Role in Belege                         | Access to the bridge | From        | Until       |
| ----------- | -------------------------------------- | -------------------- | ----------- | ----------- |
| `[FILL IN]` | Owner                                  | yes                  | `[FILL IN]` | `[FILL IN]` |
| `[FILL IN]` | `[CHOOSE: Writes along / Reads along]` | `[CHOOSE: yes / no]` | `[FILL IN]` | `[FILL IN]` |

Whoever _writes along_ may change everything in the books. Belege does not enforce approval by two people. We handle this as follows: `[FILL IN]` _(Whoever confirms the accounts does not check the export. In a business of two: the tax adviser checks samples.)_

#### 5.2 Checks

| Check                                              | What Belege does for it                                                       | How often               | Who         | Evidence    |
| -------------------------------------------------- | ----------------------------------------------------------------------------- | ----------------------- | ----------- | ----------- |
| All accounts fetched, balances agree with the bank | shows computed balances in the statement; does not compare them with the bank | `[FILL IN]` _(monthly)_ | `[FILL IN]` | `[FILL IN]` |
| Payments without a receipt settled                 | lists them                                                                    | `[FILL IN]`             | `[FILL IN]` | `[FILL IN]` |
| Receipts without a payment settled                 | lists open invoices                                                           | `[FILL IN]`             | `[FILL IN]` | `[FILL IN]` |
| Duplicate receipts                                 | refuses the same file                                                         | `[FILL IN]`             | `[FILL IN]` | `[FILL IN]` |
| Accounts and tax keys, sample                      | keeps the confirmation                                                        | `[FILL IN]`             | `[FILL IN]` | `[FILL IN]` |
| Automatic links, sample                            | says in the overview how each was linked                                      | `[FILL IN]`             | `[FILL IN]` | `[FILL IN]` |
| Exported months unchanged                          | shows differences from the last export                                        | `[FILL IN]`             | `[FILL IN]` | `[FILL IN]` |
| Batch imported and locked                          | nothing, this happens in the financial accounting                             | `[FILL IN]`             | `[FILL IN]` | `[FILL IN]` |
| The devices' clocks are right                      | nothing                                                                       | `[FILL IN]`             | `[FILL IN]` | `[FILL IN]` |
| Backup there, restore practised                    | reminds of an old backup                                                      | `[FILL IN]`             | `[FILL IN]` | `[FILL IN]` |
| Permissions and passkeys still right               | shows members and passkeys                                                    | `[FILL IN]` _(yearly)_  | `[FILL IN]` | `[FILL IN]` |

#### 5.3 Log of checks

| Date        | Check       | Result      | Action      | Name        |
| ----------- | ----------- | ----------- | ----------- | ----------- |
| `[FILL IN]` | `[FILL IN]` | `[FILL IN]` | `[FILL IN]` | `[FILL IN]` |

### 6. Version history

#### 6.1 Versions of this documentation

| Version             | Valid from  | What changed and why          | Name        | Old version kept in |
| ------------------- | ----------- | ----------------------------- | ----------- | ------------------- |
| `[FILL IN]` _(1.0)_ | `[FILL IN]` | `[FILL IN]` _(first version)_ | `[FILL IN]` | `[FILL IN]`         |

#### 6.2 Versions in use

| Program                           | Version     | CID (Belege) | From        | Until       |
| --------------------------------- | ----------- | ------------ | ----------- | ----------- |
| Belege                            | `[FILL IN]` | `[FILL IN]`  | `[FILL IN]` | `[FILL IN]` |
| Bridge, if used                   | `[FILL IN]` | –            | `[FILL IN]` | `[FILL IN]` |
| `[FILL IN: financial accounting]` | `[FILL IN]` | –            | `[FILL IN]` | `[FILL IN]` |

[gobd]: https://ao.bundesfinanzministerium.de/ao/2026/Anhaenge/BMF-Schreiben-und-gleichlautende-Laendererlasse/Anhang-33/anhang-33.html
[ao147]: https://www.gesetze-im-internet.de/ao_1977/__147.html
