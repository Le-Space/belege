# Die GoBD und Belege

_English: [gobd.md](gobd.md)_

Die GoBD sagen, was das Finanzamt von elektronischen Büchern, Aufzeichnungen und Belegen erwartet. Diese Seite sagt, was davon Belege heute tut, was es nicht tut und was beim Unternehmen bleibt.

> **Das ist keine Steuer- und keine Rechtsberatung.** Kein Steuerberater hat diese Seite geprüft. Wir haben die verlinkten Quellen selbst gelesen und die Aussagen über Belege am Code geprüft (Stand 30.12.2026, Version 0.83.1). Was für dein Unternehmen gilt, klärst du mit deiner Steuerberatung.

## Kurz

- **Belege hat kein Testat und verspricht keine Konformität.** Ob Bücher ordnungsmäßig sind, hängt immer auch davon ab, wie ein Unternehmen arbeitet. Die Finanzverwaltung vergibt selbst keine Positivtestate, und Testate Dritter binden sie nicht ([GoBD][gobd], Rz. 179–181).
- **Belege ist keine Finanzbuchhaltung.** Es sammelt Zahlungen und Belege, ordnet sie zu und übergibt einen Monat an deine Buchhaltung. Dort wird gebucht und festgeschrieben.
- **Belege sperrt keinen Monat.** Du kannst einen Datensatz auch nach dem Export ändern. Belege hält fest, was exportiert wurde, und zeigt Abweichungen. Verhindern tut es sie nicht.
- **Belege ist kein Archiv.** Bewahre Belege, Kontoauszüge und jedes Export-ZIP zusätzlich an einem anderen Ort auf.
- **Du brauchst eine Verfahrensdokumentation.** Eine [Vorlage](procedure-documentation.de.md) liegt bei.

## Woher die Regeln kommen

„GoBD“ steht für die „Grundsätze zur ordnungsmäßigen Führung und Aufbewahrung von Büchern, Aufzeichnungen und Unterlagen in elektronischer Form sowie zum Datenzugriff“. Das ist ein Schreiben des Bundesfinanzministeriums vom 28.11.2019, geändert am 11.03.2024 und am [14.07.2025][aenderung]. Die Randziffern (Rz.) auf dieser Seite meinen die [Fassung im AO-Handbuch 2026][gobd].

Die GoBD legen Gesetze aus, vor allem:

| Gesetz                                                   | Was darin steht                                                                                                                                |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| [§ 145 AO][ao145]                                        | Ein sachverständiger Dritter muss sich in angemessener Zeit einen Überblick verschaffen können                                                 |
| [§ 146 AO][ao146]                                        | Einzeln, vollständig, richtig, zeitgerecht und geordnet aufzeichnen; der ursprüngliche Inhalt bleibt feststellbar; wo die Bücher liegen dürfen |
| [§ 147 AO][ao147]                                        | Was wie lange aufzubewahren ist, und wie das Finanzamt auf die Daten zugreift                                                                  |
| [§ 158][ao158] und [§ 162 AO][ao162]                     | Was bei Mängeln droht: Die Bücher können ihre Beweiskraft verlieren, und das Finanzamt kann schätzen                                           |
| [§ 238][hgb238], [§ 239][hgb239] und [§ 257 HGB][hgb257] | Dieselben Grundsätze für Kaufleute                                                                                                             |
| [§ 14][ustg14] und [§ 14b UStG][ustg14b]                 | Rechnungen: Echtheit, Unversehrtheit, Lesbarkeit und Aufbewahrung                                                                              |

Die GoBD schreiben keine Technik vor (Rz. 10). Vorsysteme und Dienste in der Cloud gehören dazu (Rz. 20). Verantwortlich ist allein das Unternehmen, auch wenn es Aufgaben auslagert (Rz. 21). Bei Kleinunternehmen mit Einnahmen-Überschussrechnung ist auch die Größe zu berücksichtigen (Rz. 15).

### Wie lange aufbewahren

| Was                                                                                   | Wie lange |
| ------------------------------------------------------------------------------------- | --------- |
| Bücher, Aufzeichnungen, Jahresabschlüsse, Arbeitsanweisungen, Verfahrensdokumentation | 10 Jahre  |
| Buchungsbelege, darunter Rechnungen                                                   | 8 Jahre   |
| Empfangene und abgesandte Handels- und Geschäftsbriefe, sonstige Unterlagen           | 6 Jahre   |

Die Frist beginnt mit dem Schluss des Kalenderjahres. Sie läuft nicht ab, solange die Unterlagen für eine Steuer von Bedeutung sind, deren Festsetzungsfrist noch läuft ([§ 147 Abs. 3 und 4 AO][ao147]). Die 8 Jahre gelten auch für ältere Belege, deren Frist am 01.01.2025 noch nicht abgelaufen war ([Art. 97 § 19a EGAO][egao]). Für Banken, Versicherungen und Wertpapierinstitute bleibt es nach derselben Vorschrift bei den alten Fristen.

## Was die GoBD verlangen und was Belege tut

„Teilweise“ heißt: Belege hilft, aber es bleibt eine Lücke. Unter der Tabelle steht, welche.

| Anforderung                                     | GoBD (Rz.)     | Belege heute                                                                                                                   | Stand     |
| ----------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------- |
| Von der Buchung zum Beleg und zurück            | 30–35, 71–73   | Zahlung und Beleg sind verknüpft. Der Export gibt jedem Beleg eine Nummer (`JJJJ-MM-NNN`), die bei einem zweiten Export bleibt | teilweise |
| Vollständig, jeder Vorfall einzeln              | 36–43          | Jede Bankzeile ist ein eigener Datensatz. Fehlt ein Beleg, zeigt Belege das                                                    | teilweise |
| Zeitgerecht                                     | 45–52, 87      | Belege kann laufend abrufen und hält fest, wann ein Datensatz entstand                                                         | bei dir   |
| Belege im Empfangsformat                        | 119, 131       | Die Belegdatei bleibt, wie sie kam, mit SHA-256. Bei E-Rechnungen bleibt das XML                                               | ja        |
| Kontoauszüge aufbewahren                        | 76, 131        | Belege übernimmt die Buchungen, **bewahrt die Datei der Bank aber nicht auf**                                                  | nein      |
| Änderungen erkennbar, alter Inhalt feststellbar | 58–60, 107–111 | Jede Fassung bleibt im Log der Bücher. Die App **zeigt frühere Fassungen nicht an**                                            | teilweise |
| Festschreibung                                  | 85, 110        | Gibt es in Belege nicht. Das Kennzeichen im DATEV-Export bleibt 0                                                              | nein      |
| Korrekturen verweisen auf die alte Buchung      | 64             | Ein neuer Export ist immer der ganze Stapel. Stornozeilen schreibt Belege nicht                                                | nein      |
| Einstellungen und Stammdaten mit Historie       | 89, 111        | Alte Werte bleiben im Log. Ein Export hält seine Einstellungen fest. Eine Ansicht der Historie fehlt                           | teilweise |
| Internes Kontrollsystem                         | 100–102        | Bestätigung je Konto, Prüfliste vor dem Export, Rollen _Schreibt mit_ und _Liest mit_, Verlauf                                 | teilweise |
| Daten sichern                                   | 103–106        | Versiegelte Backups bei Aleph Cloud und als Datei auf deiner Platte, Abgleich mit eigenen Geräten                              | bei dir   |
| Verschlüsselte Unterlagen lesbar halten         | 134            | Mit einem Passkey der Bücher oder den 24 Wörtern. Sind alle weg, ist alles unlesbar                                            | bei dir   |
| Systemwechsel ohne Verlust                      | 142–144        | Umzug und neue Schlüssel nehmen **nur die neueste Fassung** jedes Datensatzes mit                                              | teilweise |
| Datenzugriff bei einer Prüfung                  | 158–178        | Monatspakete als ZIP und ein Mitglied, das nur liest. Kein Prüfer-Export für einen Zeitraum                                    | teilweise |
| Verfahrensdokumentation                         | 150–155        | Eine [Vorlage](procedure-documentation.de.md) und diese Dokumente                                                              | bei dir   |

### Änderungen: was nachvollziehbar ist und was nicht

- **Das Log.** Jede Sammlung der Bücher ist ein Log, in dem jeder Eintrag signiert ist und per Hash auf frühere verweist. Eine Änderung hängt eine neue Fassung an, die alte bleibt. Gelöscht wird nur als Markierung.
- **Was die App zeigt.** Nur die neueste Fassung. Es gibt keine Ansicht, die sagt, was vorher dort stand. Wer das wissen will, muss heute das Log technisch auslesen. Eine Ausnahme: Haben zwei Geräte denselben Datensatz gleichzeitig geändert, zeigt Belege beide Fassungen und lässt dich wählen ([mehr dazu](architecture.de.md#welche-fassung-gilt)).
- **Der Verlauf** (das Uhr-Symbol oben) nennt Abrufe, Importe, Zuordnungen, bestätigte Konten, Exporte und mehr, bei Mitgliedern mit Namen. **Er ist nicht lückenlos:** Ein von Hand berichtigter Rechnungsbetrag steht nur am Beleg selbst, geänderte Angaben einer Reise gar nicht. Bei einem bestätigten Konto steht das neue Konto da, nicht das alte.
- **Die Zeiten kommen von der Uhr des Geräts.** Eine unabhängige Stelle bestätigt sie nicht.
- **Wer die Schlüssel der Bücher hat,** kann die Bücher dieses Browsers löschen oder neue anlegen. Das Log schützt also nicht vor dem Inhaber selbst.

### Der Export: festgehalten, nicht gesperrt

Jeder Export schreibt einen Eintrag in den Verlauf: mit SHA-256 der Datei, den Einstellungen und den Werten jeder Zeile. Ohne diesen Eintrag gibt es keine Datei. Ein späterer Export ersetzt ihn nicht. Hat sich ein Monat seitdem geändert, zeigt die Exportseite neue, entfallene und geänderte Zeilen ([export.de.md](export.de.md#ein-monat-wird-erneut-exportiert-was-exportiert-wurde-bleibt-festgehalten-1238)).

Eine Sperre ist das nicht. Festgeschrieben wird in deiner Buchhaltung. Eine Sperre je Monat ist geplant ([#859](https://github.com/Le-Space/belege/issues/859)), gebaut ist sie nicht.

### Originale

- **Belege:** Die Datei bleibt byte-genau, wie sie ankam. Bei einer XRechnung ist das XML die Datei. Bei ZUGFeRD bewahrt Belege das PDF und das eingebettete XML auf. Für E-Rechnungen genügt es in der Regel, den strukturierten Teil aufzubewahren (Rz. 119 und 131, [BMF-Schreiben vom 15.10.2025][erechnung], Rn. 60).
- **E-Mails:** Ist die Mail selbst der Beleg, bleibt sie als `.eml`. Bei manchen älteren Belegen liegt nur ein Auszug vor, bis die Mail neu geholt wird. Eine Mail, die nur einen Anhang bringt, bewahrt Belege nicht auf. Das ist nur dann unschädlich, wenn in ihr sonst nichts Aufbewahrungspflichtiges steht (Rz. 121).
- **Kontoauszüge:** Aus einer CAMT-Datei, einer Karten-CSV oder einem Abruf übernimmt Belege die Buchungen, aber nicht die Datei. Der Auszug im Export-ZIP ist von Belege erzeugt, nicht von der Bank. **Speichere die Dateien und Auszüge der Bank selbst.**
- **Papier:** Belege prüft nicht, ob ein Scan vollständig und lesbar ist. Bevor du Papier wegwirfst, brauchst du ein beschriebenes Verfahren (Rz. 136 und 139–141).

### Wo die Bücher liegen

Bücher sind grundsätzlich in Deutschland zu führen und aufzubewahren. Elektronische Bücher dürfen unter Bedingungen in einem anderen EU-Staat liegen, in einem Drittstaat nur mit Bewilligung ([§ 146 Abs. 2 bis 2b AO][ao146]). Für elektronisch aufbewahrte Rechnungen gibt es eigene Regeln, samt Mitteilung an das Finanzamt ([§ 14b Abs. 2 und 5 UStG][ustg14b]).

Die Bücher liegen lesbar nur auf deinen Geräten und denen deiner Mitglieder. Ein Backup bei Aleph Cloud ist eine versiegelte Kopie. Sie kann auf Knoten in aller Welt liegen, und den Ort kannst du nicht wählen ([#459](https://github.com/Le-Space/belege/issues/459)). Wie so eine Kopie steuerlich einzuordnen ist, haben wir nirgends beantwortet gefunden. **Kläre das mit deiner Steuerberatung.** Willst du das vermeiden, nimm das [kostenlose Backup](backup.de.md#kostenloses-backup-als-datei-oder-in-einen-ordner) auf eine eigene Platte.

### Ein Backup ist kein Archiv

- Aleph Cloud behält ein Backup nur, solange die Credits reichen.
- Ältere Ketten kannst du endgültig löschen. Der Ordner auf der Platte behält von selbst nur die neuesten Ketten.
- Kein Backup kennt eine Aufbewahrungsfrist.
- Ohne Passkey und ohne Wiederherstellungswörter öffnet niemand ein Backup, auch Le Space nicht ([keys.de.md](keys.de.md)).

### KI

Ein Sprachmodell läuft nur, wenn du es verlangst. Es schlägt vor, du bestätigst. Im Verlauf stehen Modell und Verbrauch ([ai.de.md](ai.de.md)). Sichere Paare aus Zahlung und Beleg verknüpft Belege selbst, nach festen Regeln und ohne KI.

## Was bei dir bleibt

1. **Eine Verfahrensdokumentation** schreiben, aktuell halten und alte Fassungen aufheben (Rz. 150–155). Fehlt sie, ist das kein schwerer Mangel, solange die Bücher trotzdem nachvollziehbar sind (Rz. 155). Darauf verlassen solltest du dich nicht.
2. **Zeitgerecht arbeiten.** Unbare Vorfälle innerhalb von zehn Tagen festzuhalten, gilt als unbedenklich; bare gehören täglich erfasst (Rz. 47 und 48). Ein Kassenbuch hat Belege nicht.
3. **Zügig an die Buchhaltung übergeben.** Das Journal des Hauptsystems bis zum Ende des Folgemonats zu füllen, ist nur unter Bedingungen nicht zu beanstanden: Das Vorsystem muss die Aufzeichnung schon leisten, und die Einzeldaten bleiben aufbewahrt (Rz. 87). Ob Belege dafür genügt, klärst du mit deiner Steuerberatung.
4. **Festschreiben** in deiner Buchhaltung, und danach dort korrigieren.
5. **Originale der Bank, Papier und Export-ZIPs** außerhalb von Belege aufbewahren.
6. **Sichern und die Wiederherstellung üben.** Zwei Passkeys, die Wörter auf Papier, zwei Backups an verschiedenen Orten.
7. **Kontrollieren und das festhalten** (Rz. 100): wer was darf, wer was wann geprüft hat. Eine Trennung nach Aufgaben oder eine Freigabe zu zweit erzwingt Belege nicht.
8. **Vor einem Umzug, vor neuen Schlüsseln und vor „Alles in diesem Browser löschen“** ein volles Backup machen und samt einem Passkey dafür aufheben. Nur dort bleiben die früheren Fassungen.
9. **Lesbar halten.** Bei einer Prüfung musst du die Daten lesbar machen und dem Finanzamt Zugriff geben ([§ 147 Abs. 5 und 6 AO][ao147]). Halte dafür ein Gerät bereit, das die Bücher öffnet.

## Mit der Steuerberatung klären

- Ist Belege bei dir ein Vorsystem mit eigener Aufzeichnungspflicht, oder zählt erst deine Buchhaltung?
- Genügt das Log mit allen Fassungen, wenn die App sie nicht anzeigt?
- Welche Daten der Bank musst du aufheben, wenn Belege direkt bei der Bank abruft?
- Wie ist ein versiegeltes Backup außerhalb der EU einzuordnen?
- Was gehört in deine Verfahrensdokumentation, und wer prüft sie?

## Mehr dazu

- [Vorlage für die Verfahrensdokumentation](procedure-documentation.de.md)
- [Export](export.de.md), [Backup](backup.de.md), [Schlüssel](keys.de.md), [wogegen Belege schützt](threat-model.de.md)
- Die Analyse und die geplanten Stufen: [#859](https://github.com/Le-Space/belege/issues/859), der rechtliche Rahmen: [#63](https://github.com/Le-Space/belege/issues/63)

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
