// DATEV's own description of the DATEV-Format (EXTF), format version 13 of
// the Buchungsstapel, as the developer portal documents it (#1241):
//   developer.datev.de/de/file-formats/details/datev-format/format-description/header
//   developer.datev.de/de/file-formats/details/datev-format/format-description/booking-batch
// read 2026-12-26. Per field: its number (the position in this list), the
// heading of DATEV's table and its regular expression, as printed there.
// datev-format.spec.js checks what datev.js writes against them. No data of
// anyone's books: the example header is DATEV's.
//
// Where the portal's print is not usable as it stands, the list says so:
//   - header 7, 23, 25, 26, 29: `^[]$` (an empty field) is no valid
//     expression in JavaScript; here `^$`
//   - column 6 "WKZ Basisumsatz" is printed without an expression; here the
//     one of "WKZ Umsatz"

/* eslint-disable belege/no-german -- the DATEV format is German (#192) */

/** DATEV's example of a valid Buchungsstapel header. */
export const DATEV_HEADER_EXAMPLE =
	'"EXTF";700;21;"Buchungsstapel";13;20240130140440439;;"RE";"";"";29098;55003;20240101;4;20240101;20240831;"Buchungsstapel";"WD";1;0;0;"EUR";;"";;;"03";;;"";""';

const YMD = '([2])([0])([0-9]{2})(0[1-9]|1[0-2])(0[1-9]|[1-2][0-9]|3[0-1])';
const DMY = '((0[1-9]|[1-2]\\d|3[0-1])(0[1-9]|1[0-2])([2])([0])(\\d{2}))';

/** The 31 header fields: [heading, expression]. @type {readonly (readonly [string, string])[]} */
export const DATEV_HEADER = Object.freeze([
	['Kennzeichen', '^["](EXTF|DTVF)["]$'],
	['Versionsnummer', '^(700)$'],
	['Formatkategorie', '^(16|20|21|46|48|65)$'],
	[
		'Formatname',
		'^["](Buchungsstapel|Wiederkehrende Buchungen|Debitoren/Kreditoren|Kontenbeschriftungen|Zahlungsbedingungen|Diverse Adressen)["]$'
	],
	['Formatversion', '^(2|4|5|13)$'],
	['Erzeugt am', `^${YMD}(2[0-3]|[01][0-9])([0-5][0-9])([0-5][0-9][0-9][0-9][0-9])$`],
	['Importiert', '^$'],
	['Herkunft', '^["]\\w{0,2}["]$'],
	['Exportiert von', '^["]\\w{0,25}["]$'],
	['Importiert von', '^["]\\w{0,25}["]$'],
	['Beraternummer', '^(\\d{4,6}|\\d{7})$'],
	['Mandantennummer', '^\\d{1,5}$'],
	['WJ-Beginn', `^${YMD}$`],
	['Sachkontenlänge', '^[4-8]$'],
	['Datum von', `^${YMD}$`],
	['Datum bis', `^${YMD}$`],
	['Bezeichnung', '^["][\\w.-/ ]{0,30}["]$'],
	['Diktatkürzel', '^["]([A-Z]{2}){0,2}["]$'],
	['Buchungstyp', '^[1-2]$'],
	['Rechnungslegungszweck', '^(0|30|40|50|64)$'],
	['Festschreibung', '^(0|1)$'],
	['WKZ', '^["]([A-Z]{3})["]$'],
	['Reserviert', '^$'],
	['Derivatskennzeichen', '^["]["]$'],
	['Reserviert', '^$'],
	['Reserviert', '^$'],
	['Sachkontenrahmen', '^["](\\d{2}){0,2}["]$'],
	['ID der Branchenlösung', '^\\d{0,4}$'],
	['Reserviert', '^$'],
	['Reserviert', '^["]["]$'],
	['Anwendungsinformation', '^["].{0,16}["]$']
]);

const AMOUNT = '^(?!0{1,10}\\,00)\\d{1,10}\\,\\d{2}$';
const ACCOUNT = '^(?!0{1,9}$)(\\d{1,9})$';
const TEXT = (/** @type {number} */ n) => `^(["].{0,${n}}["])$`;

/** `Beleginfo-Art 1`, `Beleginfo-Inhalt 1`, … @param {string} name @param {number} count */
const pairs = (name, count) =>
	Array.from({ length: count }, (_, i) => [
		/** @type {const} */ ([`${name} Art ${i + 1}`, TEXT(20)]),
		/** @type {const} */ ([`${name} Inhalt ${i + 1}`, TEXT(210)])
	]).flat();

/**
 * The 125 columns of a booking: [heading, expression]. The headings of the
 * Beleginfo and Zusatzinformation pairs are printed as "Beleginfo -Art 1" and
 * "Zusatzinformation – Art 1"; here without the dash.
 *
 * @type {readonly (readonly [string, string])[]}
 */
export const DATEV_COLUMNS = Object.freeze([
	['Umsatz', AMOUNT],
	['Soll-/Haben-Kennzeichen', '^["](S|H)["]$'],
	['WKZ Umsatz', '^["]([A-Z]{3})["]$'],
	['Kurs', '^([1-9]\\d{0,3}[,]\\d{2,6})$'],
	['Basisumsatz', AMOUNT],
	['WKZ Basisumsatz', '^["]([A-Z]{3})["]$'], // printed without an expression: as WKZ Umsatz
	['Konto', ACCOUNT],
	['Gegenkonto (ohne BU-Schlüssel)', ACCOUNT],
	['BU-Schlüssel', '^(["]\\d{4}["])$'],
	['Belegdatum', '^(\\d{4})$'],
	['Belegfeld 1', '^(["][\\w$&%*+\\-\\/]{0,36}["])$'],
	['Belegfeld 2', '^(["][\\w$&%*+\\-\\/]{0,36}["])$'],
	['Skonto', '^([1-9]\\d{0,7}[,]\\d{2})$'],
	['Buchungstext', TEXT(60)],
	['Postensperre', '^(0|1)$'],
	['Diverse Adressnummer', '^(["]\\w{0,9}["])$'],
	['Geschäftspartnerbank', '^(\\d{3})$'],
	['Sachverhalt', '^(\\d{2})$'],
	['Zinssperre', '^(0|1)$'],
	['Beleglink', TEXT(210)],
	...pairs('Beleginfo', 8),
	['KOST1 Kostenstelle', '^(["][\\w ]{0,36}["])$'],
	['KOST2 Kostenstelle', '^(["][\\w ]{0,36}["])$'],
	['KOST-Menge', '^\\d{12}[,]\\d{4}$'],
	['EU-Mitgliedstaat u. UStID (Bestimmung)', TEXT(15)],
	['EU-Steuersatz (Bestimmung)', '^\\d{2}[,]\\d{2}$'],
	['Abw. Versteuerungsart', '^(["](I|K|P|S)["])$'],
	['Sachverhalt L+L', '^(\\d{1,3})$'],
	['Funktionsergänzung L+L', '^\\d{0,3}$'],
	['BU 49 Hauptfunktiontyp', '^\\d$'],
	['BU 49 Hauptfunktionsnummer', '^\\d{0,2}$'],
	['BU 49 Funktionsergänzung', '^\\d{0,3}$'],
	...pairs('Zusatzinformation', 20),
	['Stück', '^\\d{0,8}$'],
	['Gewicht', '^(\\d{1,8}[,]\\d{2})$'],
	['Zahlweise', '^\\d{0,2}$'],
	['Forderungsart', '^(["]\\w{0,10}["])$'],
	['Veranlagungsjahr', '^(([2])([0])([0-9]{2}))$'],
	['Zugeordnete Fälligkeit', `^${DMY}$`],
	['Skontotyp', '^\\d$'],
	['Auftragsnummer', TEXT(30)],
	['Buchungstyp', '^(["][A-Z]{2}["])$'],
	['USt-Schlüssel (Anzahlungen)', '^\\d{0,4}$'],
	['EU-Mitgliedstaat (Anzahlungen)', '^(["][A-Z]{2}["])$'],
	['Sachverhalt L+L (Anzahlungen)', '^\\d{0,3}$'],
	['EU-Steuersatz (Anzahlungen)', '^(\\d{1,2}[,]\\d{2})$'],
	['Erlöskonto (Anzahlungen)', '^(\\d{4,8})$'],
	['Herkunft-Kz', '^(["][A-Z]{2}["])$'],
	['Leerfeld', TEXT(36)],
	['KOST-Datum', `^${DMY}$`],
	['SEPA-Mandatsreferenz', TEXT(35)],
	['Skontosperre', '^[0|1]$'],
	['Gesellschaftername', TEXT(76)],
	['Beteiligtennummer', '^(\\d{4})$'],
	['Identifikationsnummer', TEXT(11)],
	['Zeichnernummer', TEXT(20)],
	['Postensperre bis', `^${DMY}$`],
	['Bezeichnung SoBil-Sachverhalt', TEXT(30)],
	['Kennzeichen SoBil-Buchung', '^(\\d{1,2})$'],
	['Festschreibung', '^(0|1)$'],
	['Leistungsdatum', `^${DMY}$`],
	['Datum Zuord. Steuerperiode', `^${DMY}$`],
	['Fälligkeit', `^${DMY}$`],
	['Generalumkehr', '^(["](0|1)["])$'],
	['Steuersatz', '^(\\d{1,2}[,]\\d{2})$'],
	['Land', '^(["][A-Z]{2}["])$'],
	['Abrechnungsreferenz', TEXT(50)],
	['BVV-Position (Betriebsvermögensvergleich)', '^([1|2|3|4|5])$'],
	['EU-Mitgliedstaat u. UStID (Ursprung)', TEXT(15)],
	['EU-Steuersatz (Ursprung)', '^\\d{2}[,]\\d{2}$'],
	['Abw. Skontokonto', '^(\\d{1,9})$']
]);

/**
 * Where the heading datev.js writes is not the heading of the portal's table:
 * portal → file. The file's headings are those of the example file for format
 * version 13 in the open-source gem ledermann/datev, which datev.js followed
 * first ("Basis-Umsatz" and "WKZ Basis-Umsatz" as the task asked then). DATEV
 * reads by position; which headings its own exports carry was not checked.
 */
export const HEADING_IN_FILE = Object.freeze({
	Umsatz: 'Umsatz (ohne Soll/Haben-Kz)',
	'Soll-/Haben-Kennzeichen': 'Soll/Haben-Kennzeichen',
	Basisumsatz: 'Basis-Umsatz',
	'WKZ Basisumsatz': 'WKZ Basis-Umsatz',
	'KOST1 Kostenstelle': 'KOST1 – Kostenstelle',
	'KOST2 Kostenstelle': 'KOST2 – Kostenstelle',
	'KOST-Menge': 'Kost Menge',
	'EU-Mitgliedstaat u. UStID (Bestimmung)': 'EU-Land u. USt-IdNr.',
	'EU-Steuersatz (Bestimmung)': 'EU-Steuersatz',
	'BU 49 Hauptfunktiontyp': 'BU 49 Hauptfunktionstyp',
	'Bezeichnung SoBil-Sachverhalt': 'Bezeichnung',
	'Kennzeichen SoBil-Buchung': 'Kennzeichen',
	Abrechnungsreferenz: 'Abrechnungsreferent',
	'BVV-Position (Betriebsvermögensvergleich)': 'BVV-Position'
});
