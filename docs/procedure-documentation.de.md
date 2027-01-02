# Vorlage: Verfahrensdokumentation für ein kleines Unternehmen mit Belege

_English: [procedure-documentation.md](procedure-documentation.md)_

> **Das ist eine Vorlage, keine Steuer- und keine Rechtsberatung.** Kein Steuerberater hat sie geprüft. Ausgefüllt beschreibt sie dein Verfahren. Sie macht deine Bücher nicht von selbst ordnungsmäßig. Lass sie von deiner Steuerberatung ansehen. Was die GoBD verlangen und wo Belege Lücken hat, steht in [gobd.de.md](gobd.de.md).

## So benutzt du die Vorlage

1. Kopiere den Text ab „Verfahrensdokumentation“ in ein eigenes Dokument. **Lege das ausgefüllte Dokument nicht in ein öffentliches Repository.**
2. Fülle jede markierte Stelle aus:
   - `[AUSFÜLLEN: …]`: Das weißt nur du.
   - `[WÄHLEN: … / …]`: Lass stehen, was stimmt, und streiche den Rest.
3. Der Text ohne Markierung beschreibt, was Belege bei jedem tut (geprüft am Code von Version 0.83.1, 30.12.2026). Prüfe ihn, wenn du eine neuere Version benutzt.
4. Beschreibe, **was ihr wirklich tut**, nicht, was ihr gern tätet. Dokument und Praxis müssen übereinstimmen ([GoBD][gobd], Rz. 154).
5. Bei jeder Änderung: neue Fassung, Eintrag in der Änderungshistorie, alte Fassung aufheben.

Der Aufbau folgt den GoBD, Rz. 153 (allgemeine Beschreibung, Anwender-, technische System- und Betriebsdokumentation), dazu kommen das Interne Kontrollsystem (Rz. 102) und die Änderungshistorie (Rz. 154).

Beispiele in _kursiv_ sind erfunden, auch die Firma _Beispielwerkstatt GmbH_. Ersetze oder lösche sie.

---

## Verfahrensdokumentation

| Angabe                  | Inhalt                                                     |
| ----------------------- | ---------------------------------------------------------- |
| Unternehmen             | `[AUSFÜLLEN: Name, Rechtsform]` _(Beispielwerkstatt GmbH)_ |
| Anschrift               | `[AUSFÜLLEN]`                                              |
| Verantwortlich          | `[AUSFÜLLEN: Name, Funktion]`                              |
| Steuerberatung          | `[AUSFÜLLEN: Kanzlei, Ansprechperson]`                     |
| Fassung                 | `[AUSFÜLLEN: Nummer]` _(1.0)_                              |
| Gültig ab               | `[AUSFÜLLEN: Datum]`                                       |
| Geprüft und freigegeben | `[AUSFÜLLEN: Name, Datum]`                                 |

### 1. Allgemeine Beschreibung

#### 1.1 Das Unternehmen

- Tätigkeit: `[AUSFÜLLEN]` _(Reparatur und Verkauf von Werkzeug)_
- Geschäftsjahr: `[AUSFÜLLEN]` _(Kalenderjahr)_
- Gewinnermittlung: `[WÄHLEN: Bilanz / Einnahmen-Überschussrechnung]`
- Umsatzsteuer: `[WÄHLEN: Soll-Versteuerung / Ist-Versteuerung / Kleinunternehmer]`
- Zahl der Buchungen im Monat, ungefähr: `[AUSFÜLLEN]`

#### 1.2 Wofür Belege da ist und wofür nicht

Belege ist eine Vorbuchhaltung. Sie sammelt Zahlungen und Belege, ordnet sie einander zu, hält zu jeder Zahlung ein bestätigtes Konto fest und übergibt einen Monat als DATEV-Buchungsstapel mit den Belegdateien. Gebucht, festgeschrieben und abgeschlossen wird in der Finanzbuchhaltung.

| Aufgabe                              | System                                                                    |
| ------------------------------------ | ------------------------------------------------------------------------- |
| Zahlungen und Eingangsbelege sammeln | Belege                                                                    |
| Ausgangsrechnungen schreiben         | `[AUSFÜLLEN: Programm]`                                                   |
| Finanzbuchhaltung, Festschreibung    | `[AUSFÜLLEN: Programm]`, geführt von `[WÄHLEN: uns / der Steuerberatung]` |
| Kasse                                | `[WÄHLEN: keine Barvorgänge / AUSFÜLLEN: Kassenbuch, Verfahren]`          |
| Lohn                                 | `[AUSFÜLLEN: Programm oder Dienstleister / entfällt]`                     |
| Langfristige Ablage der Originale    | `[AUSFÜLLEN: System und Ort]`                                             |

Belege hat kein Kassenbuch. Barvorgänge laufen über das oben genannte Verfahren.

#### 1.3 Der Weg eines Belegs

```mermaid
flowchart LR
    A[Beleg kommt an] --> B[Belege: Datei und SHA-256]
    C[Zahlung auf dem Konto] --> D[Belege: Buchung]
    B --> E[Zuordnen]
    D --> E
    E --> F[Konto bestätigen]
    F --> G[Prüfliste und Export]
    G --> H[Finanzbuchhaltung: einlesen, prüfen, festschreiben]
    G --> I[Ablage des Export-ZIPs]
```

#### 1.4 Wer was macht

| Aufgabe                               | Person        | Vertretung    |
| ------------------------------------- | ------------- | ------------- |
| Belege hereinholen                    | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |
| Zuordnen und Konten bestätigen        | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |
| Monat prüfen und exportieren          | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |
| Einlesen und festschreiben            | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |
| Backup und Wiederherstellung prüfen   | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |
| Passkeys und Wiederherstellungswörter | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |

### 2. Anwenderdokumentation

Die Bedienung beschreiben die Dokumente von Belege. Sie gehören in der Fassung der eingesetzten Version zu dieser Dokumentation: [Funktionen](features.de.md), [Bankkonten](banking.de.md), [Abgleich](matching.de.md), [Export](export.de.md), [KI](ai.de.md), [Auslagen](outlays.de.md), [Reisen](travel.de.md), [Krypto](crypto.de.md). `[AUSFÜLLEN: Wo eine Kopie der Dokumente liegt]`

#### 2.1 Belege hereinholen

| Eingang                | So kommt er zu Belege                                  | Wann                               |
| ---------------------- | ------------------------------------------------------ | ---------------------------------- |
| E-Mail                 | `[WÄHLEN: Abruf des Belegpostfachs / Datei hochladen]` | `[AUSFÜLLEN]` _(jeden Arbeitstag)_ |
| Kundenportal, Download | `[AUSFÜLLEN]`                                          | `[AUSFÜLLEN]`                      |
| Papier                 | `[WÄHLEN: entfällt / Scan nach 2.2]`                   | `[AUSFÜLLEN]`                      |
| Dokumentenverwaltung   | `[WÄHLEN: entfällt / Abruf aus Paperless]`             | `[AUSFÜLLEN]`                      |

- Belege speichert die Datei, wie sie ankommt, und dazu ihren SHA-256-Wert. Dieselbe Datei kommt kein zweites Mal hinein.
- Eine XRechnung bleibt als XML. Bei ZUGFeRD bleiben das PDF und das eingebettete XML.
- Ist die E-Mail selbst der Beleg, bleibt sie als `.eml`. Eine Mail, die nur einen Anhang bringt, bewahrt Belege nicht auf. Mails mit weiterem Inhalt, der aufzubewahren ist, liegen hier: `[AUSFÜLLEN]`
- Eine Mail, deren Absender sich nicht prüfen lässt, wartet auf eine Bestätigung. Bestätigt wird nur nach Prüfung durch: `[AUSFÜLLEN]`
- Dateien über 15 MiB nimmt Belege nicht an. Sie liegen hier: `[AUSFÜLLEN]`

#### 2.2 Papier scannen

`[WÄHLEN: Es kommt kein Papier vor. / Es gilt diese Anweisung:]`

- Wer scannt: `[AUSFÜLLEN]`
- Wann: `[AUSFÜLLEN]` _(am Tag des Eingangs)_
- Was: `[AUSFÜLLEN]` _(alle Rechnungen und Quittungen, Vorder- und beschriebene Rückseiten)_
- Womit und in welcher Qualität: `[AUSFÜLLEN]`
- Kontrolle auf Lesbarkeit und Vollständigkeit durch: `[AUSFÜLLEN]`
- Fehler werden festgehalten in: `[AUSFÜLLEN]`
- Das Papier wird danach `[WÄHLEN: aufbewahrt in … / nach … vernichtet, außer: …]`

#### 2.3 Zahlungen hereinholen

| Konto                     | Weg                                                                 | Wann          |
| ------------------------- | ------------------------------------------------------------------- | ------------- |
| `[AUSFÜLLEN]` _(Konto A)_ | `[WÄHLEN: CAMT.053-Datei / Hibiscus / Enable Banking / Karten-CSV]` | `[AUSFÜLLEN]` |
| `[AUSFÜLLEN]` _(Konto B)_ | `[AUSFÜLLEN]`                                                       | `[AUSFÜLLEN]` |

- Jede Bankzeile wird eine eigene Buchung. Schon vorhandene Zeilen erkennt Belege und legt sie nicht doppelt an.
- Ändert die Bank eine Buchung nachträglich, markiert Belege sie. Das Konto muss dann neu bestätigt werden.
- **Belege bewahrt die Datei der Bank nicht auf.** Die Originale (CAMT, CSV, PDF-Auszüge) liegen hier: `[AUSFÜLLEN: Ort, wer, wann]`

#### 2.4 Zuordnen und Konto bestätigen

- Sichere Paare aus Zahlung und Beleg verknüpft Belege nach festen Regeln. Unsichere legt es als Rückfrage vor.
- Ein Konto ist ein Vorschlag, bis eine Person es bestätigt.
- KI: `[WÄHLEN: wird nicht benutzt / wird benutzt, Modell und Anbieter: …]`. Sie läuft nur auf Verlangen und schlägt nur vor.
- Fehlt ein Beleg, geschieht Folgendes: `[AUSFÜLLEN]` _(Beleg nachfordern; nur wenn es keinen geben kann, ein Eigenbeleg mit Begründung)_
- Rückfragen werden geklärt bis: `[AUSFÜLLEN]`

#### 2.5 Monat exportieren und übergeben

1. Alle Zahlungen und Belege des Monats sind da. Stichtag: `[AUSFÜLLEN]` _(der 10. des Folgemonats)_
2. Bestände in Belege mit den Auszügen der Bank vergleichen.
3. Prüfliste auf der Exportseite abarbeiten. Buchungen ohne bestätigtes Konto halten den Export auf. `[WÄHLEN: Das Sammelkonto für ungeklärte Buchungen ist aus. / Es ist an, Konto: … Geklärt wird bis: …]` Fehlende Belege sind nur ein Hinweis und werden so behandelt: `[AUSFÜLLEN]`
4. Export herunterladen. Das ZIP enthält den Buchungsstapel, die Belege, von Belege erzeugte Auszüge und eine Übersicht. Jeder Beleg trägt eine Nummer `JJJJ-MM-NNN`.
5. ZIP unverändert ablegen: `[AUSFÜLLEN: Ort]`
6. Übergabe an die Finanzbuchhaltung bis: `[AUSFÜLLEN]` _(Ende des Folgemonats)_, auf diesem Weg: `[AUSFÜLLEN]`
7. Einlesen, prüfen und dort festschreiben: `[AUSFÜLLEN: wer, bis wann]`

#### 2.6 Korrekturen nach dem Export

Belege sperrt einen exportierten Monat nicht. Deshalb gilt:

- Nach dem Export ändert niemand mehr eine Buchung des Monats, außer nach dieser Regel: `[AUSFÜLLEN]` _(nur mit Notiz und nach Rücksprache mit der Buchhaltung)_
- Die Exportseite zeigt, was seit dem letzten Export abweicht. Sie wird geprüft: `[AUSFÜLLEN]` _(vor jedem neuen Export, für alle Monate des Jahres)_
- **Stapel noch nicht festgeschrieben:** den alten Stapel in der Finanzbuchhaltung löschen, neu exportieren, neu einlesen. Beide ZIPs bleiben liegen.
- **Stapel festgeschrieben:** Die Korrektur wird in der Finanzbuchhaltung gebucht, mit Verweis auf die ursprüngliche Buchung. Belege schreibt dafür keine Zeilen.
- Kommt eine Buchung oder ein Beleg nachträglich für einen festgeschriebenen Monat: `[AUSFÜLLEN: mit der Steuerberatung festlegen]`

### 3. Technische Systemdokumentation

#### 3.1 Aufbau

- Belege ist eine Web-App. Sie läuft im Browser. Die Bücher liegen im Speicher des Browsers auf jedem zugelassenen Gerät. Le Space hat keine Kopie der Bücher.
- Übersicht und Schaubilder: [architecture.de.md](architecture.de.md). Quellcode: [github.com/Le-Space/belege](https://github.com/Le-Space/belege).
- Bridge, das Programm, das Bank und Postfach abruft: `[WÄHLEN: keine / auf dem Rechner … / gehostet bei …]`

| Gerät                     | Betriebssystem, Browser | Wer benutzt es | Bücher darauf |
| ------------------------- | ----------------------- | -------------- | ------------- |
| `[AUSFÜLLEN]` _(Büro-PC)_ | `[AUSFÜLLEN]`           | `[AUSFÜLLEN]`  | `[AUSFÜLLEN]` |
| `[AUSFÜLLEN]`             | `[AUSFÜLLEN]`           | `[AUSFÜLLEN]`  | `[AUSFÜLLEN]` |

#### 3.2 Programmversion

- Die Version steht in der Fußzeile der App. Jede Version hat eine [Release-Seite](https://github.com/Le-Space/belege/releases) mit der IPFS-CID, einem Fingerabdruck ihrer Dateien. So lässt sie sich prüfen: [verify.de.md](verify.de.md).
- Eine neue Version wartet, bis jemand „Neu laden“ drückt.
- Eingesetzte Versionen: siehe Tabelle 6.2.

#### 3.3 Daten und Verschlüsselung

- Bücher bestehen aus Sammlungen: Zahlungen, Belege, Partner, Konten, Einstellungen, Zuordnungen, Rückfragen, Verlauf, Reisen.
- Jeder Datensatz trägt eine Kennung, den Zeitpunkt der Anlage und der letzten Änderung und die Identität, die ihn schrieb. Alle Geräte des Inhabers schreiben unter einer gemeinsamen Identität, jedes Mitglied unter seiner eigenen. Die Zeiten kommen von der Uhr des Geräts.
- Datensätze und Belegdateien sind verschlüsselt. Die Schlüssel öffnet ein Passkey der Bücher, ersatzweise die 24 Wiederherstellungswörter ([keys.de.md](keys.de.md)).

#### 3.4 Änderungen und Löschungen

- Eine Änderung hängt eine neue Fassung an ein signiertes, per Hash verkettetes Log an. Frühere Fassungen bleiben darin. Eine Löschung ist eine Markierung.
- Die App zeigt nur die neueste Fassung. Eine Ansicht früherer Fassungen gibt es nicht.
- Haben zwei Geräte dieselbe Zahlung, denselben Beleg oder dieselbe Zuordnung gleichzeitig geändert, zeigt die App beide Fassungen, und eine Person wählt. Die Wahl ist eine neue Fassung und steht im Verlauf.
- Der Verlauf nennt Abrufe, Importe, Entscheidungen und Exporte. Er enthält nicht jede Änderung.
- Ein Umzug der Bücher und „Neue Schlüssel für die Bücher“ übernehmen nur die neueste Fassung jedes Datensatzes. Vorher wird ein volles Backup gemacht und aufbewahrt: `[AUSFÜLLEN: Ort]`

#### 3.5 Schnittstellen

| Von               | Nach              | Format                                               | Benutzt               |
| ----------------- | ----------------- | ---------------------------------------------------- | --------------------- |
| Bank              | Belege            | CAMT.053, Karten-CSV, Hibiscus oder Enable Banking   | `[WÄHLEN: ja / nein]` |
| Belegpostfach     | Belege            | IMAP, nur lesend                                     | `[WÄHLEN: ja / nein]` |
| Rechnungsprogramm | Belege            | `[AUSFÜLLEN]`                                        | `[WÄHLEN: ja / nein]` |
| Belege            | Finanzbuchhaltung | ZIP mit DATEV-Buchungsstapel (EXTF, CSV) und Belegen | ja                    |
| Belege            | Sprachmodell      | Text des Belegs oder der Buchung                     | `[WÄHLEN: ja / nein]` |
| Belege            | Backup            | versiegelte Datei                                    | siehe 4.2             |

#### 3.6 Einstellungen, die das Ergebnis bestimmen

| Einstellung                                                | Wert          | Gültig ab     |
| ---------------------------------------------------------- | ------------- | ------------- |
| Kontenrahmen                                               | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |
| Sachkonten der Bankkonten                                  | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |
| Rechnung und Zahlung als zwei Buchungen                    | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |
| Sammelkonto für ungeklärte Buchungen                       | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |
| Kursquelle und Bewertungsmethode für Krypto, falls benutzt | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |

Belege hält bei jedem Export die verwendeten Einstellungen fest. Eine Ansicht früherer Einstellungen gibt es nicht. Deshalb steht jede Änderung auch hier.

### 4. Betriebsdokumentation

#### 4.1 Zugang

- Die Bücher öffnen sich mit einem Passkey. Ein Passwort gibt es nicht.
- Passkeys: `[AUSFÜLLEN: wie viele, wo, wer]` _(einer am Büro-PC, ein Sicherheitsschlüssel im Tresor)_
- Wiederherstellungswörter: `[AUSFÜLLEN: angelegt am, Aufbewahrungsort]`. **Die Wörter selbst stehen niemals in diesem Dokument.**
- Mitglieder der Bücher: siehe 5.1.
- Wenn jemand ausscheidet: Mitglied herausnehmen und den Büchern neue Schlüssel geben (vorher 3.4 beachten). Zuständig: `[AUSFÜLLEN]`

#### 4.2 Datensicherung

| Sicherung                                    | Ort           | Wie oft       | Kontrolle durch |
| -------------------------------------------- | ------------- | ------------- | --------------- |
| `[WÄHLEN: Aleph Cloud / Datei / Ordner]`     | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` | `[AUSFÜLLEN]`   |
| `[AUSFÜLLEN: zweite, unabhängige Sicherung]` | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` | `[AUSFÜLLEN]`   |

- Ein Backup enthält die Datenbanken der Bücher samt ihren Logs und die Belegdateien, versiegelt ([backup.de.md](backup.de.md)).
- Bei Aleph Cloud bleibt es nur, solange Credits da sind. Guthaben prüft: `[AUSFÜLLEN]`
- Die Sicherung in einen Ordner läuft nur, solange Belege offen ist. Der Ordner behält nur die neuesten Ketten.
- Wiederherstellung auf einem leeren Gerät geübt: `[AUSFÜLLEN: wie oft, zuletzt am, Ergebnis]`

#### 4.3 Aufbewahrung

| Unterlage                                         | Ort           | Frist                          |
| ------------------------------------------------- | ------------- | ------------------------------ |
| Buchungsbelege                                    | `[AUSFÜLLEN]` | 8 Jahre                        |
| Kontoauszüge und Dateien der Bank                 | `[AUSFÜLLEN]` | `[AUSFÜLLEN: 8 oder 10 Jahre]` |
| Export-ZIPs                                       | `[AUSFÜLLEN]` | `[AUSFÜLLEN: 8 oder 10 Jahre]` |
| Bücher in Belege, mit einem Gerät, das sie öffnet | `[AUSFÜLLEN]` | `[AUSFÜLLEN: 8 oder 10 Jahre]` |
| Bücher und Festschreibung der Finanzbuchhaltung   | `[AUSFÜLLEN]` | 10 Jahre                       |
| Diese Dokumentation, alle Fassungen               | `[AUSFÜLLEN]` | 10 Jahre                       |

Die Fristen beginnen mit dem Schluss des Kalenderjahres und können länger laufen ([§ 147 Abs. 3 und 4 AO][ao147]). Vor jedem Löschen fragen: `[AUSFÜLLEN]`

Ort der Daten: Die Bücher liegen lesbar auf den Geräten aus 3.1, in: `[AUSFÜLLEN: Land]`. Backups liegen: `[AUSFÜLLEN: Ort; bei Aleph Cloud nicht festlegbar, versiegelt; Einschätzung der Steuerberatung vom …]`

#### 4.4 Störungen und Wechsel

- Gerät verloren oder defekt: Bücher aus Backup oder von einem zweiten Gerät holen. Zuständig: `[AUSFÜLLEN]`
- Belege nicht verfügbar: Belege und Auszüge sammeln in `[AUSFÜLLEN]`, später nachholen.
- Wechsel zu einem anderen Programm: vorher alle Monate exportieren, volles Backup machen, ein Gerät mit den Büchern behalten bis `[AUSFÜLLEN: mit der Steuerberatung festlegen]`.

#### 4.5 Prüfung durch das Finanzamt

- Ansprechperson: `[AUSFÜLLEN]`
- Zuerst die Finanzbuchhaltung: `[AUSFÜLLEN: wer gibt welchen Zugriff]`
- Aus Belege: die Export-ZIPs der Monate mit Buchungsstapel, Übersicht und Belegen. Einsicht am Gerät: `[AUSFÜLLEN: welches Gerät, wer entsperrt]`
- Belege hat keinen eigenen Export für Prüfer und keinen Lesezugang, der auf einen Zeitraum beschränkt ist. Wer als _Liest mit_ aufgenommen wird, sieht die ganzen Bücher.

### 5. Internes Kontrollsystem

#### 5.1 Berechtigungen

| Person        | Rolle in Belege                      | Zugang zur Bridge     | Seit          | Bis           |
| ------------- | ------------------------------------ | --------------------- | ------------- | ------------- |
| `[AUSFÜLLEN]` | Inhaber                              | ja                    | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |
| `[AUSFÜLLEN]` | `[WÄHLEN: Schreibt mit / Liest mit]` | `[WÄHLEN: ja / nein]` | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |

Wer _Schreibt mit_ hat, darf alles in den Büchern ändern. Eine Freigabe zu zweit erzwingt Belege nicht. Wir lösen das so: `[AUSFÜLLEN]` _(Wer die Konten bestätigt, prüft nicht selbst den Export. Zu zweit im Betrieb: Die Steuerberatung prüft stichprobenweise.)_

#### 5.2 Kontrollen

| Kontrolle                                                    | Was Belege dazu tut                                                       | Wie oft                     | Wer           | Nachweis      |
| ------------------------------------------------------------ | ------------------------------------------------------------------------- | --------------------------- | ------------- | ------------- |
| Alle Konten abgerufen, Bestände stimmen mit der Bank überein | zeigt errechnete Bestände im Auszug; mit der Bank vergleicht es sie nicht | `[AUSFÜLLEN]` _(monatlich)_ | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |
| Zahlungen ohne Beleg geklärt                                 | listet sie auf                                                            | `[AUSFÜLLEN]`               | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |
| Belege ohne Zahlung geklärt                                  | listet offene Rechnungen auf                                              | `[AUSFÜLLEN]`               | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |
| Doppelte Belege                                              | weist dieselbe Datei ab                                                   | `[AUSFÜLLEN]`               | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |
| Konten und Steuerschlüssel, Stichprobe                       | hält die Bestätigung fest                                                 | `[AUSFÜLLEN]`               | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |
| Automatische Zuordnungen, Stichprobe                         | nennt in der Übersicht, wie zugeordnet wurde                              | `[AUSFÜLLEN]`               | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |
| Exportierte Monate unverändert                               | zeigt Abweichungen zum letzten Export                                     | `[AUSFÜLLEN]`               | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |
| Stapel eingelesen und festgeschrieben                        | nichts, das geschieht in der Finanzbuchhaltung                            | `[AUSFÜLLEN]`               | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |
| Uhr der Geräte richtig gestellt                              | nichts                                                                    | `[AUSFÜLLEN]`               | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |
| Backup vorhanden, Wiederherstellung geübt                    | erinnert an ein altes Backup                                              | `[AUSFÜLLEN]`               | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |
| Berechtigungen und Passkeys noch richtig                     | zeigt Mitglieder und Passkeys                                             | `[AUSFÜLLEN]` _(jährlich)_  | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |

#### 5.3 Kontrollprotokoll

| Datum         | Kontrolle     | Ergebnis      | Maßnahme      | Name          |
| ------------- | ------------- | ------------- | ------------- | ------------- |
| `[AUSFÜLLEN]` | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |

### 6. Änderungshistorie

#### 6.1 Fassungen dieser Dokumentation

| Fassung               | Gültig ab     | Was sich änderte und warum      | Name          | Alte Fassung liegt |
| --------------------- | ------------- | ------------------------------- | ------------- | ------------------ |
| `[AUSFÜLLEN]` _(1.0)_ | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` _(Erste Fassung)_ | `[AUSFÜLLEN]` | `[AUSFÜLLEN]`      |

#### 6.2 Eingesetzte Versionen

| Programm                         | Version       | CID (Belege)  | Von           | Bis           |
| -------------------------------- | ------------- | ------------- | ------------- | ------------- |
| Belege                           | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |
| Bridge, falls benutzt            | `[AUSFÜLLEN]` | –             | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |
| `[AUSFÜLLEN: Finanzbuchhaltung]` | `[AUSFÜLLEN]` | –             | `[AUSFÜLLEN]` | `[AUSFÜLLEN]` |

[gobd]: https://ao.bundesfinanzministerium.de/ao/2026/Anhaenge/BMF-Schreiben-und-gleichlautende-Laendererlasse/Anhang-33/anhang-33.html
[ao147]: https://www.gesetze-im-internet.de/ao_1977/__147.html
