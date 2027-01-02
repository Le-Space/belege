# The GoBD and Belege

_Deutsch: [gobd.de.md](gobd.de.md)_

The GoBD are the German tax administration's rules for electronic books, records and receipts. This page says what they ask, what Belege does today, what it does not do, and what stays with the business.

> **This is no tax advice and no legal advice.** No tax adviser has reviewed this page. We read the linked sources ourselves and checked the statements about Belege against the code (as of 2026-12-30, version 0.83.1). What applies to your business is for you and your tax adviser to settle.

## The short version

- **Belege has no certificate and promises no conformity.** Whether books are in order always depends on how a business works, too. The tax administration issues no positive attestations itself, and those of third parties do not bind it ([GoBD][gobd], margin nos. 179–181).
- **Belege is no financial accounting.** It collects payments and receipts, links them, and hands a month to your bookkeeping. Posting and locking happen there.
- **Belege locks no month.** You can change a record after its export, too. Belege keeps what was exported and shows what differs. It does not prevent the change.
- **Belege is no archive.** Keep receipts, bank statements and every export ZIP in another place as well.
- **You need a procedure documentation** (_Verfahrensdokumentation_). A [template](procedure-documentation.md) is included.

## Where the rules come from

GoBD is short for the "principles for properly keeping and storing books, records and documents in electronic form, and for data access". It is a letter of the German Federal Ministry of Finance of 2019-11-28, amended on 2024-03-11 and on [2025-07-14][aenderung]. The margin numbers (Rz.) on this page are those of the [version in the ministry's 2026 AO handbook][gobd]. The sources are in German; the English wording here is ours.

The GoBD interpret statutes, above all:

| Statute                                                  | What it says                                                                                                                  |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| [§ 145 AO][ao145]                                        | An expert third party must be able to get an overview within reasonable time                                                  |
| [§ 146 AO][ao146]                                        | Record singly, completely, correctly, in time and in order; the original content stays ascertainable; where books may be kept |
| [§ 147 AO][ao147]                                        | What to keep and for how long, and how the tax office accesses the data                                                       |
| [§ 158][ao158] and [§ 162 AO][ao162]                     | What defects can lead to: the books may lose their evidential value, and the tax office may estimate                          |
| [§ 238][hgb238], [§ 239][hgb239] and [§ 257 HGB][hgb257] | The same principles for merchants                                                                                             |
| [§ 14][ustg14] and [§ 14b UStG][ustg14b]                 | Invoices: authenticity, integrity, legibility and storage                                                                     |

The GoBD prescribe no technology (Rz. 10). Upstream systems and cloud services are included (Rz. 20). The business alone is responsible, even when it outsources tasks (Rz. 21). For very small businesses that determine profit by cash accounting (_Einnahmen-Überschussrechnung_), size is taken into account (Rz. 15).

### How long to keep what

| What                                                                            | How long |
| ------------------------------------------------------------------------------- | -------- |
| Books, records, annual accounts, work instructions, the procedure documentation | 10 years |
| Accounting vouchers (_Buchungsbelege_), invoices among them                     | 8 years  |
| Business letters received and sent, other documents                             | 6 years  |

The period starts at the end of the calendar year. It does not end while the documents matter for a tax whose assessment period is still running ([§ 147 (3) and (4) AO][ao147]). The 8 years also apply to older vouchers whose period had not ended by 2025-01-01 ([Art. 97 § 19a EGAO][egao]). For banks, insurers and securities institutions the same provision keeps the old periods.

## What the GoBD ask and what Belege does

"Partly" means: Belege helps, but a gap remains. The text below the table says which.

| Requirement                                 | GoBD (Rz.)     | Belege today                                                                                                                    | State    |
| ------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------- | -------- |
| From the booking to the receipt and back    | 30–35, 71–73   | Payment and receipt are linked. The export gives each receipt a number (`YYYY-MM-NNN`) that stays for a second export           | partly   |
| Complete, every transaction singly          | 36–43          | Every bank line is a record of its own. Belege shows where a receipt is missing                                                 | partly   |
| In time                                     | 45–52, 87      | Belege can fetch continuously and keeps when a record was made                                                                  | with you |
| Receipts in the format received             | 119, 131       | The receipt file stays as it came, with its SHA-256. For e-invoices the XML is kept                                             | yes      |
| Keep bank statements                        | 76, 131        | Belege takes over the bookings but **does not keep the bank's file**                                                            | no       |
| Changes visible, old content ascertainable  | 58–60, 107–111 | Every version stays in the books' log. The app **does not show earlier versions**                                               | partly   |
| Locking (_Festschreibung_)                  | 85, 110        | Belege has none. The flag in the DATEV export stays 0                                                                           | no       |
| Corrections refer to the original booking   | 64             | A new export is always the whole batch. Belege writes no reversal lines                                                         | no       |
| Settings and master data with their history | 89, 111        | Old values stay in the log. An export keeps its settings. There is no view of the history                                       | partly   |
| Internal controls                           | 100–102        | An account to confirm for each booking, a check list before the export, the roles _Writes along_ and _Reads along_, the history | partly   |
| Secure the data                             | 103–106        | Sealed backups on Aleph Cloud and as a file on your disk, sync with own devices                                                 | with you |
| Keep encrypted documents readable           | 134            | With a passkey of the books or the 24 words. When all are gone, everything is unreadable                                        | with you |
| Change of system without loss               | 142–144        | A move and new keys take along **only each record's latest version**                                                            | partly   |
| Data access in an audit                     | 158–178        | Monthly packages as ZIP, and a member who only reads. No auditor's export for a period                                          | partly   |
| Procedure documentation                     | 150–155        | A [template](procedure-documentation.md) and these documents                                                                    | with you |

### Changes: what can be traced and what cannot

- **The log.** Every collection of the books is a log in which each entry is signed and refers to earlier ones by hash. A change appends a new version; the old one stays. Deleting is only a mark.
- **What the app shows.** Only the latest version. No view says what stood there before. Whoever wants to know must read the log with technical means today. One exception: when two devices changed the same record at the same time, Belege shows both versions and lets you choose ([more](architecture.md#which-version-counts)).
- **The history** (_Verlauf_, the clock icon at the top) names fetches, imports, links, confirmed accounts, exports and more, with a member's name. **It has gaps:** an invoice total corrected by hand is noted only on the receipt itself, changed details of a trip not at all. For a confirmed account it names the new account, not the old one.
- **Times come from the device's clock.** No independent party confirms them.
- **Whoever holds the books' keys** can delete the books of this browser or start new ones. So the log does not protect against the owner.

### The export: kept, not locked

Every export writes an entry into the history: the file's SHA-256, the settings and each line's values. Without that entry there is no file. A later export does not replace it. When a month has changed since, the export page shows lines that are new, gone or changed ([export.md](export.md#a-month-exported-again-what-was-exported-is-kept-1238)).

That is no lock. Locking happens in your bookkeeping. A lock per month is planned ([#859](https://github.com/Le-Space/belege/issues/859)), not built.

### Originals

- **Receipts:** the file stays byte for byte as it arrived. For an XRechnung the XML is the file. For ZUGFeRD Belege keeps the PDF and the embedded XML. For e-invoices, keeping the structured part is usually enough (Rz. 119 and 131, [ministry letter of 2025-10-15][erechnung], no. 60).
- **E-mails:** when the mail itself is the receipt, it is kept as `.eml`. Some older receipts have only an excerpt until the mail is fetched again. A mail that only carries an attachment is not kept. That does no harm only if it holds nothing else that must be kept (Rz. 121).
- **Bank statements:** from a CAMT file, a card CSV or a fetch, Belege takes the bookings but not the file. The statement in the export ZIP is made by Belege, not by the bank. **Save the bank's own files and statements yourself.**
- **Paper:** Belege does not check that a scan is complete and legible. Before you throw paper away you need a described procedure (Rz. 136 and 139–141).

### Where the books are

Books are in principle to be kept in Germany. Electronic books may under conditions be in another EU state, in a third country only with an approval ([§ 146 (2) to (2b) AO][ao146]). Invoices kept electronically have rules of their own, including a notice to the tax office ([§ 14b (2) and (5) UStG][ustg14b]).

The books are readable only on your devices and those of your members. A backup on Aleph Cloud is a sealed copy. It can be on nodes anywhere in the world, and you cannot choose the place ([#459](https://github.com/Le-Space/belege/issues/459)). We found no source that says how such a copy is to be treated for tax purposes. **Settle this with your tax adviser.** To avoid the question, use the [free backup](backup.md#free-backup-a-file-or-a-folder) on a disk of your own.

### A backup is no archive

- Aleph Cloud keeps a backup only while the credits last.
- You can delete older chains for good. The folder on the disk keeps only the newest chains by itself.
- No backup knows a retention period.
- Without a passkey and without the recovery words nobody opens a backup, Le Space included ([keys.md](keys.md)).

### AI

A language model runs only when you ask for it. It suggests, you confirm. The history names the model and the usage ([ai.md](ai.md)). Sure pairs of payment and receipt are linked by Belege itself, by fixed rules and without AI.

## What stays with you

1. **A procedure documentation:** write it, keep it current and keep its old versions (Rz. 150–155). A missing one is no serious defect as long as the books can still be followed (Rz. 155). Do not rely on that.
2. **Work in time.** Recording non-cash transactions within ten days is considered unobjectionable; cash is to be recorded daily (Rz. 47 and 48). Belege has no cash book.
3. **Hand over to the bookkeeping promptly.** Filling the main system's journal by the end of the following month is unobjectionable only under conditions: the upstream system must already serve as the record, and the single data are kept (Rz. 87). Whether Belege is enough for that is for your tax adviser.
4. **Lock** in your bookkeeping, and correct there afterwards.
5. **Keep the bank's originals, paper and the export ZIPs** outside Belege.
6. **Back up and practise the restore.** Two passkeys, the words on paper, two backups in different places.
7. **Check, and write it down** (Rz. 100): who may do what, who checked what and when. Belege enforces no separation of duties and no approval by two people.
8. **Before a move, before new keys and before "Alles in diesem Browser löschen"** make a full backup and keep it, with a passkey for it. Only there the earlier versions remain.
9. **Keep it readable.** In an audit you have to make the data readable and give the tax office access ([§ 147 (5) and (6) AO][ao147]). Keep a device ready that opens the books.

## To settle with the tax adviser

- Is Belege an upstream system with record-keeping duties of its own in your case, or does only your bookkeeping count?
- Is the log with every version enough when the app does not show them?
- Which of the bank's data must you keep when Belege fetches directly from the bank?
- How is a sealed backup outside the EU to be treated?
- What belongs in your procedure documentation, and who reviews it?

## More

- [Template for the procedure documentation](procedure-documentation.md)
- [Export](export.md), [backup](backup.md), [keys](keys.md), [what Belege protects against](threat-model.md)
- The analysis and the planned stages: [#859](https://github.com/Le-Space/belege/issues/859); the legal framework: [#63](https://github.com/Le-Space/belege/issues/63)

[gobd]: https://ao.bundesfinanzministerium.de/ao/2026/Anhaenge/BMF-Schreiben-und-gleichlautende-Laendererlasse/Anhang-33/anhang-33.html
[aenderung]: https://www.bundesfinanzministerium.de/Content/DE/Downloads/BMF_Schreiben/Weitere_Steuerthemen/Abgabenordnung/2025-07-14-GoBD-2-aenderung.html
[erechnung]: https://www.bundesfinanzministerium.de/Content/DE/Downloads/BMF_Schreiben/Steuerarten/Umsatzsteuer/Umsatzsteuer-Anwendungserlass/2025-10-15-einfuehrung-obligatorische-e-rechnung.pdf?__blob=publicationFile&v=5
[ao145]: https://www.gesetze-im-internet.de/ao_1977/__145.html
[ao146]: https://www.gesetze-im-internet.de/ao_1977/__146.html
[ao147]: https://www.gesetze-im-internet.de/ao_1977/__147.html
[ao158]: https://www.gesetze-im-internet.de/ao_1977/__158.html
[ao162]: https://www.gesetze-im-internet.de/ao_1977/__162.html
[egao]: https://www.gesetze-im-internet.de/aoeg_1977/art_97__19a.html
[hgb238]: https://www.gesetze-im-internet.de/hgb/__238.html
[hgb239]: https://www.gesetze-im-internet.de/hgb/__239.html
[hgb257]: https://www.gesetze-im-internet.de/hgb/__257.html
[ustg14]: https://www.gesetze-im-internet.de/ustg_1980/__14.html
[ustg14b]: https://www.gesetze-im-internet.de/ustg_1980/__14b.html
