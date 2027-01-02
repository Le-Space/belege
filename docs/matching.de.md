# Abgleich: Geschäftsjahre, Erstattungen, Lieferantenkonten

Wie Belege entscheidet, was über eine Zahlung und einen Beleg hinaus zusammengehört. Alle Funktionen: [features.de.md](features.de.md). [English](matching.md).

## Ein Jahr nach dem anderen

Der Schalter über jeder Seite (_Jahr_) zeigt ein Geschäftsjahr: seine Zahlungen, seine Rückfragen und die in ihm bezahlten Belege. Ein Beleg, der im Jahr bezahlt wurde, zählt dort, auch wenn er älter ist (eine Rechnung aus dem Dezember, bezahlt im Januar, markiert als _Beleg aus 2025_). Ein unbezahlter Beleg zählt in seinem eigenen Jahr und außerdem in einem Jahr, dessen Zahlung ihm angeboten wird. Der Abgleich selbst schaut über die Jahre hinweg. Ohne Wahl zeigt der Schalter das neueste Jahr mit einer Zahlung. Das Geschäftsjahr beginnt in dem Monat, der unter DATEV eingestellt ist ([`app/src/lib/year/year.js`](../app/src/lib/year/year.js)).

## Erstattungen

Eine Belastung und ihre Erstattung werden gepaart, wenn all das gilt:

- dieselbe Gegenseite, und die Erstattung nennt sie;
- ein Erstattungswort (_Rückerstattung, Gutschrift, Storno, Refund_, …);
- innerhalb von 120 Tagen;
- auf irgendeinem Konto, dieselbe Karte eingeschlossen;
- jede Seite hat nur die andere.

Eine volle Erstattung braucht auf keiner Seite einen Beleg; nach einer Teilerstattung braucht die Belastung weiter ihren. _Als Erstattung verknüpfen …_ in der Zahlung verknüpft ein Paar von Hand, _Keine Erstattung_ hält eines auseinander ([`app/src/lib/matching/refunds.js`](../app/src/lib/matching/refunds.js)).

## Umbuchungen zwischen eigenen Konten (#29)

Geld, das zwischen zwei eigenen Konten wandert, braucht keinen Beleg (SKR 03 1360, Geldtransit). Belege erkennt es an der eigenen IBAN auf der anderen Seite oder an der **Gegenbuchung**: derselbe Betrag in die andere Richtung auf einem anderen eigenen Konto innerhalb von vier Tagen, mit einem Zeichen außer dem Betrag – die eigene Firma als Gegenpartei, ein Umbuchungswort im Zweck (_Umbuchung, Übertrag, Transfer, Top-up, Einzahlung_ …) oder die andere Seite nennt dieses Konto. Die Erstattung eines Händlers auf ein anderes Konto hat kein solches Zeichen und gilt nicht als Umbuchung. Zwei gleiche Umbuchungen in jede Richtung werden nach Zweck, dann Datum auseinandergehalten, wenn beide Seiten einander wählen ([`classify.js`](../app/src/lib/matching/classify.js), [`twins.js`](../app/src/lib/matching/twins.js)).

Wo das nicht reicht, fragt Belege, statt zu raten:

- **Mehrere Gegenbuchungen passen**, und nichts unterscheidet sie: Die Rückfrage _Umbuchung: Welche Buchung ist die Gegenbuchung?_ zeigt sie. _Das ist die Gegenbuchung_ verknüpft das Paar (wie _Als Gegenbuchung verknüpfen_); eine so verknüpfte Buchung ist für keine andere mehr Kandidat. _Keine davon_ hält die Paare auseinander, und die Buchung braucht einen Beleg wie jede andere. Auch der eigene Firmenname deckt eine solche Buchung nicht ab.
- **Nur eine Seite ist in den Büchern**: die eigene Firma als Gegenpartei oder _Umbuchung_ (_Übertrag, eigenes Konto_) im Zweck, und auf keinem Konto eine Gegenbuchung – der Kontoauszug des anderen Kontos ist noch nicht importiert. Die Rückfrage heißt _Umbuchung vermutet – Gegenkonto nicht importiert_. Die Zahlung gilt **nicht stillschweigend als erledigt**: erst wenn jemand _Ja, Umbuchung_ antwortet (kein Beleg, 1360, das um diesen Betrag offen bleibt, bis die andere Seite gebucht ist), oder wenn die andere Seite kommt – dann verknüpft die Gegenbuchung sie, und die Rückfrage erledigt sich. _Keine Umbuchung_ macht daraus eine Zahlung, die einen Beleg braucht. „Transfer“, „Top-up“ oder „Einzahlung“ allein, ohne Gegenbuchung, sind kein Grund zu fragen: Das ist genauso oft eine Aufladung bei einem Anbieter oder die Zahlung eines Kunden.

Beide Rückfragen warten die Karenztage ab wie ein fehlender Beleg: Die andere Seite kommt oft einen Tag später.

## Ratenzahlungen (Issue #258)

Eine Rechnung kann in Teilen bezahlt werden: Ein Kunde zahlt unsere Rechnung über 10.000 € als 3.500 + 3.500 + 3.000, oder wir zahlen einen Lieferanten in Raten. Die Rechnung bleibt der Beleg für jeden Teil, und jede Zahlung wird mit ihr verknüpft.

- **Was offen ist,** ergibt sich allein aus den Verknüpfungen: Gesamtbetrag minus Summe der verknüpften Zahlungen. Löst man eine Rate, ist genau dieser Teil wieder offen.
- **In einer anderen Währung** (eine USD-Rechnung, aus Euro bezahlt – per Bank oder in Monero, in Euro bewertet): Eine Zahlung zählt mit dem Originalbetrag, wo die Bank ihn nennt, sonst mit ihrem Euro-Betrag zum EZB-Referenzkurs ihres Tages. Belege fragt die Bridge nach diesem Kurs, sobald eine Zahlung mit einer solchen Rechnung verknüpft ist, und hält ihn an der Buchung (`fx`), so dass „500,00 USD offen“ in der Währung der Rechnung gerechnet wird. Eine solche Zahl ist eine Schätzung (eine Karte schlägt ihre Marge auf, eine Krypto-Zahlung hat ihren eigenen Kurs): Eine Abweichung bis 5 % des Rechnungsbetrags gilt als bezahlt, nicht als offen oder überzahlt. Ohne Bridge oder ohne Kurs wird nichts gerechnet – Euro werden nie für Dollar gehalten – und die Rechnung gilt durch ihre Verknüpfungen als bezahlt.
- **Der Abgleich:**
  - eine teilweise bezahlte Rechnung bleibt im Spiel;
  - eine Zahlung unter dem offenen Betrag zählt als Rate (30 Punkte), wenn die Rechnung schon teilweise bezahlt ist oder der Verwendungszweck ihre Nummer nennt und es sagt („Teilzahlung“, „Rate“, „Anzahlung“, „Restzahlung“ …; das Wort allein ist zu häufig);
  - eine Zahlung genau in Höhe des offenen Betrags zählt als Rest („Restbetrag“, die Punkte für den Betrag);
  - ein spätes Datum spricht nicht gegen eine Rate;
  - eine bezahlte Rechnung nimmt keine weitere Zahlung von selbst.
- **„Beleg finden“:** Ohne Suchtext öffnet eine Zahlung ohne passenden Beleg auf „Um den <Tag>“: die offenen Belege von 60 Tagen vor bis 30 Tagen nach ihrem Buchungstag (nach dem Datum des Belegs, sonst dem Eingangstag; `FIND_PERIOD` in `matching/finder.js`, dasselbe Fenster soll #617 für Paperless nutzen), nicht ihr ganzes Jahr. Ein Suchtext (Anbieter, Betrag als `12,34` oder `12.34`, Rechnungsnummer, Absender …) springt auf „Alle Belege“ und durchsucht alle Belege der Bücher aus allen Jahren, auch die schon einer anderen Zahlung zugeordneten: Sie sagen „schon zugeordnet zu <Tag · Betrag · Gegenpartei>“ und bieten „Hierher umhängen – dort fehlt er dann“ oder „Auch hier zuordnen (Teilzahlung)“, nie ein einfaches Zuordnen. Postfach und Paperless bekommen denselben Suchtext.
- **Von Hand:** Unter „Beleg finden“ wird eine teilweise bezahlte Rechnung, die woanders verknüpft ist, wieder angeboten („teilweise bezahlt · … offen“), mit „Als weitere Teilzahlung zuordnen“; ihre anderen Verknüpfungen bleiben. Das normale Zuordnen verschiebt eine Rechnung weiterhin von einer anderen Zahlung.
- **Was man sieht:**
  - in der Zahlung „Teilzahlung 2 von 3 · 2025-017 · 3.000,00 € offen“, dann „bezahlt“ (oder „überzahlt um …“);
  - in Belege „teilweise bezahlt · 7.000 von 10.000 (2×)“, dann „in 3 Raten bezahlt“.
- **Export:** Jede Rate trägt die Nummer der Rechnung in Belegfeld 1, und ihre Datei kommt einmal ins Paket. Die gekoppelte Rechnungs-App erfährt jede Zahlung und erkennt „teilweise bezahlt“ selbst.

## Eine eigene Rechnung, auf ihrer Bezahlseite in USDC oder Bitcoin bezahlt

Eine Rechnung der gekoppelten Rechnungs-App kann eine Bezahlseite haben, auf der der Kunde in USDC auf Base oder in Bitcoin zahlt. Die App weiß, mit welcher Transaktion bezahlt wurde, und sagt es, wenn Belege die Rechnungen abgleicht ([`ucep/issued.js`](../app/src/lib/ucep/issued.js)). Belege hält die Transaktion am Beleg fest.

- **Was die beiden verbindet, ist die Transaktion, nicht das Wort der App.** Kam auf einer eigenen Wallet eine Buchung mit genau dieser Transaktion herein, ist sie die Zahlung dieser Rechnung (65 Punkte, _Zahlung laut Rechnungs-App_). Ohne so eine Buchung wird nichts verknüpft. Eine Netzwerkgebühr in derselben Transaktion, die eine eigene Wallet zahlt, wenn sie die Zahlung selbst einreicht, bleibt eine Gebühr und ist keine Zahlung; ebenso Geld, das hinausging. Das Datum spricht nicht dagegen.
- **Der Betrag.** Die Seite verlangt die Euro der Rechnung zum Kurs dieses Moments; die Buchung ist den Marktkurs der Minute wert, in der das Geld kam, ein paar Cent mehr oder weniger. Bis 5 % Abstand (25 Punkte) ist das Paar sicher, und die Zahlung zählt mit dem, was die Seite verlangt hat: Die Rechnung gilt als bezahlt und nicht als „0,43 € offen“, die Umsatzsteuer-Karte zählt ihre Umsatzsteuer ganz (Ist), und die Rechnungs-App bekommt denselben Betrag gemeldet. Bei größerem Abstand wird es eine Frage (_Betrag weicht ab_), und eine von Hand verknüpfte Zahlung zählt mit ihrem Wert.
- **Die Buchung behält ihren Wert.** Belege bucht, was die Coins bei Eingang wert waren, wie bei jedem Zugang. Die Cent zwischen diesem Wert und der Rechnung werden gezeigt, nicht gebucht: Bei zwei Buchungen (Rechnung, Zahlung) bleiben sie auf dem Personenkonto des Kunden. Ob der Wert oder der Rechnungsbetrag zu buchen ist, entscheidet die Steuerberatung.
- **Zurück** wie bei jeder Verknüpfung: _Verknüpfung lösen_, und das Paar wird nicht wieder vorgeschlagen.

Was danach kommt – weiter an eine Börse, verkauft, auf die Bank ausgezahlt –, braucht keinen Beleg: Die Umbuchung wird an ihrem Hash gepaart, der Verkauf und die Auszahlung an der Referenz der Börse ([crypto.de.md](crypto.de.md)). Die Regel steht in [`app/src/lib/matching/chain-payments.js`](../app/src/lib/matching/chain-payments.js).

## Eine Rechnung vor ihrer Zahlung (Issue #934)

Viele Rechnungen kommen Wochen vor ihrem Geld: ein Abo, in einem Monat berechnet und im nächsten per Lastschrift eingezogen, dazwischen eine Ankündigung der Lastschrift. Die Zahlung eines Monats gehört dann zur Rechnung des Vormonats, und die nächste Rechnung des Anbieters ist schon in den Büchern, wenn sie kommt.

- **Die Rechnungsnummer im Verwendungszweck entscheidet.** Belege liest die Nummern, die ein Verwendungszweck nennt („Rechnung RE-1001“, „Rechnungsnr.“, „RG-Nr“, „Invoice no.“, „Inv #“ …; ein Datum oder ein Wort ist keine Nummer). Nennt er eine, bekommt eine Rechnung mit anderer Nummer −50 Punkte (_andere Rechnung im Zweck_): Lieferant, ein aus früheren Verknüpfungen gelernter Lieferant und ein nahes Datum nehmen die Lastschrift nicht mehr für die nächste Rechnung. Lässt die Bank ein Präfix weg („1001“ für „RE-1001“), ist es dieselbe Nummer.
- **Ein abweichender Betrag** bei passender Nummer wird gezeigt, nicht gezählt: _Betrag weicht ab: 12,34 € gezahlt, Rechnung über 12,84 €_ (eine Preisänderung, eine Gebühr, ein Skonto, eine Teilzahlung). So ein Paar ist nicht von selbst sicher; es wird eine Frage.
- **Avise sind keine Belege.** Lastschriftankündigung, Mahnung, Auftragsbestätigung und Proforma (`document_type` `direct_debit_notice`, `payment_reminder`, `order_confirmation`, `pro_forma`) nehmen nie eine Zahlung und sind kein Rivale der Rechnung; von Hand zuordnen geht weiter. Die Belegansicht sagt, zu welcher Rechnung ein Avis gehört (gleiche Nummer, gleicher Lieferant), oder dass es eine Rechnung nennt, die nicht in den Büchern ist; eine Rechnung zeigt ihre Avise. Ein Dokument, das die Rechnung ist und zugleich die Lastschrift ankündigt, bleibt eine Rechnung.
- **Was die Zahlung sagt:** _Der Verwendungszweck nennt Rechnung RE-1001 – die ist nicht in den Büchern_, statt die nächstbeste Rechnung zu nehmen; und bei einer früher gemachten Verknüpfung, dass der Zweck eine andere Rechnung nennt als die zugeordnete oder dass der zugeordnete Beleg ein Avis ist.

Der Code: [`app/src/lib/matching/invoice-refs.js`](../app/src/lib/matching/invoice-refs.js), die Punkte in `score.js`. Der Export bleibt, wie er ist: Eine Rechnung wird weiter am Tag ihrer Zahlung gebucht (zwei Buchungen, Rechnung und Zahlung, sind die nächsten Schritte von #934).

## Löhne, Lohnsteuer, Abgaben, Steuerzahlungen (Issue #233)

Diese Zahlungen bekommen keinen eigenen Beleg: Für einen Lohn ist der Lohnlauf der Beleg (Lohnabrechnung, Lohnjournal), für die Lohnsteuer die Lohnsteuer-Anmeldung, für Sozialabgaben der Beitragsnachweis, für eine Steuerzahlung die Voranmeldung oder der Bescheid. Belege erkennt sie und fragt nach keinem Beleg; „Warum?“ an der Zahlung nennt das Dokument, das für sie steht (`app/src/lib/matching/payroll.js`):

- **Steuerzahlungen:** Die Gegenpartei ist ein Finanzamt (Finanzamt, Finanzkasse, FK …) oder der Verwendungszweck trägt eine Steuernummer; die Steuer an ihrem Wort (LSt, USt, KSt, GewSt …); Gewerbesteuer an eine Stadt- oder Gemeindekasse. Der Zeitraum aus dem Verwendungszweck (`12/2025`, `IV/2025`, `2024/2025`).
- **Abgaben:** die Minijob-Zentrale, die Knappschaft, eine Krankenkasse, eine Berufsgenossenschaft.
- **Löhne:** eine ausgehende Zahlung an eine Person auf der Mitarbeiterliste (Einstellungen → Mitarbeiter) oder mit Lohn, Gehalt oder Minijob im Verwendungszweck.

Vorgeschlagenes Konto (SKR 03, mit dem Steuerberater zu prüfen): 1740 Löhne, 1741 Lohnsteuer, 1742 Abgaben, 1780 Umsatzsteuer-Vorauszahlungen (1790 für ein früheres Jahr), 2200 Körperschaftsteuer, 4320 Gewerbesteuer. Auf Home stehen Steuern ans Finanzamt in einer eigenen Zeile; Löhne, Lohnsteuer und Abgaben sind Ausgaben.

**Die Unterlage selbst, verknüpft:** An einem Beleg hält **„Lohn- oder Steuerunterlage …“** ihn als Lohnabrechnung (Lohnzettel, Lohnjournal), Lohnsteuer-Anmeldung, Beitragsnachweis oder Steuerbescheid bzw. Voranmeldung für einen Zeitraum fest (`12/2025`, `2025-Q4`, `2024`). Art und Zeitraum werden aus Dateiname und Text vorgeschlagen; die Zahlungen dieser Art und dieses Zeitraums sind angehakt – nach dem Zeitraum im Verwendungszweck, sonst bei einem Monat nach dem Buchungsmonat –, und ein Klick verknüpft die Unterlage mit allen (`app/src/lib/matching/payroll-docs.js`). Nichts wird von selbst verknüpft; „Keine Lohn- oder Steuerunterlage“ löst sie wieder.

**Im Export** sagt der Buchungstext einer solchen Zahlung, was sie ist und wofür: `Lohn 12/2025 Max Beispiel`, `LSt 12/2025 Finanzamt …`, `USt 2024 Finanzkasse …`, `SV-Beiträge 2025 Q4 AOK …`.

## Darlehen an die Firma (Issues #232, #1258)

Eine Gesellschafterin leiht der Firma Geld und bekommt es zurück, per Überweisung oder aus einer privaten Wallet. So eine Buchung braucht keinen eigenen Beleg: Der schriftliche Darlehensvertrag ist der Beleg.

- **Am Verwendungszweck**: _Darlehen_, _Gesellschafterdarlehen_, _Kredit_ (als Wort: „Kredit von Erika Mustermann“, nicht _Kreditkarte_) oder _Tilgung_.
- **Am Darlehensgeber**: Auf der anderen Seite steht ein Darlehensgeber, den die Person eingerichtet hat (die versiegelte Einstellung `loans`: ein Name, wahlweise eigene IBANs und Wallet-Adressen), und der Zweck nennt ein Darlehen oder eine _Rückzahlung_. Der Darlehensgeber allein sagt nichts: Dieselbe Person bekommt Lohn und Auslagen erstattet.
- **Von Hand**: _Darlehen …_ im Detail einer Zahlung markiert die Buchung als Darlehen eines Darlehensgebers, aus der Liste gewählt oder dort mit Namen angelegt – auf einem Bank-, Börsen- oder Wallet-Konto gleich. Geld, das hereinkommt, ist die Auszahlung des Darlehens an die Firma, Geld, das hinausgeht, eine Rückzahlung. Die Markierung gilt vor jeder anderen Regel; _Kein Darlehen_ nimmt sie zurück.

Ein in Krypto ausgezahltes Darlehen geht zum Tageswert in die Bestände ein, wie jeder Zugang; eine Rückzahlung in Krypto ist ein Abgang.

**Die Darlehensseite** (_Zahlungen → Darlehen_) zeigt je Darlehensgeber das Darlehenskonto für das oben in der App gewählte Geschäftsjahr: jede Auszahlung und Rückzahlung nach Datum mit dem laufenden Saldo, den Stand vor dem Jahr und an seinem Ende, gleich über welches Konto das Geld lief. Das Darlehen wird in Euro geführt: Eine Bewegung in Krypto zählt mit ihrem gebuchten Euro-Wert des Tages; eine Buchung ohne Kurs steht in der Liste, fehlt im Saldo, und das Konto sagt es. Dort werden Name, eigene IBANs und Wallet-Adressen des Darlehensgebers geändert und weitere Darlehensgeber angelegt; Darlehensbuchungen ohne Darlehensgeber stehen gesondert, zum Markieren. Jede Zeile führt zu ihrer Buchung. Die Tage sind die der Bücher (Zeitzone der Bücher, wie im Export).

**Ein Darlehen von vor der Buchhaltung in Belege** hat einen **Anfangsbestand**, eingetragen unter _Darlehensgeber bearbeiten_: ein Betrag in Euro, der Tag, für den er gilt (der Stand am Ende dieses Tages – meist der letzte Tag vor dem ersten Geschäftsjahr in Belege), und die Quelle (z. B. der Jahresabschluss des Vorjahrs). Er wird beim Darlehensgeber in der versiegelten Einstellung `loans` gespeichert. Für jeden Zeitraum, der diesen Tag erreicht, ersetzt er die Darlehensbuchungen bis einschließlich dieses Tages – sie stecken schon darin; die Seite nennt ihre Zahl –, und das Konto beginnt mit ihm: der Stand vor dem Jahr, der laufende Saldo, die Zinsen des Jahres und das PDF, das Tag, Betrag und Quelle nennt. Zinsen trägt er ab dem Tag danach, wie eine Auszahlung an diesem Tag. Er ist **nur das Kapital**: Noch nicht gezahlte Zinsen aus Vorjahren werden nicht eingetragen – einfache Zinsen werden nie Teil des Saldos – und bleiben im EB-Wert des Kontos der aufgelaufenen Zinsen. Exportiert wird dafür keine Buchung ([export.md](export.md)). Welcher Betrag der richtige ist, entscheidet die Steuerberatung.

**Die Zinsen** stehen unter den Bewegungen, Zeile für Zeile: von, bis, Tage, Saldo, Zinssatz, Zinsen und die Summe des Geschäftsjahrs – jede Zeile ist Saldo × Zinssatz × Tage ÷ Tage des Jahres, auf den Cent gerundet (`@le-space/interest`). Ein Saldo je Darlehensgeber trägt jeweils einen Satz: einen **Standardzinssatz** unter _Einstellungen → Buchhaltung → Darlehen an die Firma_ und je Darlehensgeber **eigene Sätze, jeweils gültig ab einem Tag** – ab dem Tag gilt der Satz des Darlehensgebers für den ganzen Saldo, davor der Standardsatz. Ein Satz wird nie angenommen: Ohne Satz wird nichts berechnet, und die Seite sagt es; zinslos wird mit 0 % gesagt. Die Zinsen sind einfach und erhöhen den Saldo nicht (§ 248 BGB). Gezählt werden die wirklichen Tage über 365 oder 366 (act/act), sofern für den Darlehensgeber nicht act/365 oder 30/360 gewählt ist; der Tag, an dem Geld kommt, trägt noch keine Zinsen, der Tag, an dem es zurückgeht, noch welche (§ 187 Abs. 1 BGB). Eine Buchung ohne Euro-Wert hält die Zinsen zurück, weil der Saldo nicht feststeht.

**Eine Zinszahlung ist keine Rückzahlung.** Geld, das an einen Darlehensgeber hinausgeht und dessen Verwendungszweck Zinsen nennt (_Zinsen_, _Darlehenszinsen_, _interest_), aber keine Rückzahlung, ist eine Zinszahlung; ebenso Geld, das du beim Markieren als _eine Zinszahlung_ kennzeichnest. Sie tilgt das Darlehen nicht: Sie steht weder im Saldo noch unter den Bewegungen, und die Zinsen des Jahres werden gerechnet, als gäbe es sie nicht. Die Darlehensseite und das PDF führen die im Geschäftsjahr gezahlten Zinsen gesondert auf, mit Summe. Vorgeschlagen wird sie gegen das Konto der **aufgelaufenen Zinsen** – das, was die Jahresabschluss-Zeilen aufgebaut haben –, sobald dieses Konto gespeichert ist, nie gegen das Darlehenskonto. Ein Verwendungszweck, der beides nennt („Tilgung und Zinsen“), bleibt eine Rückzahlung, bis du sagst, was er ist.

**Eine Überweisung, die beides zahlt,** markierst du als _Rückzahlung und Zinsen zugleich_ mit dem Zinsanteil in Euro – größer als null, kleiner als die Zahlung. Der Rest tilgt das Darlehen und steht im Saldo; der Zinsanteil steht bei den gezahlten Zinsen. Die Buchung wird gegen das Darlehenskonto vorgeschlagen, und der Export schreibt **zwei Zeilen**, die zusammen die Zahlung ergeben: das Darlehen auf seinem Konto, die Zinsen gegen das Konto der aufgelaufenen Zinsen ([export.de.md](export.de.md)). Die Aufteilung ist dein Wort, nie geraten: Belege rechnet nicht aus, wie viel einer Zahlung Zinsen sind.

**Das Darlehenskonto als PDF** (_Darlehenskonto als PDF_ auf der Seite) ist ein PDF/A-2b je Darlehensgeber und Geschäftsjahr: der Kopf mit Darlehensgeber, Firma, Geschäftsjahr, Zinssätzen und Zinstagen, die Bewegungen zwischen dem Stand vor dem Jahr und an seinem Ende, die Zinszeilen und ihre Summe – oder der Grund, warum die Zinsen zurückgehalten sind. Seine Nummer ist abgeleitet, nie gezählt: `DK-<Geschäftsjahr>-<Nummer des Darlehensgebers>`, zum Beispiel `DK-2026-1`, bei jedem Erzeugen dieselbe. Es ist als Beleg der Zinsbuchung des Jahres gedacht; den Darlehensvertrag ersetzt es nicht.

Die Jahreszinsen gehen als DATEV-Zeilen mit diesem PDF als Beleg in den Abschluss-Export ([export.de.md](export.de.md)). Noch nicht gebaut (#1258): Einbehaltene Kapitalertragsteuer wird nicht gebucht; eine Zahlung in Krypto ohne Euro-Wert lässt sich nicht aufteilen. Mit der Steuerberatung zu klären: Fremdüblichkeit – vor allem des Zinssatzes – und der schriftliche Vertrag (auch § 181 BGB, wenn der Darlehensgeber für die Firma unterschreibt), die Zinstage und dass keine Zinseszinsen anfallen, wie ein Darlehen in Krypto behandelt wird – hier als Euro-Darlehen in Sachform –, die Konten, und was der Darlehensgeber erklären muss (die Zinsen sind seine Einkünfte; ob ausgezahlt oder nicht, klärt die Steuerberatung). Das ist keine Steuerberatung.

## Lieferantenkonten

Manche Anbieter passen nie eine Zahlung zu einem Beleg: Ein Prepaid-Tarif bucht Aufladungen, und seine monatlichen „Rechnungen“ sind Nachweise, wofür das Guthaben verbraucht wurde. _Lieferantenkonto ansehen_ (in einer Zahlung oder einem Beleg) legt Zahlungen und Belege des Anbieters auf eine Zeitleiste mit laufendem Saldo: Anfangsbestand + Aufladungen − Verbrauch. Es nennt, was nicht aufgeht:

- ein negativer Saldo;
- ein Monat ohne Nachweis;
- Aufladungen ganz ohne Nachweis;
- ein Januar-Nachweis, der womöglich das Vorjahr abrechnet.

_Als Guthabenkonto führen_ lässt die Nachweise die Aufladungen belegen: keine Rückfrage je Aufladung, und die Nachweise gelten als zugeordnet. Der Anfangsbestand je Jahr lässt sich eintragen ([`app/src/lib/matching/vendor-account.js`](../app/src/lib/matching/vendor-account.js)).
