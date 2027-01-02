# Konten und der monatliche DATEV-Export

_English: [export.md](export.md)_

Einmal im Monat macht Belege eine ZIP-Datei für deine Buchhaltung. Darin liegen zwei Dinge:

- die Buchungen des Monats als **DATEV-Buchungsstapel**. Das ist eine CSV-Datei im Format EXTF, die DATEV und die meisten Buchhaltungsprogramme einlesen können.
- die Belege als Dateien.

Die ZIP-Datei entsteht in deinem Browser, und du lädst sie herunter. Nichts geht dabei an einen Server. Nichts geht an das Sprachmodell.

## Was im ZIP liegt

```
DATEV_2026-09.zip
├── HINWEIS.txt                             der Hinweis, den du vor dem Download bestätigt hast (englisch: NOTICE.txt)
├── DATEV/EXTF_Buchungsstapel_2026-09.csv   Windows-1252, für den Import
├── Belege/2026-09-001_Kabelnetz_Beispiel_GmbH.pdf
├── Belege/2026-09-002_….pdf
├── Kontoauszuege/KA-2026-09-1200_Konto_A.pdf     ein Auszug je Konto mit Buchungen im Monat
├── Kontoauszuege/KA-2026-09-1340_Kraken_BTC.pdf
└── Uebersicht_2026-09.csv                  UTF-8, zum Lesen: jede Buchung, ihr Konto, Belegnummer, wie der Beleg zugeordnet wurde
```

- **`DATEV/`** enthält den Buchungsstapel für den Import.
- **`Belege/`** enthält jeden zugeordneten Beleg. Vorn im Dateinamen steht seine Belegnummer, dahinter der Anbieter. Ein Bild bleibt ein Bild (PNG, JPG, …).
- **`Kontoauszuege/`** enthält einen Monatsauszug je Konto, siehe [Monatsauszüge](#monatsauszüge). Du kannst die Auszüge auf der Export-Seite abwählen. Standardmäßig sind sie dabei.
- **`Aktennotizen/`** gibt es nur, wenn im Monat eine private Zahlung vom Geschäftskonto ging. Dann liegt dort deine Notiz dazu als Textdatei. Sie ist der Beleg dieser Zahlung (#172).
- **`Uebersicht_<Monat>.csv`** ist zum Lesen gedacht. Sie nennt jede Buchung, ihr Konto, ihre Belegnummer und wie der Beleg zugeordnet wurde. Sie sagt auch, was nicht im Buchungsstapel steht und warum.

Der Name der ZIP-Datei sagt es, wenn sie nicht für die Buchhaltung ist:

- **`TEST_DATEV_…`**: Du hast Testbuchungen mit exportiert. So ein Paket ist zum Ausprobieren da.
- **`BEISPIEL_DATEV_…`**: Der Monat besteht nur aus Beispieldaten.

Code: `app/src/lib/export/build.js`.

### E-Rechnungen

Eine E-Rechnung ist eine Rechnung als XML-Datei. Bei ihr ist das XML das Original, das du aufbewahren musst.

- Eine **XRechnung** (#160) kommt so ins ZIP, wie sie kam: als `Belege/<Nummer>_<Anbieter>.xml`.
- Eine **ZUGFeRD- oder Factur-X-Rechnung** ist ein PDF mit eingebettetem XML. Sie kommt als PDF ins ZIP. Daneben liegt unter derselben Nummer ihr XML.
- Eine Rechnung, die die **Rechnungs-App** als XRechnung ausgestellt hat, kommt genauso hinein: ihr PDF und ihr XML als Original (#515).

### Belege aus einer E-Mail ohne Anhang

Manchmal steht eine Quittung im Text der Mail selbst, ohne Anhang. Belege bewahrt so eine Mail auf, wie sie ankam. Sie ist versiegelt wie jede andere Datei (#288). Im ZIP liegen dann zwei Dateien:

- `Belege/<Nummer>_<Anbieter>.eml`: die Mail selbst.
- ein PDF daraus mit Absender, Tag, Betreff und dem ganzen Text der Mail. Der Text kommt aus dem Textteil der Mail. Fehlt der, wird der HTML-Teil in Text umgewandelt. Das HTML selbst kommt nie ins PDF.

Ältere Belege haben das Original nicht:

- Ein Beleg, der importiert wurde, bevor Belege das Original behielt, hat nur einen Auszug vom Abruf. Der Auszug hat höchstens etwa 2.000 Zeichen.
- Das Original kommt dazu, wenn seine Mail wieder abgerufen wird. Oder du klickst im Beleg auf _Original holen_. Das geht, solange die Mail noch im Postfach liegt. Liegt sie nicht mehr dort, sagt es der Beleg.
- Bis dahin entsteht das PDF aus dem Auszug. Ist der Auszug gekürzt, steht das im PDF. Die Übersicht nennt das PDF „aus der Mail erzeugt“.

Die Bridge ist das kleine Programm auf deinem Rechner, das unter anderem dein Postfach abruft. Sie gibt eine ganze Mail nur heraus, wenn die Mail an die Buchhaltungsadresse ging.

## Vor dem Export

Drei Dinge brauchst du, bevor der erste Export geht.

### 1. Die Sachkonten deiner Bankkonten

Ein **Sachkonto** ist die Nummer, unter der ein Konto in deiner Buchhaltung geführt wird. Jedes Bankkonto braucht seines.

- Du trägst es unter _Einstellungen → Buchhaltung (DATEV)_ ein.
- Das Feld zeigt 1200, 1210, … als Platzhalter. Das sind übliche Nummern im Kontenrahmen SKR 03. Trag die Nummer ein, die deine Buchhaltung wirklich nutzt.

### 2. Die Kopfwerte

Am selben Ort stehen die Werte, die oben in jedem Buchungsstapel stehen:

- **Beraternummer** und **Mandantennummer**. Voreingestellt sind 1001 und 1. Das ist üblich, wenn eine Firma ihre Bücher selbst führt. Prüfe, was deine Buchhaltung erwartet.
- der Monat, in dem dein **Wirtschaftsjahr** beginnt. Voreingestellt ist Januar.
- die **Sachkontenlänge**, also wie viele Stellen deine Sachkonten haben. Voreingestellt ist 4.

### 3. Ein Konto für jede Buchung

Jede Buchung braucht ein Konto: das **Gegenkonto**, auf dem sie in der Buchhaltung landet. Du findest es in jeder Zahlung unter _Konto_. Die App schlägt ein Konto vor. Du bestätigst es mit _Übernehmen_.

So kommt der Vorschlag zustande:

- **Eigene Umbuchung** zwischen zwei deiner Konten → **1360** Geldtransit, ohne BU-Schlüssel.
- **Tausch** eines Tokens gegen einen anderen (DEX-Tausch, Tausch über Chains, zwei von Hand verknüpfte Beine) → **1360** Geldtransit, jedes Bein, ohne BU-Schlüssel. Die Beine gleichen sich dort aus; was auf 1360 bleibt, ist ihr Unterschied.

  Als Umbuchung (1360, ohne KI) gilt: zwei eigene Konten nach IBAN, Gegenbuchung oder Referenz (die beiden Beine eines Kraken-Handels teilen eine), die Auszahlung einer Börse auf eine eigene Wallet (gleicher Hash oder die Adresse der Wallet), eine Bridge- oder IBC-Überweisung zwischen eigenen Wallets, eine Adresse, die du als eigenes Geld bei einer Börse oder Verwahrstelle markiert hast. Ist die andere Seite weder in den Büchern noch als eigene bekannt, rät Belege nicht: kein Vorschlag. Staking-Delegationen und Token-Migrationen bekommen keinen Vorschlag – bei 1360 ginge eine Rückgabe aus dem Unbonding, die keine Transaktion ist, nie auf.

- **Bankgebühr** → **4970** Nebenkosten des Geldverkehrs, ohne BU-Schlüssel.
- **Ertrag aus Staking, Earn oder Mining**, der hereinkam (bei einer Börse oder auf einer eigenen Wallet) → **2700** Sonstige Erträge, ohne BU-Schlüssel.
- **Kauf von Aleph-Credits** (die Zahlung, die Aleph zu einem Kauf nennt) → **4960** Mieten für Einrichtungen, ohne BU-Schlüssel.

  Beide Konten stellst du unter _Einstellungen → Buchhaltung (DATEV)_ ein; welches richtig ist, klärst du mit der Steuerberatung. Beide Zahlungen haben keinen Beleg, an dem Belege lernen könnte: Übernimmst du dort ein anderes Konto, steht es ab dann in den Einstellungen.

- **Private Zahlung** vom Geschäftskonto oder ihre Rückzahlung → das Konto, das zu deiner Rechtsform passt (#172).
- **Lohn, Lohnsteuer, Sozialabgaben oder eine Steuerzahlung** → das Konto, unter dem sie gebucht werden, wo es bekannt ist (#233).
- **Reisekosten** → das Konto aus der Reisekostenabrechnung (#213).
- **_gelernt_**: das Konto, das du diesem Anbieter zuletzt gegeben hast. Belege erkennt den Anbieter am Beleg oder an der Gegenpartei auf dem Kontoauszug.
- **Sonst nichts.** Dann wählst du aus der SKR-03-Liste. Du kannst nach Nummer oder Name suchen. Oder du tippst eine beliebige Nummer mit 4 bis 8 Ziffern ein.

### Der BU-Schlüssel

Der **BU-Schlüssel** sagt der Buchhaltung, welche Umsatzsteuer zu einer Buchung gehört. Er kommt aus dem zugeordneten Beleg:

| Was auf dem Beleg steht         | Ausgabe (Geld geht hinaus) | Einnahme (Geld kommt herein) |
| ------------------------------- | -------------------------- | ---------------------------- |
| 19 % Umsatzsteuer               | 9                          | 3                            |
| 7 % Umsatzsteuer                | 8                          | 2                            |
| `reverse_charge` (§13b)         | 94                         | kein Schlüssel               |
| keine Umsatzsteuer              | kein Schlüssel             | kein Schlüssel               |
| mehrere oder andere Steuersätze | kein Schlüssel             | kein Schlüssel               |

Auf einem **Automatikkonto** gibt es nie einen Schlüssel. Bei einem Automatikkonto rechnet DATEV die Umsatzsteuer selbst. In SKR 03 sind das zum Beispiel 8400 und 8300.

Hat eine Buchung keinen Beleg, nimmt die App den Schlüssel, den sie für diesen Anbieter gelernt hat. Die Schlüssel lassen sich unter _Einstellungen → Buchhaltung (DATEV)_ ändern. Code: `app/src/lib/booking/suggest.js`, `tax-keys.js`.

### Ein Privatanteil (#935)

Eine Zahlung, die zum Teil privat ist – eine Telefon- oder Internetrechnung –, bekommt unter _Konto_ einen Prozentsatz und ein Konto („Privatanteil … % auf Konto …"). Der Export schreibt dann **zwei Buchungen, die zusammen die Zahlung ergeben**:

- den betrieblichen Teil auf das Aufwandskonto, mit dem BU-Schlüssel;
- den privaten Teil auf das Konto des Privatanteils, ohne Schlüssel – auf ihn wird also keine Vorsteuer gezogen.

Beide tragen Datum und Belegnummer der Zahlung, und der Buchungstext sagt, welcher Teil es ist. Ein leeres Feld heißt: die ganze Zahlung ist betrieblich.

Der Anteil wird vorgeschlagen, nicht gesetzt:

1. was du für diesen Anbieter zuletzt übernommen hast – auch „ganz betrieblich";
2. sonst die Regel der Bücher unter _Einstellungen → DATEV_: ein Satz für Festnetz und Internetanschluss, einer für Mobilfunk und alles andere, und das Konto. Sie gilt für Rechnungen, deren Zahlung oder Beleg eine solche Leistung nennt, und ist aus, bis ein Satz und ein Konto eingetragen sind.

Die Sätze und das Konto legt die Steuerberatung fest; die App wählt keins von beiden.

### Was den Export aufhält und was nur ein Hinweis ist

Die Export-Seite zeigt, was noch fehlt. **Exportiert wird erst, wenn alles hier erledigt ist:**

- Jede Buchung des Monats hat ein übernommenes Konto. Mit dem [Sammelkonto](#optional-ein-sammelkonto-für-buchungen-ohne-konto-323) geht es auch ohne.
- Jedes Bankkonto mit Buchungen im Monat hat sein Sachkonto.
- Jede Krypto-Buchung hat einen Kurs. Ohne Kurs gibt es keinen Euro-Betrag (#162).
- Jede Buchung gehört zu einem Bankkonto in deinen Büchern.
- In den Büchern stehen keine Beispieldaten neben den echten Buchungen des Monats, auch nicht in einem anderen Monat.

Auch Gebühren und Umbuchungen brauchen ein übernommenes Konto. Ihr Vorschlag kommt zwar automatisch, du bestätigst ihn aber trotzdem. Das geht für alle mit einem Klick: _Konten aus Umbuchung, Bankgebühr und Reisekostenabrechnung übernehmen_. Der Knopf übernimmt 1360 für Umbuchungen, 4970 für Bankgebühren und die Konten aus Reisekostenabrechnungen.

Warum keine Einstellung, die automatische Konten ohne Bestätigung nimmt? Das wäre ein Schalter mehr. Und eine falsche Einordnung käme ungesehen in die Bücher.

**Nur ein Hinweis sind:**

- Buchungen ohne Beleg und ohne „Kein Beleg nötig“.
- Belege des Monats, die keiner Zahlung zugeordnet sind. Sie kommen nicht in dieses ZIP.
- Belege, die nur Kopien schon zugeordneter Belege sind. Sortiere sie unter _Belege_ als Duplikat aus.
- Belege mit noch nicht bestätigtem Absender. Sie kommen nicht ins ZIP.

Der Export geht dann, aber schau dir diese Punkte an.

Code: `app/src/lib/export/plan.js`.

### Netzwerkgebühren einer Wallet auf einmal (#305)

Eine **Wallet** ist ein Konto auf einer Blockchain (kurz: Chain). Für jede Transaktion, die eine Wallet abschickt, nimmt die Chain eine kleine **Netzwerkgebühr**, oft etwa einen Cent. Das sind viele kleine Buchungen. Deshalb gibt es hier eine Ausnahme, die du selbst bestätigst:

- Klick in der Kontozeile einer Netzwerkgebühr auf _Für alle Netzwerkgebühren übernehmen_.
- Dann bekommt jede Netzwerkgebühr, die noch kein übernommenes Konto hat, dieses Konto.
- Das gilt auch für jede Gebühr, die eine spätere Synchronisierung bringt.
- _Regel aufheben_ nimmt das Konto bei diesen Gebühren wieder weg. Eine Gebühr, die du von Hand übernommen hast, behält ihr Konto.
- Bank- und Börsengebühren gehören nicht dazu.
- Ein **NEAR-Storage-Deposit für einen Tausch** (#968) gehört zum Tausch: Die Wallet hat es höchstens fünf Minuten vorher an einen Vertrag geschickt, den der Tausch berührt. Es ist dann eine Gebühr wie das Gas des Tauschs, bekommt dessen Konto, steht im Stapel als eigene Gebührenzeile, und der Beleg des Tauschs deckt es mit. Zurückholen ließe es sich, wenn man sich beim Vertrag wieder abmeldet; solche kleinen Beträge mit den Kosten des Tauschs zu buchen, ist aber üblich. Ein Storage-Deposit für eine Überweisung (es hat das empfangende Konto beim Token registriert) folgt ebenso dem Gas der Überweisung; eines für den ersten Eingang eines Tokens und ein eigenständiges sind Netzwerkgebühren unter dieser Regel: je eine Gebührenzeile, kein Beleg nötig.

Code: `app/src/lib/booking/fee-rule.js`.

### Optional: ein Sammelkonto für Buchungen ohne Konto (#323)

Der Normalfall bleibt: Jede Buchung bekommt vorher ihr Konto. Manchmal ist eine Buchung am Monatsende aber noch unklar. Dann kann der Export sie auf ein **Sammelkonto** legen, statt zu warten. Das ist üblich, wenn ein Stapel eingelesen wird, bevor jedes Gegenkonto feststeht.

**So schaltest du es ein:**

- **Einstellung:** Unter _Einstellungen → Buchhaltung (DATEV) → Sammelkonto für Buchungen ohne Konto_ trägst du eine Kontonummer ein. Standardmäßig ist das Feld leer. Belege schlägt keine Nummer vor. Welches Konto richtig ist, sagt dein Steuerberater. Bei SKR 03 ist es meist eines der Konten für durchlaufende oder ungeklärte Posten.
- **Export-Seite:** Dort erscheint dann _Buchungen ohne Konto auf das Sammelkonto … exportieren_. Das ist standardmäßig aus. Dein Browser merkt sich, wie du es eingestellt hast.

**Was sich ändert, wenn es an ist:**

- Eine Buchung ohne übernommenes Konto hält den Export nicht mehr auf. Die Prüfliste sagt als Hinweis, wie viele Buchungen auf das Sammelkonto gehen.
- Jede dieser Buchungen kommt mit dem Sammelkonto als Gegenkonto in den Stapel. Sie hat **keinen BU-Schlüssel**. Ihr Buchungstext beginnt mit `Ungeklärt:`. Ihr Beleg kommt wie sonst ins ZIP.
- Die Übersicht markiert sie mit _auf Sammelkonto, umbuchen_. Der Verlauf zählt sie.

**Was gleich bleibt:**

- Eine eigene Umbuchung, deren Gegenbuchung in den Büchern steht, geht wie immer gegen das Sachkonto der anderen Bank.
- Ein Bankkonto ohne Sachkonto hält den Export weiter auf.
- Buchungen ohne Beleg bleiben ein Hinweis.

**Wichtig:** Auf dem Sammelkonto gibt es keine Vorsteuer und kein Aufwandskonto. Deine Umsatzsteuer-Voranmeldung und dein Gewinn stimmen deshalb erst, wenn die Buchungen umgebucht sind. Zum Jahresende muss das Sammelkonto leer sein. Welches Konto ihr nehmt und wer umbucht, legt ihr mit dem Steuerberater fest. Das hier ist keine Steuerberatung.

### Der Hinweis vor jedem Download (#1053)

Der Export ist noch in Entwicklung. Er ist nicht für jede Konstellation geprüft und nicht von DATEV zertifiziert. Das steht über dem Download-Knopf, und bei jedem Export fragt die Seite: _Ich prüfe den Export selbst, bevor ich ihn weitergebe._ Ohne Häkchen bleibt der Knopf gesperrt. Nach dem Download ist das Häkchen wieder leer.

Prüfe das ZIP und nach dem Import in DATEV die Buchungen selbst auf Vollständigkeit und Richtigkeit, oder lass sie von deiner Steuerberatung prüfen.

Jede Bestätigung kommt in die versiegelten Einstellungen der Bücher: mit der Version des Textes, der Zeit, dem Monat und der Version der App. Sie liegt nie im Speicher des Browsers. So ist sie in jedem Backup und auf jedem eigenen Gerät. Le Space hat keinen Server und keine Kopie. Was mit dem Export mitgeht, ist `HINWEIS.txt` im ZIP: derselbe Text, der Monat, wann das ZIP entstand, die Version der App und wann der Hinweis bestätigt wurde.

**Fehler melden:** Der Link neben dem Knopf öffnet dein Mailprogramm mit einer Mail an belege@le-space.de. Darin stehen nur der Monat, die Version der App und wie viele Buchungen und Belege jede Prüfung gezählt hat. Kein Betrag, kein Name und kein Verwendungszweck kommt von selbst hinein. Was du dazuschreibst, entscheidest du.

### Optional: Rechnung und Zahlung als zwei Buchungen (#934)

Standardmäßig aus: eine Zeile je Zahlung, wie oben beschrieben. Unter _Einstellungen → Buchhaltung_ macht _Rechnung und Zahlung getrennt buchen (offene Posten)_ aus einer **Rechnung, die vor ihrer Zahlung kommt**, zwei Buchungen:

|          | Belegdatum         | Betrag       | Konto                                               | Gegenkonto            | BU-Schlüssel    | Belegfeld 1         |
| -------- | ------------------ | ------------ | --------------------------------------------------- | --------------------- | --------------- | ------------------- |
| Rechnung | Datum der Rechnung | der Rechnung | Kreditoren 70000 (eigene Rechnung: Debitoren 10000) | das übernommene Konto | der übernommene | die Rechnungsnummer |
| Zahlung  | Buchungstag        | der Zahlung  | Sachkonto der Bank                                  | 70000 / 10000         | keiner          | dieselbe            |

- _Leistungsdatum_ der Rechnungszeile ist das Ende des Leistungszeitraums, wenn der Beleg einen nennt. DATEV nimmt es nur zusammen mit _Datum Zuord. Steuerperiode_ (Spalte 116), dem Tag, der die Umsatzsteuer-Periode bestimmt (#1241): bei einer eigenen Rechnung der Tag der Leistung, bei einer Lieferantenrechnung der spätere von Leistung und Rechnungsdatum (die Vorsteuer braucht beides). DATEV sagt, das Leistungsdatum sei in Absprache mit dem Steuerberater einzusetzen – kläre diese Wahl mit der Steuerberatung.
- Belegfeld 1 ist die eigene Nummer der Rechnung, damit DATEV den offenen Posten ausgleichen kann; Zeichen, die das Feld nicht nimmt, werden zu „-“. Die Nummer des Belegs im ZIP steht dann in _Beleginfo – Inhalt 1_. Ohne brauchbare Rechnungsnummer tragen beide Zeilen die Nummer aus dem ZIP.
- Eine Differenz zwischen Rechnung und Zahlung (Skonto, Gebühr, Preisänderung) bleibt auf dem Personenkonto, bis sie in der Buchhaltung gebucht wird.
- Die Vorsteuer steht immer bei der Rechnungsbuchung. Eigene Rechnungen bei Ist-Versteuerung (Voreinstellung von _Versteuerung_) tragen _Abw. Versteuerungsart_ „I“.
- Welche Belege: eine Rechnung in Euro, datiert vor dem Tag ihrer Zahlung, nicht per Karte oder PayPal bezahlt und nicht als bezahlt vermerkt. Ein Avis ist keine Rechnung. Ein Beleg vom Tag der Zahlung bleibt eine Zeile.
- Die Rechnungszeile kommt in den Stapel des **Monats der Rechnung**, die Zahlungszeile in den der Zahlung. Eine Rechnung, die in einem späteren Monat bezahlt wird, steht im Stapel ihres Monats, sobald die Zahlung verbunden und ihr Konto übernommen ist. Die Prüfliste sagt, wenn die Rechnungszeile einer Zahlung in einem früheren Monat steht (diesen Monat erneut exportieren, falls er schon hinausging), und wenn einer späteren Zahlung noch das Konto fehlt.
- Die Personenkonten sind je ein Sammelkonto, 70000 „Diverse Kreditoren“ und 10000 „Diverse Debitoren“ bei Sachkontenlänge 4, in den Einstellungen änderbar. Ein Personenkonto hat in DATEV genau eine Stelle mehr als die Sachkonten; die Vorgaben folgen darum der Sachkontenlänge: 700000 / 100000 bei 5 und so weiter (Nullen am Ende, wie DATEV Kontonummern verlängert; #1241). Ein Sachkonto, das stattdessen dort steht, bleibt, wie es ist – so festgelegt, bis die Steuerberatung entscheidet. Gedacht für Bücher mit Bilanz; eine EÜR braucht keine offenen Posten.

Ausgeschaltet ist der Export Byte für Byte, was er vor der Einstellung war (`app/src/lib/export/invoice-bookings.spec.js`).

### Eine Gebühr und ihre Umsatzsteuer als zwei Bankzeilen (#927)

Manche Banken berechnen auf ihre Kontoführung Umsatzsteuer und buchen die Abrechnung als **zwei Zeilen am selben Tag**: die Gebühr netto und daneben die Umsatzsteuer darauf, deren Verwendungszweck den Satz und den Nettobetrag nennt (ausgedacht: _Abschluss per 31.10._ −12,34 € und _19 % Umsatzsteuer auf EUR 12,34_ −2,34 €). Zusammen sind sie eine Rechnung über 14,68 € brutto.

**Wie Belege das Paar erkennt**, mit einer einfachen Regel: beide Buchungen auf demselben Konto, Geld geht hinaus, in Euro, am selben Tag oder einen Tag auseinander und im selben Monat; ein Verwendungszweck nennt ein Steuerwort (USt, Umsatzsteuer, MwSt, VAT), einen Satz und einen Betrag; die andere Buchung hat genau diesen Betrag; und die Steuer ist Satz × Netto auf einen Cent genau. Nennt der Zweck keinen Satz, ergibt er sich aus dem Verhältnis. Es zählen nur 19 % und 7 %, für die die Bücher Schlüssel haben. Nie nach Worten allein und nie, wenn mehr als eine Buchung passt: Was die Regel nicht genau trifft, bleibt bei dir.

Die Zahlung zeigt dann auf beiden Buchungen _Gebühr und Umsatzsteuer gehören zusammen_, mit Summe und Satz, und zwei Wege, sie zu buchen:

| Weg                      | Gebühr                               | Steuerzeile                     | Im Export                             |
| ------------------------ | ------------------------------------ | ------------------------------- | ------------------------------------- |
| eine Buchung (Vorschlag) | 4970 mit Vorsteuer-Schlüssel (9 / 8) | 4970 mit demselben Schlüssel    | **eine Zeile**, brutto, mit Schlüssel |
| zwei Buchungen           | 4970 ohne Schlüssel                  | 1576 (7 %: 1571) ohne Schlüssel | zwei Zeilen                           |

Warum: Ein Schlüssel nur auf der Nettogebühr zöge aus 12,34 € noch einmal 19 % heraus – DATEV machte 10,37 € Aufwand und 1,97 € Steuer, die 2,34 € kämen obendrauf. Die Gebühr allein auf 4970 verschenkt die Vorsteuer. Eine Bruttozeile mit Schlüssel ist eine Rechnung, wie DATEV sie erwartet; die zwei Zeilen getrennt sind ebenfalls richtig, nur hat die Vorsteuer dort keine Bemessungsgrundlage, und manche Kanzleien bekommen für eine direkte Buchung auf ein Steuerkonto einen Hinweis. **Welcher der beiden Wege: mit der Steuerberatung prüfen.**

- Die Konten kommen aus dem Vorschlag der Gebühr selbst (ein gelerntes oder übernommenes Konto, sonst 4970 für eine Bankgebühr) und aus deinem Kontenplan nach dem Namen (SKR 04: 6855 und 1406 / 1401); die Schlüssel aus _Einstellungen → DATEV_.
- Bücher ohne Vorsteuerabzug (Kleinunternehmer) bekommen nur einen Weg: beide Zeilen als Aufwand, ohne Schlüssel, nichts zusammengefasst.
- Die zusammengefasste Zeile steht am späteren der beiden Tage, mit dem Text der Gebühr und „inkl. 19% USt“, in Belegfeld 1 der Beleg der Gebühr (oder der Monatsauszug). Saldo und Monatsauszug ändern sich nicht: Der Kontoauszug in Belege behält beide Zeilen, wie die Bank sie gebucht hat; nur der Buchungsstapel fasst sie zusammen.
- _Paar aufheben_ gibt zwei einfache Buchungen ohne Konto zurück; _Kein Paar_ hält die Regel davon ab, diese beiden noch einmal vorzuschlagen. Ein Paar, das du übernommen hast, fasst die Regel nicht an.
- Mit _Nur Krypto-Buchungen_ oder _Ohne Krypto_ (#294) folgt das Paar dem Bereich seines Kontos: Beide Zeilen stehen auf demselben Konto, also sind beide im Paket oder keine.
- Eine Buchung ohne ein solches Paar wird Byte für Byte wie bisher exportiert (`app/src/lib/export/vat-pair-export.spec.js`).

### Der Tag einer Chain- oder Börsenbuchung (#1236)

Eine Buchung einer Wallet oder eines Börsenkontos mit Zeitpunkt (die Zeit des Blocks, die Ledger-Zeit der Börse) gehört zu dem Tag, den dieser Zeitpunkt in der Zeitzone der Bücher hat – der des Stichtags der Bestandsliste (_Bestände zum Stichtag_ → Einstellungen, voreingestellt Europe/Berlin) –, nicht zum UTC-Tag, den die Quelle nennt. Monat, Geschäftsjahr und Belegdatum folgen ihm: Eine Bewegung am 31.12. um 23:30 UTC wird am 01.01. im Januar-Export gebucht. Export und Bestandsliste zählen so dieselben Bewegungen bis zum Stichtag (§ 252 Abs. 1 Nr. 5 HGB). Das gilt an jedem Monatsende, nicht nur am Jahresende. Eine Bankbuchung behält den Tag der Bank.

- Die Monats- und Jahresauszüge listen nach demselben Tag. Der Monatsend-Bestand einer Quelle gilt zum Ende des UTC-Tages; er wird um die dazwischen gebuchten Bewegungen auf das Tagesende der Bücher fortgeschrieben. Anfang, Buchungen und Ende passen so weiter zusammen, und eine fehlende Bewegung zeigt sich weiter als Lücke.
- Der Tageskurs einer Buchung ändert sich nicht: Es ist der mit ihr gespeicherte (der ihres Zeitpunkts oder ihres UTC-Tages).
- **Ein vor dieser Version exportierter Monat** kann um die Bewegungen der letzten Stunde (im Sommer: zwei Stunden) seines letzten UTC-Tages abweichen: Sie stehen jetzt im Folgemonat, mit dessen erstem Tag als Datum. Exportiere beide Monate neu, wenn es solche gab, oder sag der Steuerberatung, welche Zeilen gewandert sind.
- Tests: `app/src/lib/holdings/books-day.spec.js`.

### Ab- und Zuschreibung der Krypto-Bestände zum Stichtag (#1221)

Der Export des **letzten Monats des Geschäftsjahres** (nicht das Paket nur mit Bankbuchungen) nimmt die Ab- und Zuschreibungen der Bestandsliste (_Krypto-Bestände zum Stichtag_, siehe [crypto.de.md](crypto.de.md)) in den Buchungsstapel auf. Dieselben Zeilen gibt es auf dieser Seite als eigenen Download (_DATEV-Buchungen Ab-/Zuschreibung_, `EXTF_Buchungsstapel_Bewertung_BL-<Datum>.csv`). Code: `app/src/lib/holdings/datev-lines.js`.

|              | Belegdatum | Konto                           | Gegenkonto                       | Belegfeld 1           |
| ------------ | ---------- | ------------------------------- | -------------------------------- | --------------------- |
| Abschreibung | Stichtag   | Sachkonto des Krypto-Kontos (H) | Konto der Abschreibung (Aufwand) | `BL-<Datum>/<Zeilen>` |
| Zuschreibung | Stichtag   | Sachkonto des Krypto-Kontos (S) | Konto der Zuschreibung (Ertrag)  | `BL-<Datum>/<Zeilen>` |

- **Dieselben Zahlen wie die Liste**, keine zweite Rechnung. Bei der Bewertungseinheit _je Asset_ (Voreinstellung) eine Zeile je Asset und Sachkonto: Liegen alle Konten eines Assets auf einem Sachkonto, ist es eine Zeile mit der Ab- oder Zuschreibung des Assets. Verteilt es sich auf mehrere Sachkonten, bekommt jedes die Summe der Zeilen der Liste auf ihm (ihre Spalte _Ab-/Zuschreibung_, die die Liste nach gehaltener Menge aufteilt) – so lässt sich jede Buchung an gedruckten Zeilen abhaken. Bei _je Wallet_ eine Buchung je Zeile.
- _Buchungstext_: `Abschreibung FIL 31.12.2026 BL Z. 1+2`; ein von Hand gesetzter Kurs hängt `; Kurs manuell: <Grund>` an (auf 60 Zeichen gekürzt), der ganze Grund steht in _Beleginfo – Inhalt 2_. _Beleginfo – Inhalt 1_: `Bestandsliste BL-<Datum>, Zeile 1, 2`.
- **Die beiden Konten** werden unter _Einstellungen → Buchhaltung (DATEV)_ gespeichert, vorbelegt mit einem Vorschlag (SKR 03 4880 / 2715, SKR 04 6270 / 4915, oder die Konten, die der eingelesene Kontenplan für Abschreibungen auf und Zuschreibungen zum Umlaufvermögen nennt); siehe [unten](#die-konten-dieser-zeilen-ein-ort-gebucht-erst-nach-dem-speichern-1230). Welches richtig ist, entscheidet die Steuerberatung.
- **Nichts wird gebucht**, solange der Stichtag nicht vorbei ist, ein Stichtagskurs (oder ein Kurs eines früheren Stichtags, dessen Abschreibung fortgeführt wird) fehlt, ein Konto mit Krypto kein Sachkonto hat oder die beiden Konten nie gespeichert wurden; der Download sagt, woran es liegt.
- **Eine Abschreibung, die mit umgebuchten Einheiten gewandert ist** (#1234): Eine eigene Umbuchung wird zu Anschaffungskosten gebucht ([unten](#eigene-krypto-umbuchungen-zu-anschaffungskosten-1234-1235)). Eine Abschreibung, die am Stichtag davor auf ihren Einheiten lag, bleibt darum auf dem Sachkonto des Absenders stehen – unter null, sobald die Einheiten weg sind –, und das des Empfängers steht um sie über dem Wert der Liste. Eine Zeile je Asset und Paar von Sachkonten bucht sie zum Stichtag den Einheiten nach: _Buchungstext_ `Umbuchung Abschr. Vorjahr FIL 31.12.2026`, das Sachkonto des Empfängers (H) gegen das des Absenders, _Belegfeld 1_ die Nummer der Liste; weder Ertrag noch Aufwand, sie braucht also keines der Konten oben. Keine Zeile, wenn beide Konten dasselbe Sachkonto haben. Die Bestandsliste (Seite und PDF) nennt den Betrag. Nicht abgedeckt: Einheiten, die über einen Stichtag unterwegs sind (davor gesendet, danach empfangen) – die Liste meldet sie als nicht empfangen, und ihre Abschreibung wird über diesen Stichtag nicht fortgeführt; kläre so einen Fall mit der Steuerberatung.
- **Jede Zeile einmal je Datei**: Die Zeilen folgen aus der Liste und tragen ihre Nummer und Zeilen als Schlüssel; ein Schlüssel kommt einmal in einen Buchungsstapel. Das gilt **nur innerhalb einer Datei**: Ein neuer Export ist wieder der ganze Stapel, und ein zweites Mal in DATEV eingelesen steht jede Zeile doppelt da (#1240). Importiere entweder den Monatsexport oder die eigene Datei, nicht beide, und lösche den alten Stapel in DATEV, bevor du einen neuen Export einliest ([unten](#ein-monat-wird-erneut-exportiert-was-exportiert-wurde-bleibt-festgehalten-1238)).

### Krypto-Abgänge: der realisierte Kursgewinn oder -verlust (#1224)

Eine Krypto-Buchung geht mit dem Euro-Wert ihres Tages in den Export – eine eigene Umbuchung mit den Anschaffungskosten ihrer Einheiten ([unten](#eigene-krypto-umbuchungen-zu-anschaffungskosten-1234-1235)). Gehen Einheiten anders als durch eine eigene Umbuchung ab – ein Verkauf, die abgehende Seite eines Tauschs, eine Zahlung in Krypto, eine eigene gebuchte Netzwerkgebühr –, fügt der Export **je Abgang eine Zeile** für die Differenz zu ihren Anschaffungskosten hinzu (nach dem Verfahren der Bücher, FIFO, solange _Einstellungen → Buchhaltung (DATEV)_ nicht den gleitenden Durchschnitt nennt; siehe [Krypto](crypto.de.md#realisiertes-ergebnis-eines-abgangs-1224)):

- am Tag des Abgangs, mit seinem Belegfeld 1;
- _Konto_ das Sachkonto des Assets, _Gegenkonto_ das Konto für Kursgewinne (S, das Sachkonto steigt) oder für Kursverluste (H, es sinkt), ohne BU-Schlüssel;
- Buchungstext `Kursgewinn FIFO Abgang 5 FIL` / `Kursverlust gl. Durchschnitt Abgang 5 FIL`; die Übersicht nennt den gebuchten Wert, die Anschaffungskosten und das Verfahren.

Eine Zeile je Abgang, nicht eine je Monat: Jedes Ergebnis steht neben der Buchung, aus der es kommt, und lässt sich an ihr prüfen. Die Zeilen werden jedes Mal aus den Büchern abgeleitet: Aus unveränderten Büchern gibt ein erneuter Export dieselben Zeilen, nie eine mehr in der Datei. Haben sich die Bücher seitdem geändert – eine später gefundene Buchung mit früherem Datum, ein neu bewerteter Kurs, eine andere Bewertungsmethode –, ergeben sich andere Ergebnisse; die Exportseite nennt dann den Unterschied zu dem, was exportiert wurde ([unten](#ein-monat-wird-erneut-exportiert-was-exportiert-wurde-bleibt-festgehalten-1238)). Ein Ergebnis von 0 gibt keine Zeile. Ein Abgang ohne bekannte Anschaffungskosten (etwas kam ohne Kurs herein, es ging mehr ab, als gebucht war, oder er selbst hat keinen Kurs) bekommt **keine Zeile, nie eine Schätzung**: Die Prüfliste nennt ihn (_Krypto-Abgänge ohne bekannte Anschaffungskosten_), als Hinweis, nicht als Sperre. Früher exportierte Monate bleiben, wie sie waren; ein erneuter Export fügt die Zeilen hinzu.

**Die Konten** werden neben dem Verfahren gespeichert, vorbelegt mit dem Konto dieses Namens aus deinem Kontenplan (_Erträge_ / _Verluste aus dem Abgang von Gegenständen des Umlaufvermögens (außer Vorräte)_), sonst **2725 / 2325** (SKR 03) oder **4905 / 6905** (SKR 04) – ein Kryptowert ist keine Währung, sein Abgang ist die Realisierung eines Vermögensgegenstands (#1237). Bis sie gespeichert sind, werden die Zeilen zurückgehalten: Die Prüfliste nennt die Abgänge (_Krypto-Abgänge mit Kursgewinn oder -verlust: ihre Buchung wartet …_), der Export geht ohne sie (#1230, unten). Das sind Vorschläge, mit der Steuerberatung abzustimmen, nicht die richtigen Konten für jedes Unternehmen.

**Ein Handel an einer Börse** (#1247): Seine beiden Beine tragen dieselbe Referenz der Börse und werden als eigene Umbuchung zwischen den beiden Börsenkonten erkannt, gehen also als eine Zeile zwischen den beiden Sachkonten in den Export. Das Bein, das ein Krypto-Asset abgibt – ein Verkauf gegen Euro, Krypto gegen Krypto –, ist trotzdem ein Abgang und bekommt seine Ergebniszeile auf dem Sachkonto dieses Assets; das eingehende Bein ist ein Zugang zu seinem Wert. Kein Abgang ist nur, was zwischen zwei Konten desselben Assets wandert (Wallet ↔ Börse, Spot ↔ Earn, eine Bridge), oder eine eigene Umbuchung, deren Gegenseite nicht in den Büchern ist. Vor dieser Korrektur bekam ein solcher Verkauf keine Ergebniszeile: Einen Monat mit einem solchen Verkauf erneut exportieren, dann kommt sie hinzu.

### Eigene Krypto-Umbuchungen: zu Anschaffungskosten (#1234, #1235)

Eine eigene Umbuchung eines Krypto-Assets zwischen zwei unserer Konten – Börse an Wallet, Wallet an Wallet, Spot an Earn – **realisiert nichts** und geht mit den **Anschaffungskosten der bewegten Einheiten** in den Export, nicht mit dem Euro-Wert ihres Tages. Die Kosten sind die, die das Verfahren der Bücher diesen Einheiten gibt (FIFO, solange nicht der gleitende Durchschnitt gewählt ist), in der Bewertungseinheit der Bestandsliste (je Asset oder je Wallet): Sie kommen aus `@le-space/holdings` (`transfers`), dem Code, mit dem auch die Bestandsliste und die realisierten Ergebnisse rechnen (`app/src/lib/holdings/transfers.js`).

- **Beide Seiten tragen denselben Betrag**, wie auch immer jede an ihrem Tag bewertet war: eine Zeile zwischen den beiden Sachkonten oder – zwei Seiten in zwei Monaten, auch über das Ende des Geschäftsjahres – jede Seite in ihrem Monat gegen Geldtransit, das auf null steht, sobald beide Monate gebucht sind. Auf Geldtransit bleibt nichts stehen, und es wird keine Ausgleichszeile geschrieben.
- **Die Sachkonten tragen weiter Anschaffungskosten.** Zum Tageswert wanderte der Kursgewinn bis zur Umbuchung vom Sachkonto des Absenders auf das des Empfängers. Zu Anschaffungskosten ergeben die Krypto-Sachkonten eines Assets zusammen die Anschaffungskosten der Bestandsliste; mit einem Sachkonto je Asset oder mit der Bewertungseinheit _je Wallet_ entspricht jedes Sachkonto seinen Zeilen. Mit _je Asset_ und mehreren Sachkonten für ein Asset verteilt die Liste die Kosten des Assets nach Menge auf die Konten; ein einzelnes Sachkonto muss dann nicht seinen Zeilen entsprechen – mit oder ohne Umbuchung.
- **Nachvollziehbar**: Die _Beleginfo_ der Zeile sagt `Umbuchung zu Anschaffungskosten (FIFO); Tageswert 90,00 EUR`, die Übersicht nennt das Verfahren und den Tageswert, und der Kontoauszug – der Beleg der Zeile – zeigt dieselben Anschaffungskosten, in der Kursspalte mit _AK_ markiert ([Monatsauszüge](#monatsauszüge)). Die Buchung selbst behält in der Zahlungsliste ihren Tageswert und Kurs: Das ist, was sich bewegt hat, zum Markt.
- **Anschaffungskosten nicht bekannt** (Einheiten kamen ohne Kurs herein, es ging mehr ab, als gebucht war, oder die Gegenbuchung im selben Asset zählt in den Beständen nicht als Umbuchung): **keine Zeile auf Verdacht und kein Rückfall auf den Tageswert**. Beide Seiten werden zurückgehalten – sie stehen nicht im Buchungsstapel –, und die Prüfliste nennt sie (_eigene Krypto-Umbuchungen ohne bekannte Anschaffungskosten_), als Hinweis, nicht als Sperre; die Übersicht führt sie als „nicht im Buchungsstapel“. Trag den fehlenden Kurs oder die fehlende Buchung nach und exportiere den Monat erneut.
- **Eine Netzwerkgebühr, die im Asset bezahlt wird,** gehört nicht zum Betrag der Umbuchung: Als eigene Buchung ist sie ein Abgang dieser Einheiten – Aufwand zum Tageswert, mit seinem realisierten Ergebnis ([oben](#krypto-abgänge-der-realisierte-kursgewinn-oder--verlust-1224)).
- **Es kommen weniger Einheiten an, als abgingen** (eine Bridge behielt einen Teil, und keine Gebührenbuchung sagt es): Die beiden Seiten tragen verschiedene Anschaffungskosten, jede geht gegen Geldtransit, und die Kosten der nicht angekommenen Einheiten bleiben dort stehen. Die Bestandsliste meldet sie als gesendet und nicht empfangen; bucht sie in der Buchhaltung als das aus, was sie waren.
- **Die andere Seite steht nicht in den Büchern** (eigenes Geld bei einer Börse oder einem Verwahrer, die Belege nicht liest, ein Zahlungsvertrag): Was abgeht, geht zu Anschaffungskosten ab, und Geldtransit trägt diese Kosten – die Prüfliste sagt, dass es offen bleibt. Was von dort hereinkommt, ist für die Bücher eine Anschaffung zum Tageswert.
- **Was beim Tageswert bleibt**: das Bein eines Handels gegen Euro oder ein anderes Asset, auch wenn die beiden Beine wie eine Umbuchung gepaart sind (ein Kraken-Handel über seine Referenz) – der bezahlte oder erhaltene Euro-Betrag ist der Betrag; und jede Umbuchung von Euro.
- **Eine Regel, und was ein bestätigtes Konto bedeutet** (#1256): Was als eigene Umbuchung gilt, die Anschaffungskosten bewegt, entscheidet eine Stelle (`app/src/lib/holdings/books.js`, `ownTransferRule`), und die Bestandsliste, die realisierten Ergebnisse, der Export und die Auszüge fragen alle sie: eine Krypto-Buchung, die als eigene Umbuchung **erkannt** ist und deren Gegenseite dasselbe Asset auf einem anderen eigenen Konto ist oder nicht in den Büchern steht. Es zählt die Erkennung, nicht das Konto, auf das die Buchung bestätigt wurde (entschieden zu #1256): FIFO und die Auszüge können so nicht auseinanderlaufen.
  - Bestätigt auf **Geldtransit** (oder was der Kontenplan so nennt) oder **direkt auf das Sachkonto des anderen eigenen Kontos** (1341 gegen 1340): Das Paar ist eine Zeile zwischen den beiden Sachkonten, wie oben.
  - Bestätigt auf **ein anderes Konto**: Die Buchung behält dieses Konto als _Gegenkonto_ und wird dort **zu Anschaffungskosten** gebucht – die Bestände haben die Kosten bewegt, also muss das Sachkonto es auch. Ihre Gegenseite kann dann nicht mit ihr gepaart werden und bleibt mit denselben Kosten auf Geldtransit stehen. Die Prüfliste nennt beide Seiten (_eigene Umbuchungen, bei denen eine Seite auf ein anderes Konto als Geldtransit bestätigt ist_), die Übersicht und der Auszug sagen es an der Zeile. Ist es eine Umbuchung, stell das Konto auf Geldtransit; ist es keine – eine Zahlung, eine Entnahme, die nur wie eine Umbuchung aussah –, heb die Verbindung der beiden Buchungen auf: Dann ist es ein Abgang zum Tageswert mit seinem Ergebnis. Bis eines von beidem geschehen ist, trüge ein Aufwands- oder Privatkonto Anschaffungskosten statt des Tageswerts: **eine solche Zeile mit der Steuerberatung prüfen.**
  - Bestätigt auf **Geldtransit, aber nicht als Umbuchung erkannt** (zwei Seiten, die nie verbunden wurden): Die Bestände kennen keine Umbuchung, also behält die Buchung ihren Tageswert – was abgeht, ist ein Abgang mit seinem Ergebnis, was hereinkommt, eine Anschaffung. Der Auszug sagt es an der Zeile, und die Prüfliste nennt sie (_Krypto-Buchungen auf Geldtransit, nicht als eigene Umbuchung erkannt_); verbinde die beiden Buchungen, dann ist es eine Umbuchung zu Anschaffungskosten.
  - **Das abgehende Bein eines Handels, dessen Gegenseite nicht in den Büchern ist** (das Euro-Konto der Börse oder das des anderen Assets ist nicht eingerichtet) und das als eigene Umbuchung gilt: Es geht wie eine Umbuchung zu Anschaffungskosten ab, also ist **kein Ergebnis bekannt**. Der Auszug nennt es _Handel_ und sagt, warum es kein Ergebnis gibt; der Jahresauszug behält sein _Realisiertes Ergebnis_ und nennt, was fehlt; die Prüfliste führt es auf. Nimm das andere Konto der Börse in die Bücher.
  - Monate, die vorher exportiert wurden, unterscheiden sich in genau diesen Zeilen: Eine Umbuchung, die auf ein anderes Konto bestätigt war, stand zum Tageswert und steht jetzt zu Anschaffungskosten; der Vergleich mit dem letzten Export zeigt sie als geändert (#1238). Bücher, in denen jede eigene Umbuchung auf Geldtransit bestätigt war, exportieren Byte für Byte wie zuvor.
- **Eine abgeschriebene Position**: Die Umbuchung bleibt bei den Anschaffungskosten – der Monatsexport kennt keine Abschreibung. Die Abschreibung wandert mit den Einheiten; haben die beiden Konten verschiedene Sachkonten, bucht der Export des letzten Monats des Geschäftsjahres sie den Einheiten nach ([oben](#ab--und-zuschreibung-der-krypto-bestände-zum-stichtag-1221)).
- **Schon exportierte Monate** tragen solche Umbuchungen zum Tageswert. Erneut exportiert, unterscheiden sie sich genau darin: jede eigene Krypto-Umbuchung zu Anschaffungskosten samt Beleginfo, ein Paar, das zwei Zeilen gegen Geldtransit war, nun eine Zeile zwischen den beiden Sachkonten, und dieselben Beträge auf den Auszügen. Jede andere Zeile bleibt, und ein zweiter Export der neuen Art ist Byte für Byte derselbe. In einer Buchhaltung, die die alten Zeilen hält: den Stapel des Monats ersetzen oder die Differenz je Umbuchung umbuchen – den unrealisierten Kursgewinn, der auf das andere Sachkonto gewandert war, und was auf Geldtransit stehen blieb – mit der Steuerberatung.

### Die Konten dieser Zeilen: ein Ort, gebucht erst nach dem Speichern (#1230)

Der realisierte Kursgewinn und -verlust (#1224), die Ab- und Zuschreibung zum Stichtag (#1221) und die Kursdifferenz von Bankkonten in Fremdwährung (#1222) brauchen je zwei Konten. Alle sechs stehen unter _Einstellungen → Buchhaltung (DATEV)_ neben dem Verfahren, in der Gruppe _Jahresabschluss: Krypto und Fremdwährung_; die Bestände-Seite verweist dorthin und hat keine eigenen Kontenfelder mehr.

- **Mit einem Vorschlag vorbelegt**: das Konto dieses Namens aus deinem eingelesenen Kontenplan (_Erträge/Verluste aus dem Abgang von Gegenständen des Umlaufvermögens_, _Erträge/Aufwendungen aus der Währungsumrechnung_, _Abschreibungen auf sonstige Vermögensgegenstände des Umlaufvermögens_, _Erträge aus Zuschreibungen des Umlaufvermögens_; nicht deren Varianten für § 3 Nr. 40 EStG oder einen nur steuerlichen Wert), sonst SKR 03 oder SKR 04 nach deinem Kontenplan (SKR 04: Geldtransit 1460 oder Bank 1800):

  |                                | SKR 03      | SKR 04      |
  | ------------------------------ | ----------- | ----------- |
  | Kursgewinn / -verlust          | 2725 / 2325 | 4905 / 6905 |
  | Abschreibung / Zuschreibung    | 4880 / 2715 | 6270 / 4915 |
  | Kursdifferenz Ertrag / Aufwand | 2660 / 2150 | 4840 / 6880 |

  Bis zum Speichern zeigt ein Feld, woher sein Vorschlag kommt.

  Geprüft am DATEV-Kontenrahmen, gültig für 2026 (SKR 03 Art.-Nr. 11174, SKR 04 Art.-Nr. 11175; #1237): 2725 / 2325 und 4905 / 6905 heißen _Erträge_ / _Verluste aus dem Abgang von Gegenständen des Umlaufvermögens (außer Vorräte)_; 2660 / 2150 und 4840 / 6880 sind _Erträge_ / _Aufwendungen aus der Währungsumrechnung_ (§ 256a HGB, gesondert auszuweisen nach § 277 Abs. 5 Satz 2 HGB) und bleiben nur für die Kursdifferenz eines Bankkontos in Fremdwährung der Vorschlag; 4880 und 6270 sind _Abschreibungen auf sonstige Vermögensgegenstände des Umlaufvermögens (soweit unüblich hoch)_; 2715 und 4915 _Erträge aus Zuschreibungen des Umlaufvermögens (außer Vorräte)_. Zwei Dinge entscheidet die Steuerberatung, und die Seite sagt es: ob eine Abschreibung _unüblich hoch_ ist (4880 / 6270) oder _übliche Höhe_ hat (4886 / 6910), und ob ein Zahlungstoken wie Fremdwährung behandelt wird – dann sind die Konten der Währungsumrechnung _nicht § 256a HGB_ (2661 / 2151, 4847 / 6881) ein Mittelweg.

- **Ein geänderter Vorschlag wird gesagt, nie angewendet** (#1237): Bis zu dieser Version wurde das realisierte Ergebnis auf den Konten der Währungsumrechnung vorgeschlagen (2660 / 2150, 4840 / 6880) und die Abschreibung im SKR 04 auf 6280 – das sind _Forderungsverluste_. Bücher, die eines davon gespeichert haben, behalten es – ein gespeichertes Konto wird nie stillschweigend geändert –, und die Gruppe zeigt bei dieser Art einen Hinweis: was jetzt vorgeschlagen wird und warum, und dass die Steuerberatung klärt, welches gilt und ob schon exportierte Zeilen umzubuchen sind. Der Hinweis verschwindet, sobald das Konto geändert ist.

- **Gebucht erst nach dem Speichern**: Eine Art Buchung kommt erst in den Export, wenn ihre beiden Konten mit _Konten übernehmen_ gespeichert sind. Das allgemeine _Speichern_ der Seite bestätigt nie einen Vorschlag. Bis dahin hält der Export die Zeilen zurück und sagt es (_Krypto-Abgänge mit Kursgewinn oder -verlust: ihre Buchung wartet …_, und unter dem Download, welche Zeilen zum Stichtag zurückgehalten sind), mit Link zu den Einstellungen; die Bestände-Seite sagt dasselbe. Ein leeres Feld bucht nie auf eine Vorgabe. Wird ein Feld einer gespeicherten Art geleert, ist die Art wieder zurückgehalten.
- **Was vorher gesetzt war, zieht unverändert um und gilt als gespeichert**: die Konten für Kursgewinne und -verluste aus _Einstellungen → Buchhaltung_ (#1224), die Konten der Abschreibung und der Kursdifferenz aus den Einstellungen der Bestände-Seite (#1221, #1222) – jede Art, deren beide Konten gesetzt waren. Bücher, die die Felder von #1224 leer ließen und sich auf die stille Vorgabe verließen (oder nur eines der beiden setzten), sehen den Vorschlag, nicht gespeichert.
- **Das Speichern der Konten ändert keine schon exportierte Datei.** Wird ein solcher Monat erneut exportiert, solange eine Art zurückgehalten ist, entsteht keine ihrer Zeilen; nach dem Speichern enthält ein neuer Export sie – jede einmal in der Datei (die Zeilen folgen aus den Büchern und tragen ihren Schlüssel), und die Exportseite listet sie als neu gegenüber dem letzten Export (#1238).

Code: `app/src/lib/holdings/year-end-accounts.js`. **Die Konten mit der Steuerberatung abstimmen** – die Vorschläge legen nichts fest.

### Die Konten eines Darlehens an die Firma (#1258)

Jemand – meist eine Gesellschafterin oder ein Gesellschafter – leiht der Firma Geld. _Einstellungen → Buchhaltung (DATEV)_ hat dafür die Gruppe _Darlehen an die Firma_ mit drei Konten, nach der Regel der Jahresabschlusskonten oben: Jedes Feld zeigt einen Vorschlag (das Konto gleichen Namens aus deinem eingelesenen Kontenplan, sonst SKR 03 oder SKR 04), und auf ein Konto wird erst gebucht, wenn _Konten übernehmen_ es gespeichert hat.

|                                                 | SKR 03 | SKR 04 | Name im DATEV-Kontenrahmen                         |
| ----------------------------------------------- | ------ | ------ | -------------------------------------------------- |
| Das Darlehen (Verbindlichkeit)                  | 0730   | 3510   | _Verbindlichkeiten gegenüber Gesellschaftern_      |
| Zinsaufwand                                     | 2114   | 7316   | _Zinsen für Gesellschafterdarlehen_                |
| Aufgelaufene Zinsen (geschuldet, nicht gezahlt) | 1665   | 3640   | _Verbindlichkeiten gegenüber GmbH-Gesellschaftern_ |

Geprüft am DATEV-Kontenrahmen, gültig für 2026 (SKR 03 Art.-Nr. 11174, SKR 04 Art.-Nr. 11175). Die Kontenrahmen kennen daneben Unterkonten nach Restlaufzeit (0731 / 0740 / 0750, 3511 / 3514 / 3517; 1666 und 3641 _Restlaufzeit bis 1 Jahr_) und ein zweites Zinskonto, 2117 / 7317 _Zinsen an Gesellschafter mit einer Beteiligung von mehr als 25 % bzw. diesen nahe stehende Personen_. Welches gilt, entscheidet die Steuerberatung.

Sobald das Darlehenskonto gespeichert ist, wird eine Buchung, die ein Darlehen ist – erkannt an ihrem Verwendungszweck oder von Hand markiert ([matching.de.md](matching.de.md)) –, gegen dieses Konto **vorgeschlagen**, die Auszahlung wie die Rückzahlung, ohne BU-Schlüssel; wie jeder Vorschlag wird sie erst exportiert, wenn du ihn übernommen hast. Das Darlehenskonto kann allein gespeichert werden: Ein Darlehen ohne Zinsen braucht nicht mehr. Die Zinskonten sind für die Zinszeilen des Jahres, die noch nicht gebaut sind (#1258); heute wird auf sie nichts gebucht.

### Die Zinsen des Jahres auf ein Darlehen im Abschluss-Export (#1258)

Der Export des **letzten Monats des Geschäftsjahrs** enthält die Jahreszinsen jedes Darlehens an die Firma, neben den anderen Buchungen zum Bilanzstichtag:

- **Eine Zeile je Darlehensgeber**, datiert auf den Bilanzstichtag: das Konto für Zinsaufwand im Soll gegen das Konto der aufgelaufenen Zinsen. Die Zinsen bleiben eine eigene Verbindlichkeit; sie erhöhen das Darlehen nicht.
- **Belegfeld 1** trägt die Nummer des Darlehenskontos, `DK-<Geschäftsjahr>-<Nummer des Darlehensgebers>` (z. B. `DK-2026-1`), und im ZIP liegt dieses Konto als PDF/A unter **`Darlehen/Darlehenskonto_DK-2026-1.pdf`** – Bewegungen, laufender Saldo und die Zinsen Zeile für Zeile ([matching.de.md](matching.de.md)). Es ist der Beleg der Zeile.
- Der Betrag ist die Summe, die die Darlehensseite zeigt: eine Rechnung, keine zweite.
- **Zurückgehalten, mit dem Grund auf der Export-Seite**, statt halb gebucht: kein Zinssatz für das Darlehen festgelegt (ein Satz wird nie angenommen), eine Buchung des Darlehens ohne Euro-Wert, oder die beiden Zinskonten sind nicht gespeichert. Ein Link führt dorthin, wo es behoben wird. Ein zinsloses Darlehen (0 %) und ein Darlehensgeber ohne Saldo im Jahr haben keine Zeile.
- Wie die Kursdifferenz stehen die Zeilen im Paket aller Konten und in dem der Bankkonten, nicht im reinen Krypto-Paket – so werden sie nicht doppelt gebucht.
- Die Zeilen werden **wie jeder Export festgehalten und verglichen** (#1238/#1245): Wird nach einer Auszahlung, einer Rückzahlung, einem geänderten Zinssatz oder geänderten Zinstagen erneut exportiert, zeigt die Seite die Abweichung mit dem Grund „Bewegungen, Zinssatz oder Zinstage des Darlehens haben sich geändert“. Die Zinskonten und der Standardzinssatz gehören zu den Einstellungen, die das Protokoll festhält.

Werden die Zinsen ausgezahlt, wird die Zahlung von einer Rückzahlung unterschieden ([matching.de.md](matching.de.md)) und gegen das Konto der aufgelaufenen Zinsen vorgeschlagen – so wird dieses Konto getilgt, nicht das Darlehen. Eine Überweisung, die als beides markiert ist, geht als **zwei Zeilen** hinaus, die zusammen die Zahlung ergeben – die Tilgung auf dem bestätigten Konto, der Zinsanteil gegen das Konto der aufgelaufenen Zinsen, beide mit derselben Belegnummer. Der Kontoauszug zeigt die Zahlung einmal, mit einem Hinweis darunter, der beide Teile und ihre Konten nennt. Solange dieses Konto nicht gespeichert ist, geht die Zahlung als eine Zeile auf das Darlehenskonto, und die Prüfliste sagt es. Nicht von Belege gebucht: einzubehaltende Kapitalertragsteuer, wo sie anfällt. Keine Steuerberatung – ob die Zinsen so abziehbar sind, die Konten und die Seite des Darlehensgebers klärt die Steuerberatung.

## Ein Monat wird erneut exportiert: Was exportiert wurde, bleibt festgehalten (#1238)

Realisierte Ergebnisse, Stichtagskurse und der Vortrag der Abschreibung werden bei jedem Export neu aus den Büchern abgeleitet. Eine später gefundene Buchung mit früherem Datum (eine nachgetragene Wallet, ein älterer Zeitraum), ein neu bewerteter Kurs, ein Stichtagskurs aus einer anderen Quelle oder eine andere Bewertungsmethode können deshalb ändern, was ein neuer Export eines Monats enthält. Belege **hält fest, was jeder Export enthielt, und sagt, was abweicht** – gesperrt wird nichts.

- **Was festgehalten wird, bei jedem Export:** je Zeile ein stabiler Schlüssel und die Werte, auf die es ankommt – Datum, Betrag mit Soll/Haben, Konto, Gegenkonto, BU-Schlüssel, _Belegfeld 1_ – und eine kurze Prüfsumme über den Rest der Zeile (Buchungstext, Kostenstelle, Beleginfo), damit auch jede andere Änderung auffällt. Dazu der Zeitpunkt, die Einstellungen, die die Zeilen bestimmt haben (Bewertungsmethode, Bewertung je Asset oder je Wallet, Auswahl der Buchungen, die Konten für Ergebnis, Ab-/Zuschreibung und Kursdifferenzen, Geldtransit, Sammelkonto, Rechnungsbuchungen, Kontoauszüge, zusammengefasste Gebühren, Sachkontenlänge, Beginn des Geschäftsjahres) und die SHA-256 der Datei `EXTF_Buchungsstapel`, wie sie im ZIP liegt. Keine Kopie der Datei und kein Buchungstext: Ein Protokoll ist klein.
- **Wo:** im Eintrag des Exports im Verlauf – ein Datensatz der Bücher wie jeder andere: versiegelt, bevor er geschrieben wird, zwischen deinen Geräten synchronisiert, im Backup. Nichts davon liegt im offenen Speicher des Browsers.
- **Eine Historie, nie ersetzt:** Jeder Export fügt ein Protokoll hinzu. _Exporte dieses Monats_ auf der Exportseite listet sie mit Datum, Auswahl der Buchungen, Zeilenzahl und Prüfsumme; mit der Prüfsumme lässt sich eine Datei ihrem Export zuordnen.
- **Der Vergleich:** Ist ein Monat einmal exportiert, vergleicht die Exportseite ihn mit seinem letzten Export derselben Auswahl (ein Krypto-Paket mit einem Krypto-Paket) und listet Zeilen, die **neu**, **entfallen** oder **geändert** sind (alt → neu, Feld für Feld) – mit dem Grund, wo die Bücher ihn hergeben: Eine eigene Krypto-Umbuchung, die zum Tageswert exportiert war, steht jetzt zu Anschaffungskosten (#1234; eine Seite, die ihre eigene Zeile gegen Geldtransit hatte, ist in der Zeile ihrer Gegenbuchung enthalten), die Bewertungsmethode wurde geändert, eine Buchung mit früherem Datum kam nach dem Export in die Bücher, der Kurs der Buchung wurde geändert, Kurse oder Bestände hinter einem Ergebnis haben sich geändert, eine Einstellung oder die Konten wurden geändert, die Buchung kam später dazu oder wurde gelöscht. Unveränderte Bücher ergeben keinen Unterschied und Byte für Byte dieselben Zeilen (nur der Erzeugungszeitpunkt in der Kopfzeile ist ein anderer).
- **Mehrere Tokens mit demselben Symbol:** Früher hatten sie gemeinsame Anschaffungskosten, jetzt hat jeder seine eigenen ([crypto.de.md](crypto.de.md)). Ein Export von damals, oder einer, nach dem du Tokens von Hand zusammengeführt oder getrennt hast, wird verglichen wie jeder andere: Abweichende Zeilen nennen das gemeinsame Symbol als Grund.
- **Börse und Wallet mit unterschiedlich vielen Nachkommastellen:** Bis Version 0.83.1 zählte bei einem solchen Asset eine Seite in den Beständen nicht mit. Deshalb fehlten Ergebnisse oder waren falsch, und Umbuchungen standen zum Tageswert. Ein Export von damals wird verglichen wie jeder andere: Die Zeilen, die sich ändern, nennen das als Grund. Der gemachte Export und sein Datensatz bleiben, wie sie sind.
- **Die Buchungen zum Bilanzstichtag** brauchen die Stichtagskurse und werden erst beim Herunterladen berechnet. Weichen sie vom letzten Export ab, lädt der erste Klick nichts herunter und zeigt die Unterschiede; der nächste Klick exportiert trotzdem.
- **Du entscheidest:** neu exportieren (_Erneut exportieren_) oder es dabei belassen. **Ein neuer Export ist immer der ganze Stapel, nicht die Differenz.** Ein zweites Mal eingelesen, steht jede Zeile doppelt in DATEV – das Format hat keinen Schlüssel dagegen, und nach allem, was wir finden konnten, erkennt DATEV einen doppelt eingelesenen Stapel nicht (nicht durch ein DATEV-Dokument bestätigt). **Lösche deshalb den alten Stapel in DATEV, bevor du den neuen einliest** – das geht nur, solange er nicht festgeschrieben ist. Ist er festgeschrieben, kläre die Korrektur mit der Steuerberatung: Belege schreibt noch keine Korrekturzeilen.
- Ein Monat, der vor diesem Protokoll exportiert wurde, steht ohne Zeilen in der Liste; verglichen wird ab seinem nächsten Export. Die eigene Datei der Stichtagsbuchungen von der Seite „Bestände“ wird nicht festgehalten – der Monatsexport schon.
- Das Kennzeichen _Festschreibung_ in der Kopfzeile bleibt 0: Belege übergibt nicht festgeschriebene Buchungen; festgeschrieben wird in DATEV.

**Nicht gebaut, und was es bräuchte – eine harte Sperre (Festschreibung) mit Korrekturzeilen:** (1) eine Sperre je exportiertem Monat, die die Person setzt; von da an werden die Zeilen des Monats aus dem Protokoll gelesen, nicht neu abgeleitet; (2) für eine Abweichung eine Korrektur als eigene Zeilen – Storno (_Generalumkehr_) und neue Zeile oder eine Differenzzeile – im Stapel der laufenden Periode; dafür müsste der Buchungstext der alten Zeile mit festgehalten werden, und die Regel bestätigt die Steuerberatung; (3) die Bestandsliste mit Kursen, Quellen und Vortrag eingefroren, sobald ihre Zeilen exportiert sind; spätere Stichtage lesen den Vortrag von dort; (4) ein Wechsel der Bewertungsmethode nur zum Beginn eines Geschäftsjahres, mit Überleitungszeile; (5) eine Regel für Buchungen, die in einer gesperrten Periode ankommen. Code: `app/src/lib/export/record.js`. Was das für die GoBD heißt: [gobd.de.md](gobd.de.md).

## Stornierte Rechnungen (#1319)

Hast du in der Rechnungs-App eine Rechnung storniert, bevor sie bezahlt wurde, übernimmt _Rechnungen abgleichen_ beide Dokumente: die Rechnung und ihr Storno, jeweils mit PDF und – wo es sie gibt – XRechnung. Belege verbindet die beiden als Paar, das sich aufhebt. Beide Belege sagen, wozu sie gehören („storniert durch …“, „Storno zu …“).

- **Im ZIP** liegen beide unter `Belege/`, jeder im Monat seines eigenen Datums. Liegen Rechnung und Storno in zwei Monaten, geht jedes in seinen. Ihre Nummern kommen nach denen der Buchungen.
- **In der Übersicht** hat jeder eine eigene Zeile mit dem Hinweis, welcher andere Beleg ihn aufhebt.
- **Im Buchungsstapel** steht keiner von beiden. Ob deine Buchhaltung für ein unbezahltes Paar Rechnung und Gegenbuchung auf dem Debitorenkonto braucht, klär mit deiner Steuerberatung – vor allem bei Umsatzsteuer nach vereinbarten Entgelten (Soll) oder getrennter Buchung von Rechnung und Zahlung.
- **Umsatzsteuer:** Bei Versteuerung nach vereinnahmten Entgelten (Ist) ist ein unbezahltes Paar kein Umsatz. Bei Soll zählt die Rechnung an ihrem Datum und das Storno an seinem.
- **Ging Geld ein,** ist das Paar nicht erledigt: Die Zuordnung bleibt, und der Export weist darauf hin, dass du das Geld vielleicht zurückzahlen musst. Die Rechnung kommt mit ihrer Zahlung ins ZIP, das Storno, sobald du ihm die Rückzahlung zuordnest.
- **Nicht dabei** sind Pakete nur mit Krypto-Buchungen und Monate ohne eine einzige Buchung: Für sie gibt es keinen Export.

Welches Storno zu welcher Rechnung gehört, sagt die Rechnungs-App, sobald sie es mitliefert. Sonst verbindet Belege die beiden nur, wenn es eindeutig ist: derselbe Kunde, genau der entgegengesetzte Betrag, dieselbe Währung, das Storno nicht älter als die Rechnung und auf jeder Seite nur ein Kandidat. Passen mehrere, rät Belege nicht und sagt es am Beleg.

Frühere Versionen haben eine stornierte Rechnung aussortiert. Sie bleibt es, weil Belege nicht erkennt, ob du es selbst warst. Mit „Wieder aufnehmen“ kommt sie in den Export.

## Offene Posten (#934)

Unter dem Export zeigt _Offene Posten_, was an einem Tag offen ist – am Ende des gewählten Monats, wenn du keinen anderen Tag wählst –, nach Monaten:

- **Rechnungen ohne Zahlung**: datiert am Tag oder davor, und keine bis zu diesem Tag gebuchte Zahlung ist mit ihnen verbunden. Eigene Rechnungen sind Forderungen, die anderen Verbindlichkeiten. Ein Avis (Lastschriftankündigung, Mahnung, Auftragsbestätigung, Proforma) ist keine Rechnung und zählt nicht mit; ebenso wenig ein beiseitegelegter Beleg, einer, der noch bestätigt werden muss, die Kopie eines anderen oder ein Dokument, das keine Zahlung verlangt. Eine unbezahlt stornierte eigene Rechnung ist bis zum Tag vor ihrem Storno offen, danach keine von beiden (#1319).
- **Zahlungen ohne ihre Rechnung**: gebucht am Tag oder davor, ohne eine Rechnung, die am Tag oder davor datiert ist – keine verbunden, nur ein Avis, oder eine später datierte Rechnung (Vorkasse). Eine Buchung, die keinen Beleg braucht (eigene Umbuchung, Gebühr, _Kein Beleg nötig_), ist nie offen.

Die Liste bucht nichts und ändert keinen Export. Die Summen zählen nur Euro-Beträge.

## Import in deine Buchhaltung

Buchhaltungsprogramme und DATEV lesen einen Buchungsstapel über ihren DATEV-Import ein. Das Menü heißt in jedem Programm anders. In der Hilfe findest du es unter „DATEV“.

1. Lies `DATEV/EXTF_Buchungsstapel_<Monat>.csv` ein.
2. Prüfe die Buchungen in der Vorschau des Imports.
3. Häng die Belege aus `Belege/` an. Die Belegnummer steht im Feld _Belegfeld 1_ und vorn im Dateinamen.

Mach den ersten Import als Test. Nimm dafür eine Kopie der Firma, oder prüfe jede Zeile, bevor du buchst.

## Das Format

Dieser Teil ist für alle, die den Buchungsstapel prüfen oder anpassen wollen.

### Aufbau der Datei

- EXTF, Version 700, Kategorie 21 „Buchungsstapel“, Formatversion 13.
- Zeile 1 enthält 31 Kopffelder.
- Zeile 2 enthält die 125 Spaltenüberschriften.
- Danach folgt eine Zeile je Buchung mit 125 Feldern. Gefüllt sind die ersten 14 Felder, _KOST1_, wenn es eine Kostenstelle gibt, und _Festschreibung_ = 0 in Spalte 114.

### Zeichen und Trennzeichen

- Zwischen den Feldern steht `;`. Nach jeder Zeile steht CRLF (der Zeilenumbruch von Windows).
- Text steht in doppelten Anführungszeichen. Ein Anführungszeichen im Text wird verdoppelt.
- Leere Felder bleiben ganz leer.
- Text, den eine Tabellenkalkulation als Formel lesen würde, bekommt vorn ein Apostroph. Das gilt auch für die Übersicht.
- Die Datei ist in Windows-1252 (ANSI) geschrieben. Ein Zeichen, das es dort nicht gibt, verliert seinen Akzent. Kyrillisch und Griechisch werden in lateinischen Buchstaben geschrieben (`Москва` → `Moskva`). Was dann noch fehlt, etwa Arabisch oder Chinesisch, wird `?`.
- Die PDFs im ZIP können mehr. Das sind die aus einer Mail gemachten Belege, die Kontoauszüge und die Eigenbelege. Sie zeigen Text in Latein, Kyrillisch, Griechisch und Arabisch. Dafür sind die Schriften IBM Plex Sans, DejaVu Sans Mono und Noto Sans Arabic als Teilmengen eingebettet (`packages/pdf`, `@le-space/pdf`). Die Eigenbelege sind PDF/A-2b.

### Betrag und Soll/Haben

- Der Betrag ist immer positiv. Er hat ein Dezimalkomma und keine Tausenderpunkte.
- **S/H (Soll/Haben) bezieht sich auf das Feld _Konto_.** Dort steht das Sachkonto der Bank. Geld herein ist S, Geld hinaus ist H.
- _Gegenkonto_ ist das übernommene Konto.
- Jede Zeile steht in Euro, das Feld _WKZ Umsatz_ bleibt leer (die Währung des Kopfs). Ein Umsatz eines Kontos in anderer Währung wird zum Tageskurs in Euro bewertet, bevor er eine Zeile wird – egal auf welchem Weg er kam (Kontoauszug-Datei, Enable Banking, Hibiscus; #1239).
- Eine Bankbuchung, die noch in fremder Währung ohne Euro-Wert dasteht, sperrt den Export, bis eine neue Synchronisierung sie bewertet hat.

### Die Felder einer Buchung

- **_Belegdatum_** (`TTMM`) ist der Buchungstag. Das Jahr nimmt DATEV aus dem Wirtschaftsjahr. Jede Zeile liegt im Zeitraum des Stapels.
- **_Belegfeld 1_** ist die Belegnummer `JJJJ-MM-NNN`, höchstens 36 Zeichen. Hat eine Buchung mehrere Belege, steht hier die Nummer des ersten. Alle kommen ins ZIP.
- **_Buchungstext_** ist der Anbieter auf dem Beleg. Gibt es keinen, ist es die Gegenpartei, sonst der Verwendungszweck. Höchstens 60 Zeichen.
  - Bei einer Krypto-Buchung steht am Ende die Menge, etwa `0,015 BTC`. Gekürzt wird vorher, damit die Menge nie abgeschnitten wird.
  - Lohn, Lohnsteuer, Sozialabgaben und Steuerzahlungen sagen stattdessen, was sie sind und für welchen Zeitraum, etwa „Lohn 12/2025“ mit dem Namen (#233).
- **_KOST1_** ist die Kostenstelle. Du gibst sie je eigener Wallet unter _Integrationen → Eigene Wallets_ an. Sie besteht aus Buchstaben und Ziffern, höchstens 36. Eine Umbuchung, die nur einmal zwischen zwei Banken exportiert wird, hat keine Kostenstelle.

### Buchungen ohne eigenen Beleg

Manche Buchungen haben keinen eigenen Beleg. Das sind etwa Bank- oder Börsengebühren, eigene Umbuchungen, Staking-Erträge oder eine Einnahme, zu der es noch keine Rechnung gibt.

- In _Belegfeld 1_ steht dann die Nummer des Monatsauszugs ihres Kontos: `KA-JJJJ-MM-<Sachkonto>`.
- Der Auszug liegt in `Kontoauszuege/`. Er ist der Beleg dieser Buchung.
- Wählst du die Kontoauszüge auf der Export-Seite ab, bleibt _Belegfeld 1_ bei diesen Buchungen leer. Es soll kein Dokument nennen, das nicht im ZIP liegt.

### Eigene Umbuchungen

Eine Umbuchung zwischen zwei deiner Konten hat zwei Seiten: Geld geht von einem Konto ab und kommt auf dem anderen an.

- Steht die Gegenbuchung in den Büchern und haben beide Seiten denselben Euro-Betrag, kommt die Umbuchung **nur einmal** in den Stapel.
- Exportiert wird die Seite des Bankkontos mit dem kleineren Sachkonto. Sie geht gegen das Sachkonto der anderen Bank, also zum Beispiel 1200 → 1210.
- Sie geht nicht über 1360. Mit nur einer Zeile bliebe 1360 sonst offen.
- Die andere Seite steht in der Übersicht als „nicht im Buchungsstapel“.
- Liegen die beiden Seiten in **zwei Monaten** (ab am 30., an am 1.), geht jede Seite in ihrem eigenen Monat gegen 1360 (#29). So zeigt das Sachkonto jeder Bank in jedem Monat, was ihr Kontoauszug zeigt, und ein Monat, der exportiert wurde, bevor die andere Seite da war, bleibt richtig. Sind beide Monate gebucht, steht 1360 auf null.
- Fehlt die Gegenbuchung in den Büchern, behält die Umbuchung 1360, und 1360 bleibt um ihren Betrag offen. Die Prüfliste sagt das: _eigene Umbuchungen, deren Gegenseite nicht in den Büchern ist_. Importiere den Kontoauszug des anderen Kontos – oder bucht seine Seite in der Buchhaltung. Kommt die andere Seite später im selben Monat, exportiere den Monat neu.
- **SKR 04:** Geldtransit ist dort 1460. Hast du deinen Kontenplan eingelesen, gilt jedes Konto, das er „Geldtransit“ nennt, für den Export als Umbuchungskonto wie 1360: Eine Umbuchung, die auf 1460 übernommen ist, wird genauso einmal exportiert, und eine Seite über die Monatsgrenze geht gegen 1460. Der Vorschlag beim Übernehmen bleibt 1360 – ändere ihn auf 1460.
- Eine eigene Umbuchung eines Krypto-Assets wird zu den Anschaffungskosten ihrer Einheiten gebucht. Ihre beiden Seiten tragen darum denselben Betrag, wie auch immer jede bewertet war ([Eigene Krypto-Umbuchungen](#eigene-krypto-umbuchungen-zu-anschaffungskosten-1234-1235)). Haben zwei Seiten verschiedene Beträge – es kamen weniger Einheiten an, als abgingen –, geht jede Seite gegen 1360.

### Netzwerkgebühren als Sammelbuchung (#305)

Bei Akash, einer Blockchain für Rechenleistung, schreibt kein Lieferant eine Rechnung. Belege macht dafür einen monatlichen Verbrauchsnachweis als Eigenbeleg (siehe [crypto.de.md](crypto.de.md)). Die Netzwerkgebühren, die so ein Nachweis abdeckt, gehen zusammengefasst in den Stapel:

- eine Zeile je Nachweis, Konto, Gegenkonto, BU-Schlüssel und Kostenstelle;
- mit der Summe der Gebühren, am Tag der letzten Gebühr und mit der Belegnummer des Nachweises;
- als Buchungstext etwa „Netzwerkgebühren Akash 09/2026 (12 Tx)“.

Die einzelnen Gebühren stehen im Nachweis. Eine einzelne Gebühr bleibt eine eigene Zeile. Auf der Export-Seite lässt sich die Sammelbuchung abwählen. Standardmäßig ist sie an.

### Belegnummern

- Belegnummern werden in der Reihenfolge der Buchungen vergeben.
- Ist ein Beleg einmal exportiert, behält er seine Nummer. Ein zweiter Export desselben Monats gibt also dieselben Nummern. Was ein zweiter Export sonst enthält und was das für den Import heißt: [oben](#ein-monat-wird-erneut-exportiert-was-exportiert-wurde-bleibt-festgehalten-1238).
- Ein Beleg, der später dazukommt, bekommt die nächste freie Nummer.

### Wo der Code liegt

- `app/src/lib/export/datev.js`: das ganze Format in einem Modul.
- `plan.js`: was in den Export kommt, und die Prüfliste.
- `build.js`: die ZIP-Datei. Sie entsteht mit [fflate](https://github.com/101arrowz/fflate). Das wird erst auf der Export-Seite geladen.
- `cp1252.js`: die Umwandlung nach Windows-1252.
- Die Konten liegen in `app/src/lib/booking/`.

### Was an einer Quelle geprüft ist und was nicht

- **Kopf, Spalten und Feldregeln** sind an DATEVs eigener Beschreibung des DATEV-Formats im Entwicklerportal geprüft (#1241): [Header](https://developer.datev.de/de/file-formats/details/datev-format/format-description/header) und [Buchungsstapel](https://developer.datev.de/de/file-formats/details/datev-format/format-description/booking-batch), gelesen am 26.12.2026. Jedes Feld hat dort einen regulären Ausdruck. `app/src/lib/export/datev-format.fixtures.js` hält die 31 Kopffelder, die 125 Spalten und DATEVs Beispielkopf fest; `datev-format.spec.js` prüft den ganzen Kopf, die Reihenfolge der Spalten und jedes Feld einer Buchung dagegen. Das Modul entstand zuerst nach dem quelloffenen Ruby-Gem [ledermann/datev](https://github.com/ledermann/datev). Aufbau, Formatversion 13, Zeichensatz und Feldregeln stimmten; fünf Punkte nicht, sie sind behoben:
  1. Kopffeld 8 _Herkunft_ ist `"RE"`.
  2. Kopffeld 27 _Sachkontenrahmen_ ist `"03"` oder `"04"`, sobald _Einstellungen → Buchhaltung (DATEV)_ den Kontenrahmen nennt, sonst leer.
  3. _Festschreibung_ ist 0 im Kopf (Feld 21) **und** in Spalte 114 jeder Buchung. Eine leere Spalte 114 heißt in DATEVs Beschreibung „wird automatisch festgeschrieben“. Der Import schreibt nichts fest; das macht die Steuerberatung.
  4. Die Personenkonten haben eine Stelle mehr als die Sachkonten (siehe oben).
  5. Ein _Leistungsdatum_ (Spalte 115) steht nie ohne _Datum Zuord. Steuerperiode_ (116).

  Die leeren Textfelder 10, 24, 30 und 31 des Kopfs sind `""` wie in DATEVs Beispiel. Die Felder 9 und 18 (Exportiert von, Diktatkürzel) bleiben leer.

- **Die Überschriften der Zeile 2** sind die der Beispieldatei des Gems (`Basis-Umsatz` und `WKZ Basis-Umsatz`, wie der Auftrag für diesen Export es wollte; Spalte 116 heißt wie bei DATEV). DATEVs Tabelle nennt vierzehn Spalten anders (_Umsatz_, _Basisumsatz_, _KOST-Menge_, …; die Fixture führt beide). DATEV liest die Felder nach ihrer Position, nicht nach der Überschrift.
- **Die vorgeschlagenen Jahresabschluss-Konten** sind am DATEV-Kontenrahmen 2026 geprüft (#1237, oben). Die übrigen **SKR-03-Namen** im Katalog sind mit den öffentlichen Kontoseiten von buchungssatz.de verglichen, nicht mit dem Kontenrahmen von DATEV. **Die BU-Schlüssel** 9, 8, 3, 2 und 94 für §13b sind die üblich dokumentierten Schlüssel für SKR 03 (DATEV-Community, Hilfeseiten von Buchhaltungssoftware); bei DATEV selbst sind sie nicht geprüft.
- **Mit einem echten Import ist das noch nicht ausprobiert**, weder in DATEV noch in einem Übungsmandanten der Steuerberatung. Bis dahin ist ungeprüft:
  - ob DATEV die Datei als Ganzes annimmt und was es aus Kopf 0 und Spalte 114 = 0 macht (erwartet: nicht festgeschrieben);
  - ein Feld ohne Inhalt in einer Buchung ist ganz leer, wo DATEVs Ausdruck für ein Textfeld `""` nähme;
  - ein BU-Schlüssel steht mit ein bis vier Ziffern da (`"9"`), wo das Portal genau vier druckt;
  - die Überschriften der Zeile 2, wo sie von DATEVs Tabelle abweichen;
  - _Datum Zuord. Steuerperiode_ wie oben gewählt, und ein _Leistungsdatum_ außerhalb des Zeitraums des Stapels;
  - eine _Bezeichnung_ oder ein Text mit Zeichen außerhalb von DATEVs `\w` (Umlaute).

  Der erste echte Import ist der Test; sein Ergebnis gehört hierher.

## Monatsauszüge

Jedes Konto mit einer Buchung im Monat bekommt einen Auszug als PDF. Das gilt für Bankkonten, Börsenkonten und Wallets. Eine eigene Umbuchung eines Krypto-Assets steht dort mit den Anschaffungskosten, die der Export bucht (#1234): _AK_ in der Kursspalte statt des Tageskurses, und ein Hinweis sagt es. Eine Umbuchung ohne bekannte Anschaffungskosten behält ihren Tageswert, und der Hinweis sagt, dass sie nicht im Export steht.

Der Auszug enthält:

- jede Buchung des Monats auf diesem Konto;
- zu jeder Buchung ihre Belegnummer oder das, was dafür steht, etwa _Umbuchung_, _Gebühr_ oder _Ertrag_;
- den Schlussteil: Anfang + Eingänge − Ausgänge = Ende, im Asset des Kontos oder in Euro, und nummerierte Hinweise; bei einem Krypto-Konto dazu die Euro-Beträge nach Art, ohne Summe (den Schlussteil des Jahresauszugs beschreibt [crypto.de.md](crypto.de.md));
- bei einem Handel, was er mit dem Asset des Kontos gemacht hat: _Verkauf gegen EUR_, _Kauf gegen EUR_, _Tausch in ETH_;
- zu jeder Buchung ihr **Gegenkonto** und, wo nötig, den **Grund** (#1256), im Monats- wie im Jahresauszug.

Die schmale Spalte _Gegenkto._ nennt das Sachkonto, gegen das die Buchung gebucht ist: das übernommene, oder den Vorschlag mit Stern (_1360\*_; ein Hinweis sagt, dass er noch nicht übernommen ist und die Buchung so nicht im Export steht). Eine kleine graue Zeile unter einer Buchung nennt bei einer eigenen Umbuchung das andere eigene Konto (_Umbuchung an Konto B (1341)_) und sagt, warum eine Zeile so dasteht:

- ihre Gegenseite ist nicht in den Büchern;
- sie ist auf ein anderes Konto als Geldtransit bestätigt und steht dort zu Anschaffungskosten;
- sie ist das Bein eines Handels (_Handel_ in der Belegspalte, nicht _Umbuchung_): ein Abgang zum Tageswert, sein Ergebnis als eigene Buchung;
- sie steht auf Geldtransit, ist aber nicht als Umbuchung erkannt, und behält darum ihren Tageswert;
- ihre Anschaffungskosten sind nicht bekannt.

Der Jahresauszug eines Krypto-Kontos hat sein _Realisiertes Ergebnis_, sobald das Konto einen Abgang hatte – auch wenn Einheiten in einem Handel abgingen, dessen Gegenseite nicht in den Büchern ist; dann steht dabei, was fehlt. Der Auszug von der Seite Zahlungen und die Jahresauszüge bekommen die Geldtransit-Konten des Kontenplans wie die Export-Seite: Eine auf 1460 (SKR 04) bestätigte Umbuchung liest sich überall gleich. Der Auszug ist derselbe, welche Optionen des Exports auch gesetzt sind.

Bei einem Bankkonto zeigt der Auszug, was in Belege gespeichert ist. Den Kontoauszug deiner Bank ersetzt er nicht. Die Datei ist PDF/A-2b.

Code: `app/src/lib/export/statement.js`, gezeichnet von `statement-pdf.js`.

### Kurse bei Krypto-Konten

Ein Krypto-Konto zeigt zusätzlich die Menge und den Kurs jeder Buchung. Hinter dem Kurs steht ein Kürzel für seine Quelle:

- **K** = Kraken
- **CG** = CoinGecko
- **EZB** = Referenzkurs der EZB
- **CBR** = Referenzkurs der Bank of Russia
- **NBK** = Referenzkurs der Nationalbank Kasachstans
- **CBR-X** = Kreuzkurs über den Rubel, aus den Kursen der Bank of Russia
- **H** = Preis des Handels
- **DEX** = Preis eines DEX-Pools (Uniswap) im Block der Buchung
- **MIG** = Wert der alten Token, die für eine Migration verbrannt wurden
- **M** = von Hand eingetragen; woher der Kurs stammt, steht in den Hinweisen des Auszugs ([crypto.de.md](crypto.de.md))

### Anfangs- und Endbestand

Der Bestand in der Kryptowährung (dem „Asset“) kommt, wo es geht, direkt aus der Quelle. Der Auszug sagt dann, woher:

- **_(laut Kraken)_:** aus dem Kraken-Ledger. Dort trägt jeder Eintrag den Bestand danach.
- **_(laut Explorer)_:** für die eigene Coin einer EVM-Wallet, die über Blockscout gelesen wird. Ein **Explorer** ist eine Website, die zeigt, was auf einer Chain passiert ist. Hier zählt sein eigener Bestandsverlauf. Er enthält auch Gebühren, die in den Transaktionslisten fehlen.
- **_(laut Wallet)_:** für eine andere Wallet, deren ganze Historie gelesen wurde. Dann ist es ihre aufsummierte Historie. Das gilt nur, wenn diese Summe genau den Bestand ergibt, den die Chain heute meldet. Beim CLI-Export von Monero ist es der laufende Kontostand der Wallet.

Stammen beide Bestände eines Monats aus der Quelle, wird der Monat abgestimmt. Anfangsbestand plus Buchungen des Monats müssen den Endbestand ergeben. Eine Lücke wird in ihrem Monat benannt.

Alle anderen Bestände rechnet Belege zurück: vom letzten Bestand, den die Börse oder Wallet gemeldet hat. Sie heißen _(errechnet)_. So ein Bestand stimmt nur, wenn jede Bewegung seitdem gebucht ist (#287).

Die Kraken-Bestände hält Belege ab der nächsten Synchronisierung fest. Für frühere Monate synchronisierst du neu, ab dem Monatsersten.

### Abgestimmt oder nicht abgestimmt

Der Endbestand wird abgestimmt, wo sich etwas Unabhängiges vergleichen lässt:

- **Bei Kraken:** Anfangsbestand plus Buchungen des Monats müssen Krakens Endbestand ergeben.
- **Bei einer Wallet, deren ganze Historie jede Synchronisierung liest:** Alle Buchungen von null an müssen den Endbestand ergeben, der aus heute zurückgerechnet ist.

Stimmt es, steht beim Bestand _abgestimmt_.

Stimmt es nicht, druckt der Auszug _Nicht abgestimmt_. Daneben stehen, was die Buchungen ergeben, und die Differenz. Die Export-Seite nennt das Konto. Dann fehlt eine Bewegung, etwa eine Gebühr, die die Quelle nicht meldet. Oder eine Buchung wurde gelöscht.

Ungeprüft und _errechnet_ bleiben:

- ein Bankkonto, denn seine Historie beginnt nicht bei null;
- die Teilhistorie eines gekürzten Nodes. Ein Node ist ein Server der Chain. Ein gekürzter Node kennt nur die jüngere Geschichte.

## Eigenbeleg

Manche Zahlungen haben keinen Beleg der Gegenseite. Ein Beispiel sind Gebühren auf einer Blockchain, denn sie stellt keine Rechnungen aus. Für so eine Zahlung bietet die Detailansicht der Zahlung **Eigenbeleg erstellen** an.

1. Du schreibst, was bezahlt wurde und warum es keinen Beleg gibt. Bei einer Krypto-Zahlung ist der Grund schon vorbelegt.
2. Belege macht daraus ein PDF. Es ist ein PDF/A-2b, das Format für die Archivierung, im Layout der Eigenbelege des Eigenbeleg-Dienstes.

Das PDF enthält:

- eine Nummer aus einem eigenen Nummernkreis (`EB-JJJJ-NNN`), Datum, Betrag und Konto;
- den Empfänger oder die zahlende Seite;
- bei Krypto: Menge, Kurs mit Quelle und die Transaktionsreferenz;
- bei einer Buchung einer eigenen Wallet außerdem die ganze Transaktion: den vollständigen Hash (die Kennung der Transaktion), Absender und Empfänger mit ihren vollständigen Adressen und jede Bewegung der Transaktion, die die Bücher kennen, samt Gebühr (#126), und den Link in den Block-Explorer als QR-Code;
- was bezahlt wurde und warum es keinen Beleg der Gegenseite gibt;
- wer ihn wann erstellt hat, mit einer Zeile für die Unterschrift.

Das PDF wird gespeichert wie ein hochgeladener Beleg. Es wird der Zahlung als deine Entscheidung zugeordnet. Der Export nummeriert es wie jeden anderen Beleg und legt es in `Belege/`.

Hast du Belege unter _Integrationen_ mit deiner Rechnungs-App gekoppelt, gibt es noch einen Weg: _Über die Rechnungs-App erstellen_. Dann erstellt die Rechnungs-App den Eigenbeleg, mit ihrem Nummernkreis und deinem Firmenkopf. Belege ordnet ihn der Zahlung zu.

Code: `app/src/lib/receipts/self-receipt.js`, das PDF aus `packages/eigenbeleg` (`@le-space/eigenbeleg`).

**Ein Eigenbeleg ist keine Rechnung.** Er berechtigt nicht zum Vorsteuerabzug.

## Kryptobewegungen in einem offenen Format

Unter dem DATEV-Export steht _Kryptobewegungen_. Dort lädst du alle Buchungen deiner Wallets und Börsenkonten herunter. Du wählst alle Jahre oder eines und dann **JSON** oder **CSV**. Das Format heißt [crypto-ledger](../schema/README.md) und ist offen. Schema und Beispiele stehen unter MIT-Lizenz. So können andere Programme dieselben Dateien lesen und schreiben.

Was in der Datei steht:

- **Ein Konto je Wallet oder Börsenkonto.** Eine Wallet wird nach dem Standard CAIP-10 benannt, ihre Chain nach CAIP-2. Ein Börsenkonto heißt etwa `kraken` oder `kraken/earn`. Belege führt intern ein Konto je Asset. Die Datei fasst sie unter ihrer Adresse zusammen.
- **Eine Bewegung je Buchung.** Die Menge steht als Dezimaltext mit Vorzeichen. Die Gebühr ist eine eigene Bewegung. Der Euro-Wert steht mit Kurs, Quelle und Zeitpunkt so da, wie er gebucht ist. Wo noch kein Kurs bekannt ist, steht `null`.
- **Gelöschte Buchungen fehlen.**
- **Der Transaktions-Hash** steht an Wallet-Bewegungen und an Ein- und Auszahlungen einer Börse. So lassen sich beide Seiten einer Übertragung zuordnen. Die eigene Referenz der Börse steht als `ref`.

Die Datei entsteht im Browser und wird heruntergeladen. Nichts wird verschickt.

### Eine Datei einlesen

_crypto-ledger-Datei einlesen_ nimmt eine solche Datei im JSON-Format, höchstens 50 MB. Sie kann aus einem anderen Programm kommen oder von Belege auf einem anderen Gerät.

- Belege bucht die Bewegungen auf die Konten, die auch eine Synchronisierung derselben Wallet oder desselben Kraken-Kontos nutzt. So erkennen Import und Synchronisierung die Buchungen des anderen an ihren IDs.
- Die Werte kommen so aus der Datei, wie sie sind, mit Kurs und Quelle.
- Eine Bewegung ohne Kurs wird mit offenem Euro-Betrag übernommen. An ihr steht dann „Kurs fehlt“.
- **Der Import ergänzt nur.** Hat das Konto die ID einer Bewegung schon, wird sie übersprungen und nie überschrieben. Das gilt, egal ob die Bewegung synchronisiert, früher eingelesen oder von Hand gelöscht wurde. Liest du dieselbe Datei zweimal ein, kommt nichts hinzu.
- Eine Chain oder Börse, die Belege noch nicht liest, wird genannt und ausgelassen.
- Die Datei muss in Euro bewertet sein.

Code: `app/src/lib/export/crypto-ledger.js`, `crypto-ledger-import.js`.

## Mit der Steuerberatung klären

- **Die Verfahrensdokumentation** und was die GoBD von deinen Büchern verlangen: [gobd.de.md](gobd.de.md), mit einer [Vorlage](procedure-documentation.de.md).
- **Eigenbelege:** Werden sie für Zahlungen ohne Beleg anerkannt, etwa Blockchain-Gebühren oder Lease-Zahlungen? Und bis zu welchem Betrag?
- **Die Konten:** Der Katalog ist nur ein Ausgangspunkt. Ein Beispiel: 4964 heißt „Aufwendungen für die zeitlich befristete Überlassung von Rechten (Lizenzen, Konzessionen)“. Passt das für Software-Abos?
- **Die BU-Schlüssel, vor allem §13b:** 94 ist der übliche Schlüssel für eine Leistung aus dem Ausland zu 19 %. Es gibt andere, etwa für Waren aus der EU.
- **Die Automatikkonten:** Welche hat dein Kontenrahmen? Belege behandelt 8400 und 8300 als solche und gibt ihnen keinen Schlüssel.
- **Die Kopfwerte:** Beraternummer, Mandantennummer, Sachkontenlänge und Wirtschaftsjahr, so wie deine Buchhaltung sie führt.
- **Das Belegdatum:** Ist der Buchungstag als _Belegdatum_ für dich richtig, oder das Datum des Belegs?
- **Rechnung und Zahlung getrennt** (#934): Nutzen deine Bücher das überhaupt? Personen- oder Sammelkonten und ihre Nummern? Wann zählt die Vorsteuer bei Rechnungen, die vor der Leistung bezahlt oder nach ihr empfangen werden?
- **Gebühr und Umsatzsteuer als zwei Bankzeilen** (#927): eine Bruttobuchung mit Vorsteuer-Schlüssel, oder die Gebühr als Aufwand und die Steuer auf dem Vorsteuerkonto?
- **Krypto-Abgänge** (#1224): FIFO oder gleitender Durchschnitt, von Jahr zu Jahr gleich, und die Konten für realisierte Kursgewinne und -verluste (vorgeschlagen: SKR 03 2725 / 2325, SKR 04 4905 / 6905; die Abschreibung: 4880 / 6270 oder, in üblicher Höhe, 4886 / 6910)?
- **Darlehen an die Firma** (#1258): die Konten (Vorschlag: SKR 03 0730 / 2114 / 1665, SKR 04 3510 / 7316 / 3640; stattdessen nach Restlaufzeit oder 2117 / 7317?), Fremdüblichkeit und der schriftliche Darlehensvertrag (auch § 181 BGB, wenn der Darlehensgeber für die Firma unterschreibt), wie ein in Krypto ausgezahltes oder zurückgezahltes Darlehen behandelt wird, und was der Darlehensgeber erklären muss.

## Dein eigener Kontenplan

Unter _Einstellungen → Kontenplan_ liest die App den Kontenplan deines Buchhaltungsprogramms ein. Danach schlägt „Konto“ deine Konten mit deinen Bezeichnungen vor, statt der eingebauten SKR-03-Liste. Eine Nummer, die es in deinem Plan nicht gibt, wird markiert.

So kommst du an die Datei:

- **Ein Programm mit DATEV-Schnittstelle:** Exportiere dort die _Kontenbeschriftungen_. Das ist eine Datei, die mit `EXTF` beginnt (Datenkategorie 20). Auf Wunsch geht auch nur ein Kontenbereich. Diese CSV-Datei liest du ein. Die Menüs heißen je nach Programm anders.
- **Sonst:** jede CSV- oder Textdatei mit einer Spalte Kontonummern (4–8 Ziffern) und einer Spalte Bezeichnungen. Getrennt sind sie durch Semikolon, Komma oder Tab. UTF-8 und Windows-1252 werden beide gelesen.

Der Kontenplan bleibt verschlüsselt in deinen Büchern im Browser, wie jeder Datensatz. _Entfernen_ führt zurück zur SKR-03-Liste.

### Sachkonten aus dem Kontenplan

Beim Übernehmen des Kontenplans und bei jedem Öffnen der Einstellungen bekommt jedes Bank-, Börsen- oder Wallet-Konto ohne Sachkonto das Konto, das der Kontenplan dafür nennt. Das ist das Konto, dessen Bezeichnung die letzten vier Stellen der IBAN enthält. Sonst ist es das Konto, dessen Bezeichnung jedes Wort des Kontonamens enthält, etwa „1310 Kraken BTC“ für „Kraken BTC“. Kürzel und Name eines Assets gelten dabei als dasselbe Wort, „Kraken Bitcoin“ passt also auch.

Passt der eigene Name eines Bankkontos nicht („Main“, „Kontokorrent“), zählt der Name der Bank, sofern ein CAMT-Auszug oder Enable Banking ihn genannt hat.

Übernommen wird nur, was eindeutig ist: ein Konto des Plans für genau ein Konto der Bücher, das kein anderes schon nutzt. Die längeren Personenkonten (Debitoren, Kreditoren) bleiben außen vor.

Die Nummer steht sofort in den Büchern. Die Einstellungen markieren sie mit „Aus deinem Kontenplan übernommen“, und der Verlauf hält die Übernahme fest. Prüfe die Nummern, denn sie gehen in den Export.

Nennt der Plan eine Wallet anders als die Bücher, findet Belege sie über ihre Bestände. Ein Asset-Konto wird über Asset und Chain gesucht, wenn der Plan genau ein solches Konto hat. Daraus liest Belege, wie der Plan die Wallet nennt, und sucht ihre übrigen Assets unter diesem Namen.

Wo nichts übernommen wurde, bietet das Feld die freien Konten des Plans an, die mit Name und Bank des Kontos am meisten gemeinsam haben. Ein Klick trägt eines ein, „Speichern“ hält es fest.

### Eine neue Wallet

Das Formular schlägt ein Sachkonto für das eigene Asset der Chain vor: das Konto des Plans, das die Wallet oder ihre Chain nennt. Gibt es keins, ist es die nächste freie Nummer nach den Sachkonten deiner anderen Wallets, mit dem Hinweis, dass die Buchhaltung dieses Konto erst anlegen muss. Du kannst das Feld ändern oder leeren.

### Jedes Asset sein eigenes Sachkonto

Jedes Asset-Konto einer Wallet oder Börse hat ein eigenes Sachkonto. Fehlt eines, schlägt die Tabelle eins vor: das Konto des Plans, das Wallet (oder Börse) und Asset nennt, sonst die nächste freie Nummer. Stehen zwei verschiedene Assets auf einem Sachkonto, zeigt ein Hinweis über der Tabelle das an, mit einer Nummer für das Asset, das umziehen soll. Geändert wird erst, wenn du sie übernimmst und speicherst.

Der Export liest das Sachkonto, wenn er läuft. Noch nicht exportierte Monate folgen also der neuen Nummer. Monate, die schon beim Steuerberater sind, brauchen dort eine Umbuchung oder einen neuen Export (siehe `docs/crypto.de.md`).

Code: `app/src/lib/booking/chart.js`.
