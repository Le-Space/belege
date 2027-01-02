# Krypto: Mengen, Kurse, Buchungen

_English: [crypto.md](crypto.md)_

Belege führt Konten bei Börsen und eigene Wallets auf Blockchains. Die Börse ist bisher Kraken. Eine Wallet ist ein Konto auf einer Blockchain, erkennbar an ihrer Adresse. Belege liest Wallets auf Cosmos-Chains (Nym, Akash), auf EVM-Chains (Ethereum und verwandte), auf Bitcoin und Filecoin. Monero-Wallets importierst du aus einer Datei.

Diese Seite beschreibt:

- was alle Krypto-Konten gemeinsam haben,
- woher der Euro-Kurs eines Tages kommt,
- die Anbindung an Kraken,
- die eigenen Wallets, Chain für Chain,
- die Credits bei Aleph Cloud,
- wie Krypto im Export und in der App erscheint.

Ein paar Wörter, die oft vorkommen:

- **Asset:** eine Kryptowährung oder ein Token, etwa BTC, ETH oder USDC.
- **Chain:** eine Blockchain, etwa Ethereum oder Bitcoin.
- **Hash:** die Kennung einer Transaktion auf der Chain, eine lange Zeichenfolge.
- **Block-Explorer:** eine Website, auf der man eine Transaktion oder Adresse nachschlagen kann, etwa Etherscan.
- **Knoten:** ein Server, der die Chain kennt und Fragen dazu beantwortet.
- **Die Bridge:** das Programm von Belege, das auf deinem Mac oder Windows-Rechner läuft und für die App ins Netz fragt. Nicht zu verwechseln mit einer Bridge zwischen zwei Chains (siehe [Über Chains hinweg](#über-chains-hinweg)).
- **Schlüsselbund:** der macOS-Schlüsselbund. Unter Windows nutzt die Bridge stattdessen die Windows-Anmeldeinformationsverwaltung.

## Ein Konto je Asset

Ein Krypto-Konto hält genau ein Asset. _Kraken BTC_, _Kraken EUR_ und _Wallet NYM_ sind also drei Konten. Jedes hat in der Buchhaltung sein eigenes Sachkonto.

Welche Assets Belege kennt, steht in einer Liste. Zu jedem Asset stehen dort Kürzel, Name und Nachkommastellen. Wo sie sicher ist, steht dort auch die kettenübergreifende Kennung nach CAIP-19 (`app/src/lib/assets/registry.js`).

## Eine Krypto-Bewegung wird in Euro gebucht und behält, was bewegt wurde

Belege bucht in Euro-Cent, wie bei den Bankkonten. Der Betrag einer Buchung (`amountCents`) ist der Wert der Bewegung an ihrem Tag. Daneben behält die Buchung diese Felder:

- **`asset`** – das Kürzel, zum Beispiel `BTC`.
- **`quantity`** – die Menge mit Vorzeichen, in der kleinsten Einheit des Assets. Beispiel: `"-1500000"` Satoshi sind −0,015 BTC. Die Menge steht als Text da, weil Token mit 18 Nachkommastellen nicht in eine Gleitkommazahl passen.
- **`decimals`** – die Nachkommastellen des Assets, bei BTC `8`. So erklärt sich der Datensatz selbst.
- **`movement`** – die Art der Bewegung: `transfer` (Überweisung), `trade` (Handel oder Tausch), `fee` (Gebühr), `reward` (Ertrag) oder `stake` (Staking, also Tokens, die zum Absichern der Chain gebunden sind).
- **`txRef`** – der Hash der Transaktion oder die Referenz der Börse.
- **`valuation`** – der Kurs: Euro je ganzer Einheit, woher er kommt und für welchen Zeitpunkt er gilt. Beispiel: `{ rate: "60000", currency: "EUR", source: "coingecko", at: "2026-09-01T00:00:00Z" }`.

Der Euro-Betrag ist Menge mal Kurs. Gerechnet wird mit ganzen Zahlen. Gerundet wird einmal, kaufmännisch (`app/src/lib/assets/quantity.js`). Kein Krypto-Betrag läuft über eine Gleitkommazahl.

## Der Kurs eines Tages

Den Kurs fragt die App bei der Bridge ab (`GET /rates?asset=BTC&date=2026-09-01`, `packages/rates/src/rates.js`). Der Browser kann die Kursquellen nicht selbst fragen, das verhindern die Browser-Regeln (CORS). Außerdem bleibt ein optionaler CoinGecko-Schlüssel so im Schlüsselbund.

Der Kurs ist immer der Wert einer Einheit **um 00:00 UTC des Tages**. Die Bridge fragt in dieser Reihenfolge:

1. **CoinGecko**, dessen Tagesstand (`/coins/{id}/history`).
2. Sonst **Kraken**, den volumengewichteten Durchschnittskurs (VWAP) der Tageskerze.
   - CoinGecko antwortet nur für die letzten 365 Tage. Krakens Tageskerzen reichen 720 Tage zurück.
   - Für einen älteren Tag fragt die Bridge Krakens Handelshistorie. Sie nimmt den ersten Handel dieses Tages nach 00:00 UTC. Das ist der Kurs, mit dem die Kerze eröffnet hätte.
   - Vor dem Tag, an dem Kraken das Paar aufnahm, gibt es keinen Kurs.
   - Für eine Buchung **bei Kraken** (`prefer=kraken`) ist es umgekehrt: zuerst der EUR-Kurs von Kraken, CoinGecko als Rückfall. Kraken bepreist dann auch Assets, die Belege noch nicht kennt, über ihr Paar `<KÜRZEL>EUR`.
3. Für **Währungen** gilt Folgendes:
   - **USD** und die anderen Währungen, die die EZB veröffentlicht: der **EZB-Referenzkurs** des Tages. Gibt es an dem Tag keinen (Wochenende, Feiertag), gilt der letzte davor. Er wird umgerechnet in Euro je Einheit.
   - **RUB** nach dem 1. März 2022: Seitdem veröffentlicht die EZB keinen Kurs mehr. Es gilt der amtliche Kurs der **Bank of Russia**, der an dem Tag gilt.
   - **KZT**: der amtliche Tageskurs der **Nationalbank Kasachstans**.
   - Eine Währung, für die weder die EZB noch diese Banken einen Euro-Kurs veröffentlichen, die aber die Bank of Russia führt (UZS, GEL, AMD, KGS, AED, …): ein **Kreuzkurs über den Rubel** aus der Tagesdatei der Bank of Russia. Er ist als solcher markiert (`cbr-cross`, CBR-X). Ein amtlicher Euro-Kurs ist er nicht (#325).
4. Für einen **Token, der nicht in der Liste steht**, auf Ethereum oder Base: Kennt CoinGecko seinen Vertrag nicht, fragt die Bridge seinen **Uniswap-Pool** im Block der Buchung (Uniswap V2, V3 und V4, gegen ETH oder USDC). Ein Pool ist ein Topf, in dem zwei Tokens gegeneinander getauscht werden; sein Verhältnis ergibt den Preis. Gezählt wird der tiefste Pool, und nur, wenn er mindestens 3.000 Euro hält. Das braucht einen Alchemy-Schlüssel (siehe [Alchemy](#alchemy)); ohne ihn gibt es keinen Pool-Kurs (#163, `packages/rates/src/dex-rate.js`).

Die Anfrage nennt nur ein Asset und einen Tag, nichts über deine Buchungen. Kurse abgeschlossener Tage behält die Bridge in `~/.config/belege/rates-cache.json` neben ihrer Konfiguration, für jede Quelle, auch über einen Neustart: Eine Quelle wird je Asset und Tag einmal gefragt. Nie der heutige Tag, nie ein Fehler. `pnpm seed:rates` lädt die Geschichte der EZB-Referenzkurse für USD, CHF und GBP hinein, nur wenn du es startest; die Datei zu löschen leert den Cache ([bridge/README.md](../bridge/README.md#the-rate-cache)). Liegt ein CoinGecko-Demo-Schlüssel im Schlüsselbund (Konto `coingecko`), schickt die Bridge ihn als Header mit.

## Tageskurs oder Kurs zur Uhrzeit der Zahlung

Eine Buchung, die ihren eigenen Zeitpunkt kennt, wird mit dem Kurs **dieses Zeitpunkts** bewertet, nicht mit dem Eröffnungskurs des Tages: eine Wallet-Buchung mit der Zeit ihres Blocks, eine Kraken-Buchung mit Krakens Zeit dafür. An einem unruhigen Tag liegen beide 10–15 % auseinander – eine Münze eröffnet bei 310 Euro und steht abends, wenn eine Zahlung eingeht, bei 350 Euro. Rechnungen für Krypto-Zahlungen nennen den Kurs zum Zeitpunkt der Zahlung, und für die Umsatzsteuer ist das Entgelt der Euro-Wert der Münzen, wenn sie eingehen. Mit dem Eröffnungskurs passten Bücher und Rechnungen nicht zusammen.

Die App schickt den Zeitpunkt mit (`GET /rates?asset=BTC&date=2026-09-01&at=2026-09-01T20:05:00Z`), und die Bridge sucht den Kurs dieser Minute:

1. **Kraken**, das EUR-Paar des Assets: innerhalb der letzten 7,5 Tage der Eröffnungskurs der **15-Minuten-Kerze**, in die der Zeitpunkt fällt, wenn in dieser Viertelstunde gehandelt wurde. Älter, oder ohne Handel in der Viertelstunde: Krakens **erster Handel ab dem Zeitpunkt**, innerhalb von 15 Minuten. Zeit und Nummer des Handels bleiben erhalten (`kraken-trade:<id>`).
2. Hat das EUR-Paar nicht innerhalb der Minute gehandelt – bei XMR/EUR kommt der nächste Handel nach einer Zahlung oft Stunden später, manchmal erst am nächsten Morgen, XMR/USD handelt innerhalb einer Minute: dasselbe mit Krakens **USD-Paar**; es zählt der Handel, der näher am Zeitpunkt liegt, bei Gleichstand das EUR-Paar. Der USD-Preis wird mit dem **EZB-Referenzkurs** des Tages umgerechnet, am Wochenende und an Feiertagen mit dem letzten davor. Die Buchung behält Paar, USD-Preis und EZB-Tag.
3. Sonst **CoinGecko**, dessen Punkte um den Zeitpunkt (stündlich, nahe heute alle 5 Minuten; nur die letzten 365 Tage): der Punkt, der am nächsten liegt, höchstens eine halbe Stunde entfernt.
4. Keiner davon: der **Tageskurs** wie oben. Die Antwort sagt, welcher es ist: `precision: 'time'` oder `precision: 'day'`.

Der Zeitpunkt des Kurses selbst (`at`) steht neben dem der Buchung (`askedAt`): Weichen sie ab, nennt die Kurszeile die Uhrzeit der Zahlung, statt den Kurs genauer erscheinen zu lassen, als er ist. Eine Währung (USD, CHF, …) hat keinen Kurs zu einem Zeitpunkt: Es gilt ihr Referenzkurs des Tages. Einen Kurs zu einem Zeitpunkt behält der Kurs-Cache unter seiner Minute, sobald er sich nicht mehr ändern kann.

**Der Tageskurs von Kraken: Durchschnitt oder Eröffnung.** Krakens Tageskerze liefert standardmäßig den volumengewichteten Durchschnittskurs des Tages (_Tageskurs (Durchschnitt)_): näher an einer Zahlung im Laufe des Tages als der Kurs um 00:00 UTC. Mit `BELEGE_RATE_DAY_PRICE=open` für die Bridge ist es stattdessen der Eröffnungskurs (_Tageskurs (Eröffnung)_); beide liegen getrennt im Cache. Ein Tag vor Krakens Kerzen bleibt sein erster Handel, und CoinGeckos Tagesstand (die erste Quelle des Tageskurses) bleibt unverändert.

**Bestehende Buchungen behalten ihren Tageskurs.** Ein neuer Abgleich ändert sie nicht. _Kurse neu bewerten (zur Uhrzeit)_ im Menü einer Wallet bewertet ihre Buchungen – jede Krypto-Währung mit Marktkurs, auch die noch ohne Kurs – zu ihrer Uhrzeit, wenn du es anstößt. Eine Buchung, für die es keinen Kurs nahe ihrem Zeitpunkt gibt, behält ihren Tageskurs und wird beim nächsten Mal wieder gefragt. Ein Token, den sein DEX-Pool am Block der Buchung bewertet, hat den Kurs seines Zeitpunkts schon (`precision: 'block'`). Ein von Hand eingetragener Kurs, der Preis eines Handels, ein aus einem Tausch abgeleiteter Kurs und ein Pool-Kurs bleiben immer unberührt. _Fehlende Kurse holen_ und _Kurs abrufen_ fragen ebenfalls zur Uhrzeit der Buchung.

**Ein Kurs von Hand sagt, woher er stammt.** _Kurs von Hand ändern_ im Detail einer Zahlung (oder das Formular unter _Kurs fehlt_) fragt nach dem Kurs und seiner Herkunft: Börse, Kursdienst, Vertrag oder frühere Buchhaltung, Handel oder Andere – und in wenigen Worten, welche Quelle genau. Beides ist Pflicht, auch bei einem Kurs von 0. Die Art des Kurses (zum Zeitpunkt der Zahlung, Tagesbeginn, Tagesdurchschnitt, Tagesschluss) und ein https-Link sind freiwillig.

- Gespeichert wird die Herkunft als `valuation.origin` (`{ from, note, kind?, link? }`, `app/src/lib/assets/rate-origin.js`) neben `source: 'manual'` und im Eintrag im _Verlauf_. Ein Abruf behält sie mit dem Kurs; ein neuer Kurs braucht eine neue Herkunft.
- Zu sehen ist sie im Detail der Zahlung, im _Verlauf_, in den Hinweisen des Monats- und Jahresauszugs (jede Herkunft als eigene Quelle) und auf einem in Belege erstellten Eigenbeleg, dort mit Link. In der crypto-ledger-Datei steht weiter nur `manual`: Ihr Schema hat dafür kein Feld. Auch ein Eigenbeleg aus der Rechnungs-App bekommt nur `manual`.
- **Kurse von früher**: Der Filter _Kurs ohne Herkunft_ unter Zahlungen listet sie auf; es gibt ihn nur, solange eine Buchung ohne Herkunft da ist. Die Prüfliste des Exports nennt die des Monats als Hinweis, der den Export nicht aufhält. _Herkunft ergänzen_ an der Buchung trägt sie nach, ohne Kurs oder Euro-Betrag zu ändern. Ein früherer Export gilt dadurch nicht als geändert.
- Der Text hat höchstens 200 Zeichen und wird nur als Text angezeigt. Ein Link ohne https wird abgelehnt und weggelassen, wenn ein anderes Gerät ihn geschrieben hat.
- **Eine ältere App-Version auf einem anderen Gerät** behält die Herkunft, wenn sie abruft oder die Zahlung bucht, zeigt sie aber nicht an. Trägst du dort einen neuen Kurs ein, ersetzt er den alten samt Herkunft; die Buchung steht dann unter _Kurs ohne Herkunft_.

Ein bei einer Übernahme eingetragener Wert und ein Schlusskurs von Hand zum Stichtag haben schon eine eigene Begründung als Pflichtfeld; beides zählt als Herkunft.

**Ein Verfahren durchgehend anwenden.** Werden in einem Jahr manche Buchungen mit dem Tageskurs und andere zur Uhrzeit bewertet, lassen sich die Zahlen schwer vergleichen und erklären. Kläre mit dem Steuerberater, welches gilt – für die meisten Firmen, die Krypto-Zahlungen in Rechnung stellen, der Zeitpunkt der Zahlung –, und bewerte die früheren Buchungen des Jahres genauso neu.

**Welcher Kurs und welches Bewertungsverfahren gelten, entscheidet der Steuerberater.** Dazu gehören:

- die Konten für Krypto-Bestände, Kursgewinne und Kursverluste,
- FIFO oder Durchschnitt,
- die Bewertung zum Jahresende.

Belege hält Kurs und Quelle an jeder Buchung fest. So lässt sich eine andere Entscheidung später anwenden.

## Kraken

### Einrichten

Das machst du einmal:

1. Leg bei kraken.com einen API-Key an. Er darf nur **Query Funds** und **Query Ledger Entries**. Ein API-Key ist ein Zugang für Programme statt für Menschen.
2. Führ `pnpm setup:kraken` aus. Kopier API-Key und privaten Schlüssel in die verdeckten Eingaben. Stehen `KRAKEN_API_KEY` und `KRAKEN_PRIVATE_KEY` in der `.env`, bietet das Setup an, sie von dort zu übernehmen.
3. Der Key landet im Schlüsselbund (Konto `kraken`). Ein Testaufruf nennt die Zahl der Assets mit Bestand, nie einen Betrag.
4. Starte die Bridge neu.

Einen optionalen CoinGecko-Demo-Schlüssel richtest du genauso mit `pnpm setup:coingecko` ein (`COINGECKO_API_KEY`).

### Synchronisieren

Unter _Integrationen → Kraken (Börse) → Kraken synchronisieren_. Die Bridge liest dann:

- das Ledger, also Krakens Kontobuch (`GET /kraken/ledgers`). Sie liest es seitenweise über `ofs`, 50 Einträge je Seite. Meldet Kraken sein Rate-Limit (zu viele Anfragen), macht sie eine Pause und versucht es erneut.
- die Bestände (`GET /kraken/balances`).

Der erste Abruf beginnt am 1. Januar. Jeder weitere beginnt eine Woche vor dem letzten.

**Technik:** Die Anfragen laufen über [ccxt](https://github.com/ccxt/ccxt) (MIT). ccxt signiert sie und ordnet Krakens Fehlercodes zu. Die Bridge nutzt dessen direkte Endpunkte. Die Einträge sind also Krakens eigene und werden gelesen wie bisher. Die Nonce (eine Zahl, die bei jeder Anfrage steigen muss) bleibt in Mikrosekunden, wie die Bridge sie immer gesendet hat. Kraken merkt sich die höchste Nonce eines Schlüssels und lehnt eine niedrigere ab. Weitere Börsen über ccxt sind geplant (#265).

### Konten

Es gibt ein Konto je Asset und Wallet, zum Beispiel _Kraken EUR_, _Kraken BTC_ und _Kraken BTC (Earn)_. Ein Earn-Konto hält gestakte oder verzinste Bestände, bei Kraken die Assets mit `.S`, `.M` und so weiter. Jedes Konto braucht wie ein Bankkonto sein Sachkonto in der Buchhaltung. Du trägst es unter _Einstellungen → Buchhaltung (DATEV)_ ein.

### Buchungen

Jeder Ledger-Eintrag wird eine Buchung. Dazu kommt eine Buchung für jede Gebühr, die Kraken darauf berechnet hat. So ist die Gebühr sichtbar und wird auf 4970 gebucht.

So bucht Belege die einzelnen Einträge:

- **EUR-Einzahlung oder -Auszahlung:** Der Euro-Betrag ist der Betrag. Erkannt wird sie als eigene Umbuchung, wenn auf dem Bankkonto innerhalb von 4 Tagen derselbe Betrag steht. Der Hinweis lautet _Kraken_.
- **Kauf oder Verkauf gegen EUR** (`trade`, `spend`/`receive`): Das Krypto-Bein ist genau das wert, was bezahlt oder erhalten wurde (Kursquelle `trade`). Erkannt als eigene Umbuchung zwischen den beiden Kraken-Konten (gleiche Referenz); für die Bestände ein Kauf oder ein Abgang mit seinem Ergebnis (#1247).
- **Krypto gegen Krypto:** Das abgehende Bein gilt zum Tageskurs, das eingehende spiegelt es. Erkannt als eigene Umbuchung (gleiche Referenz); für die Bestände ein Abgang und ein Zugang (#1247).
- **Spot ↔ Earn:** beide Beine zum Tageskurs. Erkannt als eigene Umbuchung (gleiche Referenz).
- **Staking- oder Earn-Ertrag:** zum Tageskurs. Erkannt als _Ertrag der Börse_. Er braucht keinen Beleg. Vorgeschlagen wird 2700 Sonstige Erträge oder das Konto aus _Einstellungen → Buchhaltung (DATEV)_; das Konto legst du mit dem Steuerberater fest.
- **Gebühr:** zum Kurs ihres Eintrags. Erkannt als Gebühr der Börse, Konto 4970.
- **Krypto-Einzahlung oder -Auszahlung:** zum Tageskurs. Erkannt als eigene Umbuchung mit der Wallet-Buchung, die denselben Hash trägt. Den Hash nennt Kraken als `txid` in DepositStatus und WithdrawStatus. Die Euro-Beträge spielen dafür keine Rolle.

**Beschriftung:** Sie folgt Typ und Subtyp von Kraken.

- Nur `spottostaking`, `stakingfromspot` und Verwandte heißen _Umbuchung Spot/Earn_.
- `spottofutures` und `spotfromfutures` heißen _Umbuchung Spot/Futures_.
- Einen Subtyp, den Belege nicht kennt, zeigt es so, wie Kraken ihn schreibt (`Kraken: transfer/…`). Belege rät nicht.

Die Detailansicht zeigt Krakens Art, die Referenz und den Hash. Sie listet die anderen Buchungen mit derselben Referenz unter _Gehört zusammen mit_.

Zwei Seiten einer eigenen Umbuchung eines Krypto-Assets sind manchmal unterschiedlich bewertet. Beispiel: eine Kraken-Auszahlung und die Wallet, die sie an einem anderen Tag erhielt. Im Export tragen beide trotzdem denselben Betrag: die Anschaffungskosten der bewegten Einheiten, nicht den Wert eines der beiden Tage (#1234, [export.de.md](export.de.md#eigene-krypto-umbuchungen-zu-anschaffungskosten-1234-1235)). Auf 1360 bleibt nichts stehen. Die zwei Beine eines Handels, die genauso gepaart sind, behalten ihre Werte: Der bezahlte oder erhaltene Euro-Betrag ist der Betrag.

Findet Belege für einen Eintrag keinen Kurs, bleibt er samt seinem Handel draußen. Er wird nach dem Abruf aufgeführt und beim nächsten Mal erneut geholt.

**Gewinne und Verluste beim Verkauf** bucht der Export als realisiertes Ergebnis, nach dem Verfahren der Bücher (siehe [Realisiertes Ergebnis eines Abgangs](#realisiertes-ergebnis-eines-abgangs-1224)). Jede Buchung behält Menge, Kurs und Quelle. So lässt sich ein anderes Verfahren des Steuerberaters darauf anwenden. Zur Bewertung zum Jahresende siehe [Bestände zum Stichtag](#bestände-zum-stichtag-1193).

### Auf welcher Blockchain der Hash einer Einzahlung liegt (Issue #215)

Eine Ein- oder Auszahlung behält Krakens Hash auf der Chain (`chainTxRef`). Wo Kraken es nennt, behält sie auch das Netzwerk (`chainMethod`, etwa `Filecoin` oder `Ether (Arbitrum One)`).

Eine Krypto-Auszahlung behält außerdem die Adresse, an die sie ging (`chainAddress`, Krakens `info` aus WithdrawStatus; das `info` einer Einzahlung ist Krakens eigene Adresse und wird nicht behalten). Ist diese Adresse noch keine eigene Wallet, auf einer Chain, die Belege per Adresse liest, sagt das Detail der Zahlung es und bietet _Als eigene Wallet anlegen_ an: Der Klick öffnet _Integrationen → Eigene Wallets_ mit Chain und Adresse ausgefüllt. Angelegt und bei einem Knoten abgefragt wird erst, wenn du dort den Knopf drückst – eine Adresse beweist nicht, wem sie gehört, und eine Auszahlung kann auch jemand anderen bezahlen. Bei einem EVM-Hash ohne genanntes Netzwerk wird jede EVM-Chain angeboten. Bei einer Chain, die Belege nicht lesen kann (etwa Solana), sagt das Detail, dass die Ankunft nicht gefunden wird. Bitcoin (über einen Schlüssel in der Bridge gelesen) und Monero (importiert) werden nicht angeboten (`app/src/lib/wallets/suggest.js`).

Dasselbe Detail fragt, **was die Überweisung war** (_Was war diese Zahlung?_), bei der Auszahlung einer Börse und bei der Buchung einer eigenen Wallet an oder von einer Adresse, die sonst nichts erklärt. Die Antwort gilt für die Adresse und steht am Partner, sodass jede Buchung mit ihr gleich behandelt wird:

- _eine eigene Wallet_ – angelegt und gelesen, wie oben; beide Seiten werden eine eigene Umbuchung;
- _privat_ – die eigene private Adresse, eine Entnahme oder Einlage: kein Beleg, zählt als privat;
- _ein Lieferant oder Dienstleister_ (bei einem Eingang: _ein Kunde_) – die Adresse von jemand anderem: Die Adresse bekommt den Namen, und die Zahlung braucht ihre Rechnung;
- _eigenes Geld bei einer Börse oder einem Verwahrer_, die Belege nicht liest: kein Beleg, eine eigene Umbuchung auf 1360, deren andere Seite nicht in den Büchern steht – 1360 bleibt um diesen Betrag offen.

Was die Bücher selbst sehen – eine eigene Wallet, eine Gegenbuchung, derselbe Hash – geht immer vor. Eine Antwort lässt sich zurücknehmen (_Aufheben_). Wie eine Entnahme, ein Tausch oder Staking steuerlich zu buchen ist, klärt der Steuerberater; Belege schlägt nur vor (`app/src/lib/matching/partners.js` `ADDRESS_KINDS`, `classify.js`).

Das Detail der Zahlung bestimmt daraus die Chain. Das passiert lokal, in dieser Reihenfolge:

1. eine Buchung einer eigenen Wallet mit demselben Hash;
2. Krakens Netzwerkname, wo er zur Form des Hashes passt;
3. die Form des Hashes zusammen mit dem Asset:
   - eine CID `bafy2bzace…` ist Filecoin;
   - `0x` + 64 Hex-Zeichen ist eine EVM-Chain. Hat das Asset eine Heimat-Chain, ist es diese (POL → Polygon);
   - 64 Hex-Zeichen sind bei BTC Bitcoin, bei NYM Nyx, bei AKT Akash;
   - Base58 mit 87–88 Zeichen ist Solana.

Ist die Chain eindeutig, bekommt sie ihren Namen und einen Link zu ihrem Explorer. Die Explorer sind Filfox, mempool.space, Etherscan und Geschwister, Nodes Guru, Mintscan und Solscan. Ein EVM-Hash ohne Netzwerkangabe nennt die EVM-Chains, auf denen er liegen kann, jede mit Link.

Kein Explorer wird gefragt. Ein Link öffnet erst auf deinen Klick (`app/src/lib/assets/hash-chain.js`).

## Eigene Wallets

Tokens, die von einer Börse auf eine eigene Wallet gehen, gehören weiter der Firma. Eine solche Wallet nimmst du unter _Integrationen → Eigene Wallets_ auf, mit **Chain und Adresse**. Belege liest nur. Es fragt nie nach einem Schlüssel oder einer Seed-Phrase. Die Liste der Wallets liegt versiegelt in den Büchern (Einstellung `wallets`). Die Bridge behält nichts davon.

**Die Seite** hat drei Reiter; den zuletzt gewählten merkt sich der Browser (localStorage `belege.walletsTab`, eine Einstellung der Ansicht, keine Daten der Bücher).

- _Wallets_ zeigt die Wallets nach Chain gruppiert. Jede Gruppe trägt die Farbe, die ihre Chain im Wertdiagramm hat: Die vier wertvollsten Chains haben eine eigene Farbe, die übrigen sind grau. Zuerst kommen Chains, bei denen das Synchronisieren fehlschlug, dann solche, deren Buchungen den Bestand nicht ergeben, dann nach Wert und nach Name. Eine Gruppe lässt sich zuklappen; auf dem Handy sind alle zuerst zugeklappt. Sie nennt die Zahl ihrer Wallets, und _Kette synchronisieren_ holt nur die Wallets dieser Chain, so wie _Alle … synchronisieren_ alle. Das Suchfeld darüber findet eine Wallet nach Name, Adresse, Chain oder Asset.
- Jede Wallet ist eine Zeile: ein Status-Symbol, Name und Adresse (Klick kopiert), die Bestände rechtsbündig, gerundet auf höchstens vier Nachkommastellen – unter 1 auf vier gültige Stellen, unter 0,0001 als „< 0,0001“; die genaue Zahl steht im Tooltip und in den Details –, wann zuletzt synchronisiert, ein Symbol zum Synchronisieren, ein ⋯-Menü (Bezeichnung, Konto und Kostenstelle · Block-Explorer · Entfernen) und die Details. Die Details nennen die ganze Adresse, die Endpunkte mit dem Dienst dahinter (Blockscout für EVM-Chains, Esplora bei mempool.space für Bitcoin, Filfox für Filecoin, NearBlocks für NEAR), Konto und Kostenstelle, jedes Asset-Konto mit genauem Bestand und dem Bestandsabgleich, das letzte Synchronisieren und bei einem Fehler die ganze Meldung mit ihrem Ausweg. Einen Fehler sagt die Gruppe einmal, mit den Wallets, die er betrifft.
- _Übersicht_ zeigt das Wertdiagramm und je Chain die Wallets, ihren Bestand und den Wert am letzten Tag mit Kurs.
- _Nachweise_ zeigt die monatlichen Nachweise: den von Akash je Akash-Wallet, den von Filecoin Pay und einen Link zu den Aleph-Nachweisen, die zur Aleph-Integration gehören (#1019).

**Chains:**

- Cosmos SDK: Nym (Nyx) und Akash;
- EVM: Ethereum, Base, Arbitrum One, OP Mainnet und Polygon PoS;
- Bitcoin (siehe [Bitcoin](#bitcoin));
- Filecoin (siehe [Filecoin](#filecoin));
- NEAR (siehe [NEAR](#near));
- Monero, als importierte Datei (siehe [Monero](#monero)).

Die Tabelle der Chains steht in `packages/chains/src/registry.js`, die Namen in der App in `app/src/lib/wallets/chains.js`.

### Abrufen

**Eine Wallet** (_Synchronisieren_, das Symbol in ihrer Zeile): Die App schickt die Adresse an die Bridge, im Rumpf von `POST /<chain>/wallet`. Die Bridge fragt einen öffentlichen Knoten (siehe unten). Eine Wallet kann stattdessen einen eigenen https-Endpunkt nennen. Gelesen wird jedes Mal die ganze Geschichte. Was schon bekannt ist, wird übersprungen.

**Alle Wallets auf einmal** (_Alle … Wallets synchronisieren_):

- Belege ruft alle Wallets ab, die es über ihre Adresse liest, eine nach der anderen.
- Der Fortschritt steht in Prozent in der Karte und am Reiter _Integrationen_.
- Der Lauf geht weiter, wenn du woanders in Belege hinklickst. Nur Neuladen bricht ab. Was schon abgerufen ist, bleibt.
- Am Ende sagt die Karte, was kam: neue Buchungen, Buchungen ohne Kurs, Wallets, die nicht abrufbar waren.
- Ist Belege dann im Hintergrund und es kamen neue Buchungen, sagt es eine Mitteilung des Systems. Sie nennt nur Zahlen, nie Betrag, Name oder Adresse, denn sie kann auf dem gesperrten Bildschirm stehen. Um Erlaubnis fragt der Browser einmal, beim ersten Klick auf den Knopf.
- Eine Monero-Wallet ist nicht dabei. Ihr Verlauf ist eine Datei, die du importierst.

### Cosmos (Nym, Akash)

Die Bridge fragt den Knoten so:

- **Bewegungen:** über CometBFT-RPC `tx_search`, einmal nach `transfer.sender='<Adresse>'`, einmal nach `transfer.recipient='<Adresse>'`. 100 je Seite, älteste zuerst, nach Hash zusammengeführt.
- **Zeit:** `header` für die Zeit jedes Blocks.
- **Ältester Block:** `status` für den ältesten Block, den der Knoten noch hat.
- **Bestand:** REST `/cosmos/bank/v1beta1/balances/<Adresse>`.
- **Memo:** aus den Bytes der Transaktion. Ein Memo ist ein kurzer Text, den der Absender mitschickt.

Überweisung, Gebühr und Reward sind `transfer`-Ereignisse. Eine Delegation (Tokens, die du einem Validator zum Staking überlässt) ist keins. `DelegateCoins` meldet nur `coin_spent` und `coin_received`. Darum zählt so ein Paar ohne folgendes `transfer` ebenfalls als Bewegung. Auf Chains vor cosmos-sdk 0.44 zählt das `delegate`-Ereignis. Ihre Gebühr zahlt die Delegation per Transfer, darum findet die Absender-Abfrage sie (Issue #135).

### Akash: ältere Geschichte (Issue #105)

Jeder öffentliche Akash-Knoten ist gekürzt. Er kennt die Chain also erst ab einem späteren Block. Liegt der unterste Block des Knotens über 1, liest die Bridge alles davor aus dem Akash-Console-Indexer. Der Indexer liegt unter `console-api.akash.network`, wird vom Akash-Team betrieben, ist quelloffen und braucht keinen Schlüssel.

So geht die Bridge vor:

1. Sie holt die Transaktionen der Adresse (`/v1/addresses/<Adresse>/transactions/<skip>/<limit>`).
2. Dann holt sie jede einzeln per Hash (`/v1/transactions/<Hash>`), mit ihren dekodierten Nachrichten, Unterzeichnern und der Gebühr.
3. Aus den Nachrichten bucht sie: Überweisungen, Multi-Sends, IBC-Transfers hinaus und zurück, Delegationen, Escrow-Einzahlungen aus dem Bestand und Governance-Einlagen.
4. Dazu bucht sie die Gebühr jeder Transaktion, die die Adresse als Erste unterzeichnet hat (`packages/chains/src/akash-console.js`).

**Was fehlt:** Der Indexer hat keine Events. Er kennt darum keinen Betrag, der nur in einem Event steht. Das betrifft:

- abgehobene Rewards,
- die Rewards, die eine Delegation, Umdelegation oder Entdelegation nebenbei abhebt,
- Escrow-Rückzahlungen,
- Lease-Auszahlungen,
- authz-`MsgExec`.

Diese Transaktionen werden gezählt und auf der Wallet-Karte genannt. Der Bestandsabgleich zeigt die Lücke.

**Mit Archivknoten (#1029):** Trägst du bei der Wallet einen **Archivknoten** ein (Feld _Archivknoten_, `endpoints.archive`: ein CometBFT-RPC, der alle Blöcke hat), liest die Bridge diese Transaktionen aus dessen Blöcken. Einen öffentlichen Akash-Knoten mit allen Blöcken gibt es nicht (geprüft am 25.11.2026: alle RPC- und REST-Knoten der Chain-Registry, Lavender Five, PublicNode, Akashs eigener – der unterste Block liegt zwischen 26,9 und 29,7 Millionen). Es ist also dein eigener; ohne Eintrag fragt die Bridge keinen, und der Einwilligungstext („der Knoten, den du nennst“) deckt ihn ab.

- Je Transaktion holt sie ihren Block: `block` für die Bytes der Transaktionen (deren SHA-256 ist der Hash) und `block_results` für ihre Events. Ein Transaktionsindex ist dafür nicht nötig.
- Gebucht wird genau wie aus `tx_search`: Rewards (`reward`, Ertrag wie jeder Staking-Reward, #1027), Escrow-Rückzahlungen, die Rewards einer Entdelegation – anstelle dessen, was der Indexer von derselben Transaktion las. Eine Delegation, die der Indexer aus der Nachricht schon gebucht hatte, behält ihre Kennung (`reconcileSourceIds`).
- Nur Zahlen der Chain. Ein Block, den der Knoten nicht liefert, bleibt gezählt.

**Wechsel der Quelle:** Rückt das Fenster des Knotens weiter, kommt eine Transaktion, die zuerst vom Knoten kam, später unter einer anderen Kennung aus dem Indexer. Die App behält die Kennung, unter der sie gebucht wurde. Sie erkennt die Transaktion an gleichem Hash, gleicher Art und gleicher Menge (`reconcileSourceIds`).

**Geprüft am 27.09.2026:** Die Geschichte reicht bis März 2021 (Mainnet-2). Gebühren und Überweisungen stimmen mit den Events des Knotens überein. Reward-Beträge stehen im Indexer als 0.

### Rückfluss aus dem Unbonding (#1029)

Die Tokens, die eine Entdelegation zurückgibt, kommen ohne Transaktion. Die Chain zahlt sie am Ende des ersten Blocks aus, dessen Zeit die Fälligkeit der Entdelegation erreicht, mit einem `complete_unbonding`-Event (Delegator, Validator, Betrag).

- Die Fälligkeit steht im `unbond`-Event der Entdelegation. Den Block findet die Bridge über seine Zeit (Binärsuche über die Block-Header).
- Gebucht wird der Betrag des Events als Bewegung `stake`, erhalten von `not_bonded_tokens_pool` (_Rückfluss aus Staking_), ohne Hash: Kennung `unbonding:<Höhe>:<Validator>:<Asset>`, der Verwendungszweck nennt den Block. Alle Unbondings eines Validators, die im selben Block enden, sind ein Event und eine Buchung.
- Eine Entdelegation, die nur der Akash-Indexer kennt (ohne Events, ohne Fälligkeit), sucht die Bridge zu ihrer Zeit plus der Unbonding-Frist der Chain (`/cosmos/staking/v1beta1/params`). Gebucht wird nur ein Event, das dort steht.
- Der Block kommt vom Archivknoten, wenn einer eingetragen ist, sonst vom Knoten, dessen Fenster ihn vielleicht noch hat. Ein laufendes Unbonding ist keine Lücke; eines, dessen Block kein Knoten liefert, nennt die Wallet-Karte.
- Das gilt für jede Cosmos-Chain, auch Nyx.

### Akash: Burn-Mint (BME, #303)

Deployments, also gemietete Rechner bei Akash, werden in ACT bezahlt. ACT entsteht durch `MsgMintACT`: Dabei werden AKT verbrannt und ACT geprägt.

- So eine Transaktion ist ein Tausch AKT → ACT (_Tausch … über Akash BME_). Wie ein DEX-Tausch braucht sie keinen Beleg.
- Vom Knoten kommen beide Seiten aus den Events. ACT wird genannt, aber nicht gelistet.
- Aus dem Indexer kommen die verbrannten AKT aus der Nachricht. Die geprägten ACT stehen nur in den Events. Ihre Menge ist darum „unbekannt“.
- `MsgBurnACT` (ACT zurück zu AKT) wird aus dem Indexer nur gezählt, weil seine AKT nur in den Events stehen.

### Akash: eine Kraken-Auszahlung, die die Liste auslässt (#303)

Die Liste des Indexers zu einer Adresse kann eine Transaktion auslassen, zum Beispiel die erste Einzahlung von Kraken. Darum gibt die App der Bridge beim Synchronisieren Hashes mit. Es sind die Hashes ihrer Kraken-Auszahlungen im nativen Asset der Chain, zu denen es noch keine Wallet-Buchung gibt.

Die Bridge fragt den Indexer nach jedem dieser Hashes. Bewegt die Transaktion etwas dieser Wallet, bucht sie sie als eigene Umbuchung zur Auszahlung. Von den Auszahlungen verlassen nur diese Hashes die App, und nur an den Indexer, den sie ohnehin fragt.

### Akash: die Ankunft eines Tauschs aus einer anderen Chain

Ein Tausch in AKT über Skip Go / Osmosis endet mit einem IBC-Transfer, den ein Relayer unterzeichnet. Deine Wallet steht nur in den Daten des Pakets. Darum lässt die Liste des Indexers die Transaktion aus. Im Fenster des Knotens findet `tx_search` sie. Für die Zeit davor geht Belege so vor:

1. Beim Synchronisieren nennt die App der Bridge jeden gebuchten Tausch an diese Wallet, dessen Ankunft fehlt: die Zeit des Sendens und die Mindestmenge (`app/src/lib/wallets/cross-arrivals.js`).
2. Die Bridge sucht im Indexer den Block zu dieser Zeit (`/v1/blocks/<Höhe>`) und liest die Blöcke der nächsten 10 Minuten, höchstens 120 (`packages/chains/src/akash-arrivals.js`).
3. Jede erfolgreiche Transaktion darin, die ein IBC-Paket zustellt, liest sie per Hash. Gebucht wird sie nur, wenn das Paket diese Wallet als Empfänger nennt, AKT bringt und mindestens die Mindestmenge (höchstens das Doppelte, wie beim Abgleich).
4. Der Abgleich verknüpft dann beide Seiten als Tausch.

- **Grenzen:** höchstens 20 Tausche und 600 Anfragen je Abruf, 4 gleichzeitig. Was nicht drankam, folgt beim nächsten Abruf.
- **Nicht gefunden:** Die Karte der Wallet und die Buchung sagen es. Belege sucht erst wieder, wenn du _Noch einmal suchen_ drückst.
- **Doppelt zugestellt:** Oft stellen zwei Relayer dasselbe Paket zu. Beide Transaktionen gelten als erfolgreich, aber nur die erste bewegt etwas. Ein Paket (Zielkanal und Sequenz) zählt darum einmal: die früheste Transaktion nach Höhe, dann nach Platz im Block.
- **Nicht erkannt:** ein Paket, das die Chain annahm, dessen Transfer sie aber ablehnte. Der Bestandsabgleich zeigt es.
- **Was der Indexer sieht:** die Höhen und Hashes, nach denen die Bridge fragt, also auch, um welche Zeit du getauscht hast.

### Akash: monatlicher Verbrauchsnachweis (#305)

Bei Akash stellt kein Lieferant eine Rechnung. Im Reiter _Nachweise_, auf der Karte einer Akash-Wallet, erstellt _Verbrauchsnachweis erstellen_ deshalb je Monat einen Eigenbeleg (EB-JJJJ-NNN, wie bei Aleph). Ein Eigenbeleg ist ein Beleg, den du selbst ausstellst, wo kein fremder existiert.

Er führt auf:

- die Netzwerkgebühren mit ihren Hashes;
- die für ACT verbrannten AKT;
- den Verbrauch jedes Deployments.

So entsteht der Verbrauch eines Deployments:

- Der Knoten listet die Deployments eines Eigentümers mit ihrem Escrow, dem hinterlegten Guthaben (`/akash/deployment/v1beta4/deployments/list`). Der Indexer liefert die Blockzeiten.
- Die Chain führt je Deployment nur die Gesamtsumme, die an die Anbieter ging. Diese wird gleichmäßig über die Laufzeit verteilt. Gezählt wird der Anteil des Monats.
- ACT wird mit 1 USD bewertet (Akashs Burn-Mint), zum EZB-Kurs vom letzten Tag des Monats.

Der Nachweis wird ein Beleg. Er ist mit den Netzwerkgebühren des Monats verknüpft. Im DATEV-Export gehen diese Gebühren als eine Sammelbuchung je Wallet-Konto ein. Das lässt sich auf der Export-Seite abschalten. Die Bewertung ist mit der Steuerberatung abzustimmen.

### Akash: ACT-Konto (#305)

_ACT-Konto anzeigen_ auf der Karte einer Akash-Wallet zeigt Akash als Lieferantenkonto, Monat für Monat:

- aufgeladene ACT (Burn-Mint),
- Verbrauch der Deployments,
- Saldo.

Das Konto muss aufgehen: geprägt = Bestand jetzt (`uact`-Bestand laut Knoten) + Rest im Escrow + verbraucht.

Bei älteren Aufladungen steht die ACT-Menge nicht mehr auf der Chain. Was diese Aufladungen zusammen ergaben, folgt dann aus der Gleichung. Die Summe wird nach den verbrannten AKT auf sie verteilt.

In Euro gilt der Anschaffungswert:

- Eine Aufladung kostet, was ihre AKT gebucht wurden.
- Jedes ACT kostet den Durchschnitt aller Aufladungen.
- Verbrauch und Rest werden zu diesem Wert bewertet.

Ob die Aufladung als Anzahlung und erst der Verbrauch als Aufwand gebucht wird, entscheidet die Steuerberatung.

### EVM (Ethereum, Base, Arbitrum, Optimism, Polygon)

Ohne Alchemy-Schlüssel liest die Bridge EVM-Wallets bei Blockscout, ohne Schlüssel:

1. Zuerst muss der JSON-RPC-Proxy von Blockscout die Chain nennen (`…/api/eth-rpc`, `eth_chainId`). Nennt er eine andere, meldet die Bridge `WALLET_WRONG_CHAIN`. Kann er es nicht sagen, meldet sie `WALLET_CHAIN_UNVERIFIED`.
2. Dann fragt sie die Etherscan-kompatible API: `txlist`, `txlistinternal`, `tokentx`, `balance`, `tokenbalance`.
3. Blockscout liefert höchstens 10 000 Einträge am Stück. Darüber hinaus blättert die Bridge nach Startblock weiter. Bei Blockscouts Rate-Limit versucht sie es erneut.

Ohne Schlüssel beantwortet Blockscout nur wenige Abfragen je halbe Stunde und IP-Adresse. Beobachtet wurden etwa zehn. Ein Abruf braucht mindestens sechs. Danach kommt HTTP 429 (zu viele Anfragen).

Hat `pnpm setup:alchemy` einen Schlüssel abgelegt und nennt die Wallet keinen eigenen `api`-Endpunkt, liest die Bridge über Alchemy. Siehe [Alchemy](#alchemy) unten.

### Konten und Buchungen der Wallets

**Konten:** Es gibt eines je Wallet und Asset, mit der Chain als Quelle. Beispiele: _Wallet NYM ···w6d0y_, _Wallet USDC (Base) ···81efcf_. Eine EVM-Adresse ist auf jeder EVM-Chain dieselbe, darum steht die Chain dabei. Bestand und Stichtag funktionieren wie bei Kraken.

**Buchungen:** eine je Bewegung, zum Tageskurs. CoinGecko kommt zuerst, Kraken ist der Rückfall. Es gibt kein `prefer`, denn das ist keine Börsenbuchung.

So wird gebucht:

- **Gesendet oder empfangen:** Bewegung `transfer`. Die Buchung nennt die andere Adresse (`counterpartyAddress`). Ein Beleg ist nötig, außer die andere Adresse ist eine eigene Wallet.
- **Zwischen zwei eigenen Wallets:** Beide Seiten teilen den Hash als `txRef`. Das ist eine eigene Umbuchung (1360), gepaart über den Hash.
- **An eine eigene Wallet, die noch nicht abgerufen wurde:** ebenso eine eigene Umbuchung (1360), erkannt über die Adresse.
- **Die Gebühr, die diese Adresse zahlte** (auch bei einer fehlgeschlagenen Transaktion): Bewegung `fee`. Das ist eine Netzwerkgebühr. Die Transaktion ist der Beleg.
- **Staking-Ertrag** (vom Modul `distribution`): Bewegung `reward`. Kein Beleg, wie beim Ertrag einer Börse, und dasselbe vorgeschlagene Konto (2700, oder das aus den Einstellungen).
- **Delegation** (an `bonded_tokens_pool`): Bewegung `stake`, Art `crypto-stake`. Kein Beleg, die Tokens bleiben deine. **Nicht 1360:** Ihre Rückkehr nach dem Unbonding wird ohne Transaktion gebucht, wenn das Unbonding endet (#1029); ein Transitkonto ginge erst nach der Frist auf, und nie, wo der Block des Endes unbekannt ist. Das Konto entscheidet der Steuerberater.
- **IBC-Transfer hinaus** (zu einer anderen Cosmos-Chain): Bewegung `transfer`. Der Empfänger auf der anderen Chain ist die Gegenpartei. Ein Beleg ist nötig.

Jede Buchung hat eine Kennung (`sourceId`), damit sie nicht doppelt gebucht wird:

- Cosmos: `<hash>:m<msg>:e<event>.<n>:<asset>`;
- EVM: `<hash>:value`, `<hash>:erc20:<Vertrag>:<von>:<an>:<Wert>:<n>` oder `<hash>:internal:<i>`; über Alchemy `<hash>:internal:trace:<Adresse>`;
- Gebühr: `<hash>:fee`.

**Hash und Explorer:**

- `txRef` ist der Hash genau so, wie die Chain ihn angibt: bei Cosmos Hex in Großbuchstaben, bei EVM `0x` + Hex in Kleinbuchstaben.
- Krypto-Einzahlungen und -Auszahlungen bei Kraken tragen den Hash auf der Chain als `chainTxRef` (aus DepositStatus und WithdrawStatus). Darüber paaren sie sich mit der Wallet-Buchung desselben Hashes, gleich welche Euro-Beträge.
- Verweigert Kraken diese Listen, weil dem Schlüssel _Funds → Query_ fehlt, schreibt die Bridge das ins Log. Die Kraken-Karte sagt es auch.
- Buchungen, die importiert wurden, bevor es das gab, bekommen den Hash erst, wenn ein Abruf sie wieder erreicht. Wähl dafür einen früheren Starttag.
- Jede Buchung behält ihren Link in den Block-Explorer (`explorerUrl`). _Zahlungen_ zeigt _Im Block-Explorer ansehen_ und die _Gegenadresse_.

**Uhrzeit:** Buchungen behalten die Uhrzeit, wo die Quelle sie liefert (`bookedAt`: Kraken, eigene Wallets, CAMT `DtTm`). Angezeigt wird sie in deutscher Zeit. Jede Seite eines Tauschs nennt die andere (_Tausch → 128 USDC_).

### Was ausgelassen wird

**Ausgelassen, und Belege sagt es:**

- Denoms und Token, die nicht in der Liste der Chain stehen. Dazu gehören IBC-Gutscheine `ibc/…`, Factory-Denoms und ein ERC-20 außer dem gelisteten USDC und, auf Ethereum und Base, ALEPH, das die Wallet nie angefasst hat: ein Airdrop, Spam. Ein Vertrag kann sich nämlich „USDC“ nennen, ohne es zu sein.
- Einträge ohne Kurs. NYX zum Beispiel hat bei CoinGecko und Kraken keinen. Sie werden beim nächsten Abruf erneut versucht.
- Die ältere Geschichte eines gekürzten Knotens. Der Abruf sagt, ab welchem Tag der Knoten die Chain kennt. Belege ermittelt das, indem es nach Block 1 fragt. Ein Knoten, der aus einem Snapshot gestartet wurde, meldet in `/status` nämlich 0. Trag dann einen Archivknoten ein.

**Gar nicht gesehen:**

- Vesting.
- Bei Rollups (Base, Optimism, Arbitrum) die L1-Datengebühr. Die Etherscan-kompatible API von Blockscout meldet sie nicht.

Der Bestand zeigt die Wahrheit. Gehen die gebuchten Mengen nicht darin auf, sagt die Wallet-Karte das (_Gebucht …, Bestand …_). Dann schaut sich ein Mensch das an.

### Token ohne Kurs und Fake-Token

**Token, die niemand bewertet.** Wurden alle Quellen gefragt und keine kennt einen Token, merkt sich der Abgleich das 30 Tage lang nach Chain und Vertrag (versiegelte Einstellungen, `unpricedTokens`) und fragt nicht mehr für jede seiner Buchungen. Die Buchungen bleiben erhalten, ohne Kurs. Hatte ein Token nur am Block einer Buchung keinen Pool, merkt sich Belege nur diesen Block: Für eine spätere Buchung wird gefragt, denn inzwischen kann es einen Pool geben. Eine Quelle, die nicht erreichbar war, wird nie als „kein Kurs“ gemerkt und beim nächsten Abgleich wieder gefragt; eine Buchung mit Kurs behält ihn solange. _Kurs abrufen_ fragt immer. Die Bridge schreibt für einen solchen Token eine Zeile mit der Zahl der Fragen ins Protokoll. Dass jemand anderes einen Token bewegt hat (`movedByOther`), ist kein Grund, ihn zu überspringen: Auch ein echter Token kann über eine Freigabe bewegt werden.

**Einen Token als Fake markieren.** Das Detail einer Zahlung bietet _Als Fake-Token markieren_ für die Übertragung ohne Kurs eines Tokens an, der nicht in der Liste der Chain steht. Markiert wird nach Chain und Vertrag, nie nach Symbol, denn Symbole werden nachgeahmt (versiegelte Einstellungen, `matching.fakeTokens`). Alle Übertragungen dieses Vertrags sind dann `token-spam`: Es wird kein Kurs gefragt, kein Beleg gebraucht, und sie fehlen in Exporten, Beständen und Salden. Die Seite eines Tauschs bleibt in den Büchern. Die Liste der Zahlungen lässt sie weg und zeigt sie unter dem Filter _Fake-Token_; dort lässt sich die Markierung auch zurücknehmen. Belege **schlägt** sie nur **vor** – bei einem Token, der hereinkam, nicht gelistet ist, keinen Kurs hat und durch nichts erklärt ist – und entscheidet nie selbst: Es könnte ein echter Eingang sein. Vor dem Bestätigen steht dort, wie viele Buchungen betroffen sind und welche exportierten Monate welche davon enthalten. Ein fertiger Export wird nicht geändert; der nächste Vergleich mit ihm nennt die Markierung als Grund.

### Staub und ähnlich aussehende Adressen

Ein Eingang, der zum Tageskurs weniger als einen Cent wert ist, ist Staub. Er braucht keinen Beleg (`crypto-dust`, Abzeichen _Staub_). Sein Betrag steht als `< 0,01 EUR` da statt als `0,00 EUR`.

So arbeitet Adressvergiftung: Jemand erzeugt eine Adresse, die so beginnt und endet wie eine, die du nutzt. Von ihr schickt er einen winzigen Betrag. Dann steht sie in der Historie neben der echten. Beim nächsten Senden kopiert man vielleicht die falsche.

Belege warnt davor. Teilt die Absenderadresse die ersten und letzten vier Zeichen mit einer anderen Adresse, nennt die Buchung diese Adresse und zeigt eine Warnung. Gezählt wird nach `0x` bzw. nach dem Bech32-Präfix. Verglichen wird mit deinen eigenen Wallets und mit der Gegenseite jeder Wallet-Buchung, die kein Staub ist (`matching/dust.js`). Zwei fremde Adressen teilen diese Zeichen etwa einmal in vier Milliarden.

### Was der Knoten sieht

Der Knoten sieht die Adresse und die IP-Adresse des Macs. Das passiert nur bei _Synchronisieren_. Der Einwilligungsbildschirm nennt es unter _Blockchain-Abfrage_.

Alchemy ordnet die Abfragen zudem dem Alchemy-Konto zu, dessen Schlüssel es ist. Fragt die Bridge Alchemy nach einem Uniswap-Pool, sieht Alchemy den Token-Vertrag und den Block.

Das Protokoll der Bridge nennt Zahlen, nie eine Adresse oder einen Betrag.

### Tausch über eine DEX (Issue #115)

Eine DEX ist eine Tauschbörse, die als Programm auf der Chain läuft. Ein Router ist der Vertrag, über den ein Tausch dort läuft.

Ein Tausch sieht so aus: In einer Transaktion gibt eine eigene EVM-Wallet ein Asset und bekommt ein anderes. Zum Beispiel geht ein Token an einen Router, und ETH kommt als interne Transaktion zurück.

- Die gebuchten Seiten werden _Tausch_ (Bewegung `trade`, Art `crypto-swap`). Die Transaktion im Block-Explorer ist ihr Beleg.
- Der Verwendungszweck nennt beide Seiten und den Router. Beispiel: „Tausch: 30.000 XYZ (nicht gelistet) → 0,143 ETH über MetaMask Swap (Router) · Gas 0,00018 ETH“.
- Die Gasgebühr bleibt eine eigene Buchung (Netzwerkgebühr, kein Beleg). Sie nennt den Tausch, für den sie bezahlt wurde.
- Zwei gebuchte Seiten gehören über den Hash als _Tausch_ zusammen.
- Bekannte Router und WETH werden benannt (`KNOWN_EVM_CONTRACTS` in `packages/chains/src/registry.js`). Andere Verträge bleiben „Vertrag“.

**Ein Token, der nicht in der Liste der Chain steht:**

- Er wird mit seiner eigenen Angabe benannt und markiert.
- Er wird **auf einem eigenen Konto gebucht**, sobald die Wallet ihn selbst gesendet hat oder der Aufrufer seinen Vertrag nennt. Ein nur empfangener Token (ein Airdrop) wird nicht gebucht.
- Bewertet wird er über seinen **Vertrag** bei CoinGecko, sonst über seinen Uniswap-Pool (siehe [Der Kurs eines Tages](#der-kurs-eines-tages)). Nie über das Symbol, das er sich gibt.
- Unter dem Symbol eines gelisteten Assets (ETH, USDC, USDT, DAI, WBTC, …) oder eines schon gebuchten Tokens wird er nie gebucht.
- Sein Bestand wird mit den anderen gelesen (Alchemy `alchemy_getTokenBalances`, Blockscout `tokenbalance`).
- Der Monatsauszug gibt ihm einen eigenen Abschnitt mit der Überschrift „XYZ (laut Token-Vertrag)“, darunter sein Vertrag. Bewertet wird er über diesen Vertrag.
- Ohne Kurs wartet er als „ohne Kurs“. Beim nächsten Abruf wird er erneut versucht.

Steuerlich ist ein Tausch Veräußerung und Anschaffung zum Tageswert. Das klärst du mit dem Steuerberater.

### Tausch über einen Tauschdienst (Issue #1115)

Asset A geht von einer eigenen Wallet an einen Tauschdienst ohne Konto, und kurz danach kommt Asset B auf einer anderen eigenen Wallet an. Das sind zwei Transaktionen, oft auf zwei Chains, ohne gemeinsamen Hash. Mit _Als Tausch verknüpfen …_ werden die beiden Seiten ein Tausch (`matching.ownSwaps` in den versiegelten Einstellungen). Bewertet wird er **einmal, aus einer Seite**:

- Standardmäßig aus dem liquideren Asset mit Marktkurs: BTC, dann ETH, dann USDC, USDT, DAI, EURC; zwischen anderen aus dem, was ankam. Eine Seite ohne Marktkurs bewertet nie. _Wert aus dieser Seite nehmen_ an der anderen Seite wechselt sie (`matching.swapValueFrom`).
- Beide Seiten tragen diesen Euro-Wert. Der Kurs der anderen Seite ist daraus abgeleitet – Wert geteilt durch ihre Menge – und als `source: 'swap'` markiert, mit der bewertenden Buchung als `ref`: _aus dem Tausch abgeleitet (kein Marktkurs)_. Eine Seite ohne Kurs („Kurs fehlt“) bekommt so einen. Ihr eigener Marktkurs bleibt in der Bewertung erhalten (`market`); Seite wechseln oder Verknüpfung lösen braucht keine neue Abfrage.
- Ein von Hand eingetragener Kurs geht immer vor. Ein Abruf behält den Tauschwert wie einen Kurs von Hand; der Abgleich danach zieht die abgeleitete Seite nach, wenn sich der Wert der bewertenden Seite ändert. Ist die Verknüpfung gelöst, gilt wieder der Marktkurs, oder „Kurs fehlt“ für _Kurs abrufen_.
- Netzwerkgebühren bleiben eigene Buchungen.

Das folgt der üblichen Lesart eines Tauschs als Veräußerung zum Wert dessen, was zum Zeitpunkt des Tauschs ankam. **Ob das die Methode für eure Bücher ist, bestätigt der Steuerberater.** Tauschvorgänge aus einem IBC-Memo (#170) und DEX-Tausch in einer Transaktion behalten ihre eigenen Regeln (`app/src/lib/wallets/swap-value.js`).

### Beleg eines Tauschs über einen Tauschdienst (Issue #1115)

Die Bestätigungsmail des Dienstes, per Mailabruf als Beleg importiert, ist der Beleg beider Seiten eines verknüpften Tauschs.

- Ist sie einer Seite zugeordnet, bietet das Detail _Beleg auch für die andere Seite_ an. Dann hängt sie auch an der anderen Seite (jeweils neben der anderen, Grund _Tauschbeleg_; als Teilzahlungen zählt das nicht).
- Nennt die Mail die Mengen – „0,5 XMR“ gesendet, „0,0012 BTC“ erhalten, mit Komma oder Punkt, das Kürzel davor oder dahinter –, liest Belege sie **im Browser** aus Betreff und Text und vergleicht sie mit den Mengen der beiden Seiten, auf die Stellen genau, die die Mail nennt (gerundet oder abgeschnitten).
- Das Detail sagt, ob beide stimmen, nur eine Seite genannt ist oder eine abweicht (_Mail und Buchung weichen ab: Mail 0,0015 BTC, gebucht 0,0012 BTC_).
- Für diesen Abgleich geht nichts aus dem Browser – keine Bridge, kein Sprachmodell (`app/src/lib/wallets/swap-receipt.js`).

### Tausch über einen Tauschdienst: Vorschlag (Issue #1115)

Asset A geht von einer eigenen Wallet an einen Tauschdienst ohne Konto, kurz danach kommt Asset B auf einer anderen eigenen Wallet an. Das sind zwei Transaktionen ohne gemeinsamen Hash. Das Detail beider Seiten fragt dann: _Sieht nach einem Tausch aus: 0,5 XMR → 0,0012 BTC, 20 Min. später auf Wallet BTC_.

- _Ja, ist ein Tausch_ verknüpft die beiden wie _Als Tausch verknüpfen …_.
- _Nein_ – das Paar wird nicht wieder vorgeschlagen (`matching.notSwaps`).
- Ohne dich wird nichts verknüpft.

Vorgeschlagen wird ein Paar, wenn alles zutrifft:

- Beide Seiten liegen auf eigenen Wallets, auf verschiedenen Konten, mit verschiedenen Assets; eine geht hinaus, eine kommt herein; keine ist eine Gebühr, keine ist schon mit etwas verknüpft.
- Die eingehende Seite kommt höchstens sechs Stunden nach der ausgehenden an (zehn Minuten früher gelten als Uhrenunterschied zweier Chains).
- Haben beide einen Euro-Wert zum eigenen Kurs, liegen sie höchstens 15 % auseinander – außer die ausgehende Seite ging an eine Adresse, an die schon ein verknüpfter Tausch ging (die Einzahlungsadresse des Dienstes).
- Es ist für beide Seiten das einzige solche Paar. Zwei mögliche Eingänge ergeben keinen Vorschlag: dann von Hand verknüpfen (`app/src/lib/wallets/swap-suggest.js`).

### Über Chains hinweg

Wechseln Tokens die Chain, hat jede Seite eine eigene Transaktion mit eigenem Hash. Der gemeinsame Hash paart sie also nicht (Issue #98).

**IBC-Transfer:** Er nennt seinen Empfänger auf der anderen Chain. Belege sucht den Empfänger unter deinen Wallets auf dieser Chain, erkannt am Bech32-Präfix der Adresse. Ist er deiner, ist der Transfer eine eigene Umbuchung (1360). Die Tokens kommen dort meist als `ibc/…`-Gutschein an. Der wird nicht gebucht.

**Bridge zwischen eigenen EVM-Wallets:** Eine Bridge ist hier ein Dienst, der Tokens von einer Chain auf eine andere bringt. Belege paart die beiden Seiten nur, wenn alles davon zutrifft:

- Der Eingang ist eine interne Transaktion, kommt also vom Bridge-Vertrag.
- Der Ausgang liegt auf einer anderen Chain und betrifft dieselbe Kryptowährung.
- Der Eingang kommt 0 bis 8 Tage nach dem Ausgang. Eine Auszahlung von L2 nach L1 dauert 7 Tage.
- Die empfangene Menge ist höchstens die gesendete und mindestens 97 % davon.
- Jede Seite hat nur die andere als Partner.

Sonst bleibt es eine Rückfrage. _Keine Umbuchung_ hält ein Paar auseinander. Ein Paar erscheint unter _Gehört zusammen mit_ als _Umbuchung · über Bridge_.

**Von Hand:** Für alles, was die Regeln nicht finden. Beispiele: eine andere Bridge, ein nicht synchronisiertes Konto, die Auszahlung einer Börse aufs Bankkonto.

- In der Zahlung wählst du _Kein fremder Beleg … → Als Gegenbuchung verknüpfen …_.
- Belege listet Buchungen auf anderen Konten, in die andere Richtung, innerhalb eines Monats. Der nächste Betrag steht zuerst. Es gibt eine Suche.
- Das Paar liegt versiegelt in den Abgleich-Einstellungen (`ownTransfers`) und gilt bei jedem Lauf. Es wird eine eigene Umbuchung (1360), auf beiden Seiten steht _Umbuchung · von dir verknüpft_.
- _Verknüpfung lösen_ macht es rückgängig und hält das Paar künftig auseinander.

Eine Netzwerkgebühr teilt den Hash ihrer Buchung und erscheint als _Gebühr dazu_. Das erklärt die Gebühr. Es erklärt nicht, woher die Coins der Buchung kamen oder wohin sie gingen.

### Alchemy

Alchemy ist ein Anbieter, der Knoten für EVM-Chains betreibt. Mit einem Alchemy-API-Schlüssel liest die Bridge EVM-Wallets dort statt bei Blockscout.

**Einrichten:** mit `pnpm setup:alchemy`.

- Du gibst den Schlüssel verdeckt ein.
- Zur Prüfung fragt das Setup `eth_chainId` auf jedem Netz.
- Der Schlüssel liegt im Schlüsselbund, Dienst `belege-bridge`, Konto `alchemy`.
- Beim nächsten Aufruf behält Enter den Schlüssel, `-` löscht ihn.

**Wohin gefragt wird:** `https://<netz>.g.alchemy.com/v2/<schlüssel>`, mit den Netzen `eth-mainnet`, `base-mainnet`, `arb-mainnet`, `opt-mainnet` und `polygon-mainnet`.

**Wo der Schlüssel steht:**

- Die Bridge liest ihn bei jedem Abruf aus dem Schlüsselbund. Ein Neustart ist nicht nötig.
- Er steht nur in der Adresse der Anfragen an Alchemy. Er steht nie in einer Protokollzeile, einer Fehlermeldung, einer Antwort oder in der App.
- `GET /chains` sagt nur `alchemy: true` oder `false`.

Eine Wallet mit eigenem `api`-Endpunkt wird dort gelesen, nie über Alchemy. _Integrationen → Eigene Wallets_ sagt, welche Quelle gilt. Ohne Schlüssel sagt es, wie man einen einrichtet.

**Was gefragt wird.** Die Bridge fragt per JSON-RPC. Mehrere Aufrufe gehen als ein Batch hinaus, höchstens 50 auf einmal.

1. `eth_chainId`: Der Endpunkt muss die Chain bedienen. Sonst meldet die Bridge `WALLET_WRONG_CHAIN` und fragt nichts weiter.
2. `alchemy_getAssetTransfers`, einmal mit `fromAddress`, einmal mit `toAddress`. Beides in einem Aufruf hieße „von und an zugleich“. Die Parameter:
   - Kategorien `external`, `erc20` und `internal`. `internal` nur, wo Alchemy sie anbietet: Ethereum, Base, Polygon.
   - `withMetadata: true` für die Blockzeit, `excludeZeroValue: true`, `order: asc`, `maxCount: 0x3e8`.
   - Danach `pageKey` für die nächste Seite. Er gilt 10 Minuten.
3. Für jede Transaktion, in der eine Überweisung die Adresse als Absender nennt:
   - `eth_getTransactionByHash`: Wer schickte sie wirklich? Ein Token kann per `transferFrom` in der Transaktion eines anderen gehen. Die kostet uns kein Gas.
   - `eth_getTransactionReceipt`: das Gas (`gasUsed × effectiveGasPrice`) und `status`.
4. Transaktionen der Adresse, die nichts bewegten, stehen in keiner Überweisungsliste. Beispiele: eine fehlgeschlagene, eine Freigabe, ein Claim, der nur etwas hereinbrachte. Der Nonce zählt jede davon. So findet die Bridge sie:
   - Sie fragt `eth_blockNumber` und `eth_getTransactionCount` am Kopf der Chain.
   - Zählt er mehr, als bekannt sind, fragt sie zuerst nach den Transaktionen, die einen gelisteten Token hereinbrachten (`eth_getTransactionByHash`). Eine Zahlung, die der Zahlende nur unterschrieben hat (EIP-3009) und die diese Adresse selbst einreichte, kostet diese Adresse das Gas. Davon kann es beliebig viele geben.
   - Steigt der Zähler danach noch stärker, als die bekannten Transaktionen erklären, schneidet sie den Blockbereich in 16 Teile. An jedem Schnitt fragt sie den Zähler (ein Batch). Das wiederholt sie, bis einzelne Blöcke übrig sind.
   - `eth_getBlockByNumber` mit Transaktionen findet sie. `eth_getTransactionReceipt` liefert ihr Gas.
   - Höchstens 300 solche Blöcke je Abruf. Darüber meldet die Bridge `WALLET_TOO_MANY`.
5. Für Wert aus der Transaktion eines anderen: `eth_getTransactionReceipt` (im Batch). Eine zurückgesetzte Transaktion bucht nichts. Alchemy listete keine zurückgesetzten Transaktionen. Es sagt aber nicht, dass es das nie tut.
6. Eine Quittung ohne `status` stammt von vor Byzantium (Ethereum-Block 4 370 000, Oktober 2017). Sie sagt nicht, ob die Transaktion durchging. Blockscout weiß es aus seinen Traces. Über Alchemy gilt:
   - Das Gas wird gebucht, denn gezahlt ist es so oder so.
   - Der Wert wird nicht gebucht.
   - Das Ergebnis zählt solche Transaktionen (`unknownStatus`, im Protokoll der Bridge als _without a receipt status_).
   - Für so alte Geschichte rufst du über Blockscout ab (eigener `api`-Endpunkt).
7. `eth_getBalance` und `alchemy_getTokenBalances` für die gelisteten Verträge und die nicht gelisteten, die gebucht werden (100 Verträge je Aufruf). Nach einem nie angefassten Token wird nicht gefragt.

**Compute Units.** Alchemy berechnet jedem Aufruf Compute Units, im Batch jedem einzeln:

- `eth_chainId` 0,
- `eth_blockNumber` 10,
- `alchemy_getAssetTransfers` 120,
- die übrigen hier 20.

Eine kostenlose App bekommt 300 pro Sekunde, gemessen über einen Token-Bucket von zehn Sekunden (Alchemys Doku, _Compute unit costs_ und _Throughput_). Ein Batch mit 50 Quittungen kostet 1000 auf einmal. Darum gilt:

- Die Bridge verbraucht höchstens 250 pro Sekunde, bis zu vier Sekunden im Voraus.
- Vor einem Aufruf, der mehr verbrauchen würde, wartet sie.
- Ein Batch wird so geschnitten, dass er nie mehr kostet.
- Das Budget des Schlüssels teilt sich alles, was ihn nutzt. Was Alchemy trotzdem mit 429 ablehnt, geht erneut hinaus. Nur die abgelehnten Aufrufe gehen neu, nach 1, 2, 4, 8, 16 und 16 Sekunden. Danach meldet die Bridge `WALLET_ALCHEMY_RATE_LIMIT`.

Eine Wallet mit vielen Transaktionen braucht darum etwas Zeit: etwa eine Sekunde je sechs gesendete Transaktionen.

Symbole und Nachkommastellen kommen aus der Liste der Bridge. Sie kommen nie aus Alchemys `asset` oder `rawContract.decimal`, denn das sagt der Token über sich selbst.

**Kennungen, und ein Wechsel der Quelle.** Wechselst du zwischen Blockscout und Alchemy, soll nichts doppelt gebucht werden.

- Alchemys Antworten werden in die Listen von Blockscout umgeformt. Derselbe Code macht dann Einträge daraus.
- Darum bekommen Wert (`<hash>:value`), Gas (`<hash>:fee`) und Token-Überweisung auf beiden Wegen dieselbe Kennung. Die Kennung einer Token-Überweisung ist `<hash>:erc20:<Vertrag>:<von>:<an>:<Wert>:<n>`. Blockscouts `tokentx` nennt keinen Log-Index, also nutzt keine Seite den von Alchemy.
- Eine Wallet erst über Blockscout und dann über Alchemy abgerufen, oder umgekehrt, bucht also nichts doppelt. Geprüft an einer ausgedachten Chain, gelesen über beide Fakes.

Bei einer internen Überweisung geht das nicht:

- Blockscout zählt sie nach ihrer Stelle unter allen Aufrufen der Transaktion (`index`).
- Alchemy zählt sie nach ihrer Trace-Adresse unter denen, die Wert bewegten (`uniqueId` `<hash>:internal:<trace>`).
- Keins lässt sich aus dem anderen berechnen.

Alchemys interne Überweisung bekommt deshalb eine eigene Kennung, `<hash>:internal:trace:<trace>`. Sie gleicht nie einer von Blockscout. Die App paart dann einen eingehenden Eintrag, dessen Kennung nicht gespeichert ist, mit einer gespeicherten Buchung. Diese muss passen in Transaktion, Art (Gas, Wert, Token, intern), Menge und Gegenadresse, und kein eingehender Eintrag darf sie schon nennen. Jede gespeicherte Buchung wird nur einmal gepaart. Die App behält die gespeicherte Kennung (`reconcileSourceIds` in `app/src/lib/wallets/wallet-sync.js`).

**Fehler:**

- 401 → `WALLET_ALCHEMY_AUTH`. Führ `pnpm setup:alchemy` erneut aus.
- 403 → `WALLET_ALCHEMY_DENIED`. Mögliche Gründe: Das Netz ist in der Alchemy-App nicht freigeschaltet, das Kontingent ist aufgebraucht, oder die App ist inaktiv. Die Meldung zitiert Alchemy, ohne Links.
- HTTP 429, oder ein Eintrag mit Fehlercode 429 im Batch (ein Batch antwortet immer mit 200): Die Bridge wiederholt bis zu sechsmal, wie oben beschrieben. Danach meldet sie 429 `WALLET_ALCHEMY_RATE_LIMIT`.
- Jede andere Ablehnung → `WALLET_ALCHEMY` mit Alchemys Code.
- Sagt eine Ablehnung mit 429, dass das Monatskontingent der App aufgebraucht ist (_capacity limit_, _monthly_), wiederholt die Bridge nicht: Warten hilft erst im nächsten Monat. Sie meldet 429 `WALLET_ALCHEMY_QUOTA`.
- Eine Antwort mit HTTP 200, die kein JSON ist (eine Webseite, ein leerer Körper), ist nie eine leere Antwort. Nach einem zweiten Versuch meldet die Bridge `WALLET_NOT_JSON`, mit der Art (`bodyKind`: `html`, `empty`, `text`, `broken`), nie mit dem Körper selbst.
- Eine Antwort, die größer ist, als die Bridge auf einmal liest (32 MiB), meldet sie als `WALLET_TOO_LARGE`, ohne erneut zu fragen. Darum fragt die Bridge volle Blöcke (`eth_getBlockByNumber` mit Transaktionen) höchstens vier je Anfrage ab: Ein Block von heute ist bis etwa ein Megabyte groß, und fünfzig davon lagen über der Grenze.
- In der App steht zu jedem dieser Codes ein Satz, der sagt, was zu tun ist (`integrationen.wallets.errors`). Liefert ein Abruf keine einzige Bewegung, obwohl die Wallet schon Buchungen aus dieser Quelle hat, gilt er als fehlgeschlagen (`WALLET_NOTHING_READ`) und ändert nichts.

**Lücken:**

- Auf Arbitrum und Optimism hat Alchemy keine Kategorie `internal`. Dort liest die Bridge `txlistinternal` weiter bei Blockscout, mit dessen `eth_chainId`-Prüfung. Das sind zwei Anfragen je Abruf statt sechs oder mehr.
- Die L1-Datengebühr der Rollups fehlt weiterhin. Die Quittungen von Base und Optimism nennen sie (`l1Fee`). Sie zu nehmen, würde aber den Betrag von Gebühren ändern, die schon über Blockscout gebucht sind. Das kommt in einem späteren Schritt.
- Manchmal zeigt der Nonce eine Transaktion, deren Block aber keine Transaktion der Adresse enthält. Das passiert bei einer Smart-Contract-Wallet, deren Nonce Vertragserzeugungen zählt. So eine Transaktion wird übergangen.

**Geprüft am 26.09.2026 an Alchemys Dokumentation:** die fünf Endpunkt-Hosts, die Parameter, die Kategorien, die Netze mit `internal`, die Seitengröße 1000, die Batch-Grenze und die Fehlerformen. Die Fehlerformen sind: 401 `-32600` _Must be authenticated!_, 403, 429 mit Code 429, `-32601` _Unsupported method_, `-32602` _invalid … argument_. Außerdem geprüft: Jeder Host antwortet, und ein ausgedachter Schlüssel bekommt genau diese 401-Antwort.

**Durch echte Aufrufe geprüft**, auf Ethereum Mainnet, mit echtem Schlüssel, nur für eine öffentliche Burn-Adresse:

- `alchemy_getAssetTransfers` samt zweiter Seite per `pageKey`;
- `rawContract.value` und `blockNum` als Hex, `metadata.blockTimestamp` als ISO;
- `uniqueId` als `<hash>:external`, `<hash>:log:<n>` und `<hash>:internal:<trace>` mit Unterstrichen (`3_0`, `0_3_0`; 2000 Kennungen, alle verschieden);
- Quittungen und Transaktionen in Hex;
- ein Batch, als Array beantwortet;
- `eth_getTransactionCount` an einem alten Block;
- `alchemy_getTokenBalances` mit auf 66 Zeichen aufgefüllten Beständen.

Das Fake für die Tests (`bridge/test/support/fake-alchemy.js`) antwortet in diesen Formen. Es ist so streng wie die dokumentierte API bei Methodennamen, Anzahl und Typen der Parameter. Ein String `"true"` statt eines Booleans wird zum Beispiel abgelehnt.

**Nicht gesehen:** eine zurückgesetzte Transaktion in den Überweisungslisten (etwa 400 angesehen) und eine Quittung von vor Byzantium über Alchemy. Beides ist oben trotzdem behandelt.

### Bitcoin

Eine Bitcoin-Wallet verteilt ihr Guthaben auf viele Adressen und schickt Wechselgeld an neue. Belege liest sie darum nicht über eine einzelne Adresse. Es liest sie über den **erweiterten öffentlichen Schlüssel** des Kontos. Aus ihm lassen sich alle Adressen ableiten, aber nichts ausgeben.

Belege nimmt:

- einen **zpub** (native SegWit, Adressen `bc1q…`),
- einen **ypub** (Adressen `3…`),
- einen **xpub**. Wallets geben einen xpub für mehr als eine Adressart heraus. Darum fragt Belege bei einem xpub nach der Art: `bc1q…` oder `1…`.

Du kannst mehrere Bitcoin-Wallets nebeneinander führen, jede mit ihrem eigenen Schlüssel.

**In der App eingetragen** ([#1203](https://github.com/Le-Space/belege/issues/1203)), unter _Integrationen → Eigene Wallets → Bitcoin_:

- Belege prüft Form und Prüfsumme. Eine Seed-Phrase oder einen privaten Schlüssel lehnt es ab und speichert ihn nicht.
- Der Schlüssel liegt mit Adressart und Vorausschau unter dem Fingerabdruck der Wallet (`btc-` + 8 Hex-Zeichen aus dem SHA-256 des Schlüssels) in der Einstellung `wallets/bitcoin-keys`. Nur der Inhaber öffnet sie ([keys.de.md](keys.de.md#mitglieder)).
- Bei jedem Abruf schickt die App den Schlüssel dieser einen Wallet im Rumpf der Anfrage. Die Bridge vergleicht ihn mit dem Fingerabdruck (`WALLET_KEY_MISMATCH`), liest damit und behält ihn nirgends.
- Denselben Schlüssel zweimal lehnt Belege ab, auch wenn er mit einem anderen Präfix geschrieben ist.
- **Entfernst du die Wallet, wird ihr Schlüssel aus den Einstellungen gelöscht.** Die Buchungen bleiben. Ältere Stände der Einstellung bleiben im Protokoll der Datenbank, versiegelt für den Inhaber.
- **Mitglieder** sehen die Wallet und ihre Buchungen, nicht den Schlüssel. Das Gerät eines Mitglieds kann so eine Wallet weder lesen noch entfernen: Das Gerät des Inhabers liest sie, und die Zeile der Wallet sagt das.
- **Eine ältere Bridge** kennt den Parameter nicht. In ihrer Antwort fehlt `keyFrom: 'request'`. Dann wird nichts gebucht, und die App bittet, die Bridge zu aktualisieren.
- **Eine gehostete Bridge** braucht dafür keinen eigenen Bitcoin-Schlüssel: Er kommt mit jedem Abruf.

**Oder im Schlüsselbund der Bridge**, höchstens ein Schlüssel:

- `pnpm setup:bitcoin` legt ihn in den Schlüsselbund bzw. die Windows-Anmeldeinformationsverwaltung (Konto `bitcoin`, JSON `{ key, type }`, dazu `lookAhead`, wenn es nicht 20 ist). `BITCOIN_XPUB` aus der `.env` wird einmal angeboten.
- Die App kennt die Wallet dann nur über den Fingerabdruck des Schlüssels. Du übernimmst ihn unter _Integrationen → Eigene Wallets → Bitcoin → Schlüssel aus der Bridge übernehmen_.
- Bei jedem Abruf prüft die Bridge den Fingerabdruck. So bucht ein ausgetauschter Schlüssel nicht auf das alte Konto (`WALLET_KEY_CHANGED`).
- Eine so angelegte Wallet nutzt weiter diesen Schlüssel; in der App eingetragene Wallets rühren ihn nicht an. Soll er in die App, entferne die Wallet und füge sie mit dem Schlüssel neu hinzu: Ihre Buchungen bleiben.

**Adressen:** Die Bridge leitet sie selbst ab, `/0/i` für den Empfang und `/1/i` für Wechselgeld. Sie hört auf, wenn 20 in Folge unbenutzt sind. Jede Adresse fragt sie bei einer Esplora-API ab:

- voreingestellt `mempool.space/api`,
- als Alternative `blockstream.info/api`,
- oder eine eigene.

Diese API sieht all diese Adressen von derselben IP. Sie kann daraus schließen, dass sie zusammengehören. Auch mehrere Wallets werden von derselben IP gelesen; sie kann also auch die miteinander verknüpfen. Der Einwilligungsbildschirm nennt das unter _Blockchain-Abfrage_. Eine eigene Esplora vermeidet beides.

**Vorausschau:** Die 20 (BIP44) passt für eine Wallet-App. Ein Dienst, der jeder Rechnung eine eigene Adresse gibt, lässt längere Lücken. Nach 20 Rechnungen in Folge, die niemand in Bitcoin bezahlt hat, endet die Suche vor der nächsten Adresse. Dann fehlen diese Zahlung und alle späteren, ohne Meldung.

- Für so eine Wallet stellst du eine höhere Zahl ein, 20 bis 200: beim Hinzufügen oder später unter _Bezeichnung, Konto, Kostenstelle_ im ⋯-Menü der Wallet, für den Schlüssel im Schlüsselbund mit `pnpm setup:bitcoin`. Enter behält den hinterlegten Schlüssel, dort, du kannst den Befehl also nur dafür noch einmal ausführen.
- Die Zahl gilt für die Empfangsadressen. Beim Wechselgeld bleibt es bei 20.
- Wallet und Konto bleiben dieselben. Der nächste Abruf bucht nach, was gefehlt hat, denn jeder Abruf liest die ganze Geschichte.
- Jede Adresse ist bei jedem Abruf eine Anfrage, bei einer öffentlichen API etwa eine Sekunde. Mit 100 sind es mindestens 120 Anfragen, grob drei Minuten.
- Werden einmal mehr Rechnungen in Folge nicht in Bitcoin bezahlt, als die Zahl erlaubt, stell sie höher.

**Eine öffentliche API begrenzt Anfragen.** Lehnt sie ab, nachdem sie schon geantwortet hat (429, 5xx, keine Antwort), wartet die Bridge 15, 30 und dann 60 Sekunden. Erst danach gibt sie mit `WALLET_RATE_LIMIT` auf (`packages/chains/src/esplora.js`). Auf die Zahl der Transaktionen des Absenders und die Blockhöhe wartet sie nicht: Ein Abruf kommt ohne sie aus.

**Buchungen:** aus Sicht der ganzen Wallet (alle ihre Adressen zusammen), nur bestätigte Transaktionen.

- **Alle Inputs von uns:** gesendet. Die Gebühr ist eine eigene Buchung (`<txid>:fee`). Der Rest ging an andere (`<txid>:value`). Wechselgeld an eigene Adressen ist keine Buchung. Eine Transaktion nur zwischen eigenen Adressen ist nur ihre Gebühr.
- **Kein Input von uns:** empfangen, was an unsere Adressen ging.
- **Einige Inputs von uns** (Payjoin, Coinjoin): eine Buchung mit der Nettoänderung, Gebühr eingeschlossen, und ein Hinweis.

`txRef` ist die txid. Eine Kraken-BTC-Ein- oder -Auszahlung trägt dieselbe txid als `chainTxRef`. Beide werden als eigene Umbuchung gepaart.

Es gibt ein Konto, _Wallet BTC ···<Fingerabdruck>_. Sein Bestand ist der bestätigte Bestand aus der Esplora-API.

**Ein- und Ausgänge (#1037):** Jede Buchung behält die Form ihrer Transaktion (`utxo`): die Inputs nach Adresse, die Outputs (unsere, die zurück an eine Input-Adresse und die ersten zwölf anderen; der Rest gezählt und summiert), die Gebühr und den Block. Bei einem Eingang fragt die Bridge Esplora einmal je Absender, wie viele Transaktionen er hat (als Zehnerpotenz gespeichert). Die Blockhöhe bei jedem Abruf ergibt die Bestätigungen.

**Die Zahlung im Detail** zeigt den Fluss (_1 Eingang → 8 Ausgänge_): unseren Output mit seiner echten Adresse, das Wechselgeld zurück an den Absender, eigenes Wechselgeld und die übrigen Empfänger eingeklappt. Hat der Absender tausend oder mehr Transaktionen, oder zahlt er gesammelt aus (fünf oder mehr Outputs) mit Wechselgeld an sich selbst oder von einer schon benutzten Adresse, sieht er nach der Auszahlungs-Wallet einer Börse oder eines Zahlungsdiensts aus. Die Zahlung sagt das, und die Antwort auf _Woher kam das Geld?_ (ein Kunde, eigenes Geld bei einer Börse – eines der Kraken-Konten –, privat) gilt nur für diese Buchung (`saidKind`), nicht für die Adresse. Ein früher für so eine Adresse gemerkter Name wird zur Prüfung markiert. Ein nächster Schritt ersetzt die Chips _Beleg fehlt_ / _Konto fehlt_; eine eigene Umbuchung bucht er mit einem Klick auf 1360.

### Filecoin

**Anlegen:** Eine eigene Filecoin-Wallet legst du mit ihrer Adresse an. Möglich sind:

- f1 (secp256k1),
- f3 (BLS),
- f410f (delegiert). Du kannst sie auch in der Ethereum-Form `0x…` eingeben. Das ist dasselbe Konto, gespeichert wird es als f410f.
- f0 (eine ID).

f1-, f3- und f410f-Adressen prüft Belege vor der ersten Abfrage an ihrer blake2b-Prüfsumme.

**Abruf:** Die Bridge liest die Wallet über die öffentliche API von Filfox, ohne Schlüssel (`packages/chains/src/filecoin.js`):

- `address/<a>` für den Bestand,
- `address/<a>/transfers` für jede Bewegung, 100 je Seite.

**Buchungen:**

- Je Nachricht wird jedes Senden und jedes Empfangen eine Buchung, mit der Adresse der Gegenseite.
- Miner-Gebühr und Burn-Gebühr ergeben zusammen eine Gebührenbuchung.
- Die Nachrichten-CID (`bafy2bzace…`) ist der Hash. Kraken meldet für eine Einzahlung denselben. So finden sich eine Auszahlung aus der Wallet und die Einzahlung bei Kraken als eigene Umbuchung. Das Detail der Einzahlung nennt dann Filecoin.

Filfox sieht die Adresse und die IP-Adresse dieses Macs. Eine Adresse mit mehr als 20 000 Bewegungen lehnt die Bridge als zu groß ab.

**Token auf der FEVM (Issue #301).** Die FEVM ist der Teil von Filecoin, auf dem Ethereum-artige Verträge laufen.

- Hat die Adresse Token-Überweisungen, liest die Bridge auch `address/<a>/token-transfers`.
- Gebucht werden nur gelistete Token, erkannt am Vertrag. Bisher ist das **USDFC** (`0x80b98d3aa09ffff255c3ba4a241111ff1262f045`), der mit FIL besicherte Stablecoin von Secured Finance. Geprüft gegen die Vertragsliste von Secured Finance, CoinGecko und den Vertrag selbst.
- Ein Token, der sich USDFC nennt, aber von einem anderen Vertrag stammt, wird gezählt, nie gebucht.
- Der Bestand eines Tokens ist die Summe seiner ganzen Geschichte.

**Tausch.** Gibt die Wallet in einer Nachricht ein Asset ab und erhält ein anderes, ist das ein **Tausch**, wie auf den EVM-Chains. Beispiele: FIL gegen USDFC, oder USDFC gegen FIL (die FIL kommen in derselben Nachricht zurück).

- Beide Seiten werden als _Tausch_ gebucht und brauchen keinen Beleg.
- Das Gas bleibt eine eigene Gebühr und nennt den Tausch.
- Der Router wird nach dem Empfänger der Nachricht benannt (`message/<cid>`, nur bei einem Tausch gefragt). Das geht, wo er aus Sushis eigener Konfiguration bekannt ist: _SushiSwap_ (der Router der Sushi-App), _SushiSwap V2 (Router)_, _WFIL_.
- Der Euro-Kurs von USDFC kommt von CoinGecko (`usdfc`), sonst aus der anderen Seite des Tauschs. Er wird nie pauschal mit 1 USD ohne Quelle angesetzt.
- Im crypto-ledger-Export heißt USDFC `eip155:314/erc20:0x80b9…f045`.

### Einzahlung in Filecoin Pay

USDFC, die eine Wallet an den Vertrag Filecoin Pay sendet, gehen auf das eigene Guthaben des Zahlers in diesem Vertrag. Filecoin Pay gehört zur Filecoin Onchain Cloud; die Mainnet-Adresse ist `0x23b1e018F08BB982348b15a86ee926eEBf7F4DAa` (`f410feoy…l36cyi`) und stammt aus den veröffentlichten Adressen von `@filoz/synapse-core`.

Das Geld bleibt beim Zahler und lässt sich wieder auszahlen, bis daraus Speicher abgerechnet wird. Belege erkennt den Vertrag an seiner Adresse (`app/src/lib/wallets/known-contracts.js`), nennt die Zahlung „Filecoin Pay“ und bucht sie als eigene Umbuchung, ohne Beleg. Das Konto dafür ist eine Einstellung: Einstellungen → Buchhaltung, „Konto für Guthaben in Zahlungsverträgen“. Voreingestellt ist 1360. Dasselbe gilt für Geld, das von dort zurückkommt.

Was der Vertrag aus dem Guthaben an Speicheranbieter zahlt, ist keine Bewegung der Wallet. Dieser Aufwand hat einen eigenen Nachweis, siehe unten.

Hast du die Adresse unter „Was war diese Zahlung?“ selbst benannt, gilt deine Angabe.

### Verbrauchsnachweis für Filecoin Pay

Für Speicher in der Filecoin Onchain Cloud stellt niemand eine Rechnung aus. Der Vertrag rechnet aus deinem Guthaben von Zeit zu Zeit mit den Speicheranbietern ab. Eine solche Abrechnung heißt Settlement, der Zahlungsweg zu einem Anbieter heißt Rail.

**Wo:** Integrationen → Eigene Wallets, Reiter _Nachweise_, Karte „Filecoin Pay“. Die Karte erscheint, sobald die Bücher eine Filecoin-Wallet mit einer Adresse der Form `f410f…` führen. Nur für eine solche Adresse kann ein Vertrag ein Guthaben führen.

**Ablauf:**

1. „Filecoin-Wallets prüfen“ fragt für jede dieser Wallets, ob sie ein Guthaben oder Rails in Filecoin Pay hat. Vorher wird nichts gefragt.
2. „Monat anzeigen“ zeigt Anfangsbestand, Einzahlungen, Auszahlungen, Abrechnungen und Endbestand. Jede Abrechnung steht mit Rail, Anbieter, dem Tag, bis zu dem sie bezahlt, der Menge in USDFC und dem Euro-Wert da.
3. „Verbrauchsnachweis erstellen“ macht daraus einen Eigenbeleg als PDF. Er enthält zusätzlich die Aufteilung jeder Abrechnung (Anbieter, Provision, Netzwerkgebühr) mit ihrer Transaktion, die Rails mit den Adressen der Anbieter, die Quelle und die Grenzen.

Der Eigenbeleg bekommt eine Nummer aus dem eigenen Nummernkreis (`EB-JJJJ-NNN`). Je Zahler und Monat gibt es ihn einmal. Er wird keiner Buchung zugeordnet, denn der Aufwand steht in keiner Wallet. Die Zahlen bleiben am Beleg (`selfReceipt.filecoinPay`, Art `filecoin-pay-statement`).

**Woher die Daten kommen:** Die Bridge liest sie (`filecoinpay.statement`, `@le-space/chains/filecoin-pay`), nur lesend:

- Abrechnungen und Bestand vom Index der Filecoin-Pay-Macher, einem öffentlichen Subgraph bei `api.goldsky.com`.
- Ein- und Auszahlungen aus den Ereignissen des Vertrags bei Blockscout (`filecoin.blockscout.com`).
- Antwortet der Index nicht, kommt alles aus den Ereignissen bei Blockscout.
- Antwortet Blockscout nicht, kommen Ein- und Auszahlungen aus den Token-Überweisungen bei Filfox. Dann fehlt, was eine andere Adresse auf das Guthaben eingezahlt hat. Der Nachweis sagt das.

Jeder dieser Dienste sieht die Adresse des Zahlers und die IP-Adresse der Bridge.

**Blockscout-Schlüssel (optional):** Ohne Schlüssel beantwortet Blockscout etwa zehn Abfragen und dann minutenlang keine. Mit einem kostenlosen Schlüssel von dev.blockscout.com fragt die Bridge `api.blockscout.com`. Eingerichtet wird er im Terminal mit `pnpm setup:blockscout`:

- Die Eingabe ist verdeckt. Enter behält einen gespeicherten Schlüssel, `-` löscht ihn.
- Ein Testaufruf prüft den Schlüssel. Einen abgelehnten Schlüssel speichert die Bridge nicht.
- Der Schlüssel liegt im macOS-Schlüsselbund (Dienst `belege-bridge`, Konto `blockscout`). Er steht nur im `authorization`-Kopf der Anfragen an `api.blockscout.com`, in keiner URL, nie im Protokoll und nie in der App.

**Grenzen:**

- Gelesen wird nur USDFC.
- Eine Abrechnung bezahlt eine Rail bis zu dem Zeitpunkt, den sie nennt. Sie passiert, wenn jemand sie anstößt. Die Abrechnungen eines Monats decken darum nicht genau diesen Monat. Was seit der letzten Abrechnung aufgelaufen ist, steht nicht im Nachweis.
- Was ein Zahler selbst über Rails einnimmt, wird nicht gelesen. Seine Bestände wären um diesen Betrag falsch.

### NEAR

**Anlegen:** Ein eigenes NEAR-Konto legst du mit seinem Kontonamen an: ein benanntes (`name.near`) oder ein implizites (64 Hex-Zeichen). Belege hält ihn in Kleinbuchstaben.

**Abrufen:** Die Bridge liest ohne Schlüssel (`packages/chains/src/near-wallet.js`, auf dem Leser aus Eigenbeleg, `near.js`):

- **NearBlocks** (`api.nearblocks.io`, v3): `accounts/<Konto>/txns` für die Transaktionen, die das Konto signiert oder empfangen hat, und `accounts/<Konto>/ft-txns` für seine Token-Bewegungen (NEP-141). Je Seite 25, die ganze Geschichte. Mehr als 5 000 von einer Sorte lehnt die Bridge ab (`WALLET_TOO_LARGE`).
- **Ein Archivknoten** (`archival-rpc.mainnet.fastnear.com`): `view_account` für den Bestand jetzt (frei plus bei einem Validator gesperrt), `ft_balance_of` für einen gelisteten Token und `EXPERIMENTAL_tx_status` für das, was eine Speicher-Einlage behielt.

Beide sehen den Kontonamen und die IP-Adresse dieses Macs. Für beide kannst du eigene Endpunkte eintragen (`api`, `rpc`).

**Buchungen:** Je Transaktion wird das bewegte NEAR als Ausgang oder Eingang mit dem anderen Konto gebucht. Das Gas einer Transaktion, die das Konto signiert hat, ist eine eigene Gebühr (`<hash>:fee`). Eine gescheiterte Transaktion kostet nur ihre Gebühr. Das eine yoctoNEAR, das eine Token-Überweisung (oder das Zurücktauschen von wNEAR) mitschickt, ist keine Zahlung, verlässt das Konto aber und bleibt beim Token-Vertrag: eine eigene Netzwerkgebühr unter `<hash>:deposit` („Sicherheitsdeposit des Token-Transfers“), damit die Buchungen bis aufs letzte yoctoNEAR mit dem Saldo übereinstimmen (#1028); eine gescheiterte Überweisung gibt es zurück und bucht keins. Von einer Speicher-Einlage wird nur gebucht, was der Vertrag behielt. Eine Speicher-Einlage (Storage-Deposit), die das Konto höchstens fünf Minuten vor einem Tausch an einen Vertrag schickte, den der Tausch berührt (ein gegebener oder erhaltener Token, wNEAR zählt als NEAR, oder die DEX, die ihn ausführte), gehört zu diesem Tausch (#968): Sie ist eine Gebühr des Tauschs wie sein Gas, samt dem Gas ihrer eigenen Transaktion, und steht unter dem Tausch (`partOf`); der Text des Tauschs nennt, was solche Einlagen behielten. Eine Rückforderung (`storage_withdraw`, `storage_unregister`) gehört nie dazu. Wofür eine Einlage sonst war, liest Belege ebenfalls aus der Chain: Die Argumente ihres Aufrufs (`account_id`, `registration_only`, die Token-Liste einer DEX) kommen mit der Antwort der RPC, die ohnehin sagt, was der Vertrag behielt – keine zusätzliche Anfrage. Registriert eine Einlage ein anderes Konto bei einem Token und geht innerhalb von fünf Minuten genau an dieses Konto eine Überweisung dieses Tokens, ist sie eine Kostenposition dieser Überweisung (`enables`). Registriert sie das eigene Konto, bevor es den Token innerhalb eines Tages zum ersten Mal empfängt, ist sie eine Kostenposition dieses Eingangs. Geht sie an einen Token, den die Seiten eines Tauschs nicht nennen, und führt die Route eines Tauschs bis zu fünf Minuten später über genau diesen Token (bei einem Aggregator; gelesen aus den Receipts des Tauschs, eine RPC-Anfrage je solchem Tausch), gehört sie zu diesem Tausch. Jede davon ist eine Netzwerkgebühr, steht bei dem, wofür sie war, braucht keinen eigenen Beleg und nimmt das Gas ihrer Transaktion mit; eine Einlage für eine Überweisung bekommt das Konto des Gases der Überweisung. Alles andere ist eine eigenständige Speicher-Einlage: ebenfalls eine Netzwerkgebühr, „Kein Beleg nötig“ mit festem Grund – NEAR, das ein Vertrag für den Speicher eines Kontos einbehält, ist keine Zahlung für eine Leistung. Hat ein früherer Sync eine solche Einlage schon gebucht (bisher als Zahlung, die auf ihren Beleg wartet), ändert der nächste diese Buchung, statt eine zweite anzulegen. Die Regeln stehen in `packages/chains/src/near-storage.js`.

**Hash:** Der Hash ist der der Transaktion (base58) – derselbe, den Kraken für eine Auszahlung nennt. So finden eine Auszahlung bei Kraken und der Eingang auf dem Konto als eigene Umbuchung zusammen, und das Detail der Auszahlung nennt NEAR und verlinkt NearBlocks.

**Gebucht werden** NEAR und **USDC** nach Circles eigenem Vertrag (`17208628…36133a1`). Gewickeltes NEAR (wNEAR, der Token von `wrap.near`) wird als das NEAR gebucht, das es ist: Wickeln und Entwickeln sind Bewegungen innerhalb der Wallet und hinterlassen nur ihr Gas, der Bestand ist das NEAR des Kontos plus sein wNEAR, und wNEAR, das an eine DEX geht, die USDC auszahlt, ist ein Tausch von NEAR gegen USDC, benannt nach der DEX. Jeder andere Token – das gebrückte USDC.e, USDT und alles Verschenkte – wird gezählt und ausgelassen: Das Symbol eines Tokens ist seine eigene Behauptung. Im Krypto-Ledger-Export ist NEAR `near:mainnet/slip44:397`, USDC `near:mainnet/nep141:<Vertrag>`.

**Noch nicht gelesen:** NEAR, das in den inneren Quittungen einer fremden Transaktion ankommt, etwa die Auszahlung eines Staking-Pools. Der Bestand kommt vom Archivknoten, nicht aus den Buchungen; so eine Lücke zeigt sich als Differenz.

**Grenzen:** NearBlocks begrenzt Abfragen ohne Schlüssel. Der Leser wartet dann und fragt erneut (bis etwa eine halbe Minute je Abfrage). Ein NearBlocks-Schlüssel im Schlüsselbund der Bridge ist noch nicht gebaut.

### Solana

**Anlegen:** Eine eigene Solana-Wallet legst du mit ihrer Adresse an (base58, 32 Bytes). Belege hält sie, wie sie ist: base58 unterscheidet Groß- und Kleinschreibung.

**Abrufen:** Die Bridge liest über die JSON-RPC eines Solana-Knotens (`packages/chains/src/solana-wallet.js`, auf dem Leser `solana.js`, den auch Eigenbeleg nutzt):

- `getBalance` für das SOL jetzt, `getTokenAccountsByOwner` für die Token-Konten der Wallet (Token- und Token-2022-Programm) mit Mint und Bestand.
- `getSignaturesForAddress` für die Transaktionen der Adresse, 1 000 je Seite, mit `before` geblättert, die ganze Geschichte. Danach dasselbe für jedes Token-Konto einer gebuchten Mint: Eine Überweisung auf ein bestehendes Token-Konto nennt nur dieses Konto, nicht die Wallet. Mehr als 20 000 Transaktionen lehnt die Bridge ab (`WALLET_TOO_LARGE`).
- `getTransaction` (`jsonParsed`) für jede Transaktion. Transaktionen der Version 1 gibt es auf Mainnet schon; die Bridge fragt mit der Version nach, die der Knoten nennt.

Voreingestellt ist der öffentliche Knoten (`api.mainnet-beta.solana.com`). Er erlaubt nur wenige Abfragen je Sekunde und IP; die Bridge macht zwischen zwei Abfragen eine Pause von 250 ms und fragt nach einem HTTP 429 mit wachsender Pause erneut. Mit einem Helius-API-Schlüssel (`pnpm setup:helius`, im macOS-Schlüsselbund der Bridge, Konto `helius`) liest sie stattdessen über Helius (`mainnet.helius-rpc.com`), schneller. Der Schlüssel steht nur in der Adresse dieser Abfragen. Eine eigene RPC-Adresse an der Wallet (`rpc`) geht beiden vor. Der Knoten sieht die Adresse, die Adressen ihrer Token-Konten und die IP-Adresse dieses Macs.

**Buchungen:** Je Transaktion wird das bewegte SOL als Ausgang oder Eingang mit dem anderen Konto gebucht, ohne die Gebühr. Die Gebühr einer Transaktion, die die Wallet bezahlt hat (sie ist das erste Konto der Transaktion), ist eine eigene Buchung (`<Signatur>:fee`), auch bei einer gescheiterten Transaktion. Die Rent, die die Wallet in ein Token-Konto legt, das sie eröffnet (etwa das Token-Konto eines Händlers für EURC), ist eine eigene Buchung an dieses Konto; Rent, die aus einem geschlossenen Token-Konto zurückkommt, ebenso. Tokens: der Bestand nach minus vor der Transaktion, summiert über die Token-Konten der Wallet, je Mint.

**Hash:** Der Hash ist die Signatur der Transaktion (base58, 87–88 Zeichen); der Link führt zu Solscan.

**Gebucht werden** SOL, **EURC** und **USDC** nach Circles Mints (`HzwqbKZw…uBEDKtr`, `EPjFWdd5…yTDt1v`). Gewickeltes SOL (wSOL) wird als SOL gebucht, sein Bestand zählt zu dem der Wallet; das Wickeln selbst steht als SOL-Ausgang und SOL-Eingang derselben Transaktion da, die sich aufheben. Ein anderes Token bucht die Bridge erst, wenn die Wallet es selbst gesendet hat – unter den ersten acht Zeichen seiner Mint-Adresse, mit der vollen Mint, ohne Wert: Sein Name ist seine eigene Behauptung. Was nur ankam und nie gesendet wurde (Airdrops, Spam), wird ausgelassen; dessen Token-Konten liest die Bridge gar nicht.

**Kurse:** SOL und EURC von CoinGecko (`solana`, `euro-coin`), sonst von Kraken (`SOLEUR`, `EURCEUR`). EURC wird zu seinem Marktkurs bewertet, nicht als 1 EUR angenommen.

**Grenzen:** Ein Token-Konto, das vor dem Abruf geschlossen wurde, findet die Bridge über die Wallet nicht mehr; was darüber lief, fehlt. Der Bestand kommt vom Knoten, nicht aus den Buchungen, so zeigt sich eine solche Lücke als Differenz. Was in einem Tausch über ein Programm geschieht, liest die Bridge nur an den Beständen, die er änderte; einen Tausch als solchen erkennt sie noch nicht.

### Hedera

**Anlegen:** Ein eigenes Hedera-Konto legst du mit seiner Konto-ID an (`0.0.<Zahl>`) oder mit seiner EVM-Adresse (`0x…`, in Kleinbuchstaben gehalten); der Mirror Node löst die Adresse zum Konto auf.

**Abrufen:** Die Bridge liest über den öffentlichen Mirror Node des Netzes (`mainnet.mirrornode.hedera.com`; `packages/chains/src/hedera-wallet.js`, auf dem Leser `hedera.js`, den auch Eigenbeleg nutzt), ohne Schlüssel:

- `/api/v1/accounts/<Konto>` für die ID des Kontos und sein HBAR jetzt, `…/tokens` für seine Token-Bestände.
- `/api/v1/transactions?account.id=<ID>&order=asc` für die ganze Geschichte; `links.next` folgt sie nur auf demselben Host. Der Mirror Node geht die Zeit in Fenstern von 60 Tagen durch: Eine Seite kann leer sein und trotzdem eine nächste haben.
- `/api/v1/tokens/<ID>` für die Nachkommastellen eines Tokens, das das Konto bewegt hat, aber nicht mehr hält.

Ein eigener Endpunkt an der Wallet (`api`) wird stattdessen gefragt. Der Mirror Node sieht die Konto-ID (oder die EVM-Adresse, unter der das Konto eingetragen ist) und die IP-Adresse dieses Macs. Den Mirror Node des Testnetzes (`testnet.mirrornode.hedera.com`) fragt die Bridge nicht: Belege liest nur Konten im Hauptnetz. Dieselbe Konto-ID gibt es in beiden Netzen als zwei verschiedene Konten: Eine Testnetz-ID liest hier das Hauptnetz-Konto eines anderen. Die Chain heißt deshalb _Hedera (Mainnet)_, und das Formular sagt es neben der Adresse.

**Gebucht:** je Transaktion das bewegte HBAR ohne die Gebühr, gesendet oder empfangen, mit dem Konto, das am meisten nahm oder gab; die Gebühr einer Transaktion, die das Konto bezahlt hat, als eigene Buchung (`<Zeitstempel>:fee`), auch bei einer gescheiterten und bei einer, die sonst nichts bewegt (eine Topic-Nachricht); ein Staking-Reward als Buchung `reward`. Der Hash ist die Transaktions-ID, wie HashScan und Börsen sie schreiben (`0.0.<Zahler>@<Sekunden>.<Nanosekunden>`); die Form des Mirror Nodes (`0.0.<Zahler>-<Sekunden>-<Nanosekunden>`) paart ebenso. Links gehen zu HashScan, über den Konsens-Zeitstempel.

HBAR und **USDC** über Circles Token-ID (`0.0.456858`). Andere HTS-Token werden gezählt und ausgelassen: Ihr Symbol ist ihre eigene Behauptung. Kurse: HBAR von CoinGecko (`hedera-hashgraph`), sonst Kraken (`HBAREUR`).

**Grenzen:** NFTs und das Innere eines Vertragsaufrufs liest die Bridge nicht.

### Monero

Monero verbirgt Beträge, Absender und Empfänger auf seiner Chain. Über eine Adresse lässt sich nichts lesen. Belege importiert stattdessen den Verlauf, den deine Wallet exportiert. Es liest ihn nur im Browser. Weder ein View-Key noch die Datei verlassen den Rechner.

1. Unter _Integrationen → Eigene Wallets_ legst du eine Wallet an: Chain Monero, dazu deine Hauptadresse (`4…`) oder eine Subadresse (`8…`). Die Adresse benennt nur das Konto.
2. Exportier den Verlauf aus der Wallet:
   - **Monero GUI:** _Verlauf_ → _Exportieren_ (CSV);
   - **CLI:** `export_transfers all output=monero.csv`.
3. „Verlauf importieren (CSV)“ an der Wallet liest die Datei:
   - Nur bestätigte Umsätze zählen: Eingang, Ausgang, ein geminter Block. Pool, ausstehende und fehlgeschlagene Umsätze bleiben draußen.
   - Jeder Umsatz wird zum Tageskurs bewertet (CoinGecko, `monero`).
   - Die Gebühr eines Ausgangs wird eigens gebucht, wie bei jeder Wallet. Die Gebühr eines Eingangs hat der Absender bezahlt.

Dieselbe oder eine längere Datei noch einmal zu importieren, fügt nur Neues hinzu.

**Bestände:** Gemeint sind der Bestand des Kontos und seine Bestände an Anfang und Ende jedes Monats.

- Beim CLI-Export ist es der laufende Kontostand der Wallet selbst. Diese Zahl hat die Wallet errechnet. Der Kontoauszug stimmt gegen sie ab (#287).
- Der GUI-Export hat keinen laufenden Kontostand. Dort ist es, was die Datei ergibt.

Beide Formate sind aus dem Quellcode der Wallets übernommen (monero-gui `TransactionHistory::writeCSV`, monero `export_transfers`). Die Datumsspalte der GUI folgt der Sprache. Deshalb zählt ihre Spalte `epoch`. Die Zeitstempel der CLI sind UTC.

**XMR aus Privatbesitz** (eine Einlage) ist ein Eingang wie jeder andere. Einen fremden Beleg braucht sie nicht. Markier sie mit „Kein fremder Beleg … / Kein Beleg nötig“ samt Grund. Übernimm das Konto, das dein Steuerberater nennt. Ein Einzelunternehmen bucht auf 1890 Privateinlagen. Eine UG oder GmbH bucht gegen den Gesellschafter.

Eine **Kundenzahlung** in XMR wird wie eine Bankzahlung mit unserer Rechnung abgeglichen, zum Euro-Wert des Tages.

### Woher die Voreinstellungen kommen (geprüft am 26.09.2026)

Je Chain stehen hier die Chain-ID, die Form der Adresse, die Assets mit ihren Nachkommastellen, die voreingestellten Endpunkte und der Explorer.

**Nym (Nyx)**

- Chain-ID `nyx`, Adresse bech32 `n1…`.
- Assets: NYM `unym` (6), NYX `unyx` (6).
- Endpunkte: RPC `rpc.nymtech.net`, REST `api.nymtech.net` (von Nym). Archiv: `rpc.nyx.nodes.guru`, `api.nyx.nodes.guru`.
- Explorer: `nym.explorers.guru/transaction/{tx}`, `/account/{address}`.

**Akash**

- Chain-ID `akashnet-2`, Adresse bech32 `akash1…`.
- Asset: AKT `uakt` (6).
- Endpunkte: RPC `akash-rpc.publicnode.com`, REST `akash-rest.publicnode.com`. Alternativen: Polkachu, Ecostake.
- Explorer: `mintscan.io/akash/transactions/{tx}`, `/accounts/{address}`.

**Ethereum**

- Chain-ID 1, Adresse `0x` + 40 Hex-Zeichen. Bei gemischter Groß- und Kleinschreibung wird die Prüfsumme nach EIP-55 geprüft.
- Assets: ETH (18), USDC `0xA0b8…eB48` (6).
- Endpunkt: `eth.blockscout.com/api`.
- Explorer: `etherscan.io/tx/{tx}`, `/address/{address}`.

**Base**

- Chain-ID 8453, Adresse wie Ethereum.
- Assets: ETH (18), USDC `0x8335…2913` (6).
- Endpunkt: `base.blockscout.com/api`.
- Explorer: `basescan.org/tx/…`, `/address/…`.

**Arbitrum**

- Chain-ID 42161, Adresse wie Ethereum.
- Assets: ETH (18), USDC `0xaf88…5831` (6).
- Endpunkt: `arbitrum.blockscout.com/api`.
- Explorer: `arbiscan.io/tx/…`, `/address/…`.

**Optimism**

- Chain-ID 10, Adresse wie Ethereum.
- Assets: ETH (18), USDC `0x0b2C…Ff85` (6).
- Endpunkt: `explorer.optimism.io/api` (Blockscout).
- Explorer: `optimistic.etherscan.io/tx/…`, `/address/…`.

**Polygon**

- Chain-ID 137, Adresse wie Ethereum.
- Assets: POL (18), USDC `0x3c49…3359` (6).
- Endpunkt: `polygon.blockscout.com/api`.
- Explorer: `polygonscan.com/tx/…`, `/address/…`.

**Bitcoin**

- Mainnet, Adressen abgeleitet aus xpub, ypub oder zpub.
- Asset: BTC (8).
- Endpunkte: `mempool.space/api` (Esplora), Alternative `blockstream.info/api`.
- Explorer: `mempool.space/tx/{tx}`, `/address/{address}`.

Filecoin und Monero waren bei dieser Prüfung noch nicht dabei. Filecoin liest über `filfox.info/api/v1` und verlinkt auf Filfox. Monero hat keinen Endpunkt, sein Explorer ist xmrchain.net.

**An der Quelle geprüft:**

- Für Nyx und Akash: Chain-ID, Bech32-Präfix, Denoms, Exponenten, RPC/REST und Explorer-Muster, an der Cosmos Chain Registry (`nyx/`, `akash/`: `chain.json`, `assetlist.json`).
- Nyx' Knoten meldet Chain `nyx`, CometBFT 0.38 und cosmos-sdk 0.53. Ereignisse kommen also als Text, die Gebühr steht im `tx`-Ereignis.
- Die USDC-Verträge an Circles Liste der USDC-Vertragsadressen. Ihre 6 Nachkommastellen am Blockscout jeder Chain.
- ALEPH (der Token von Aleph Cloud, auf Ethereum und Base) am 2026-11-06 an CoinGeckos Plattformliste, am Blockscout von Ethereum und an `symbol()` und `decimals()` des Vertrags auf Base (18 Stellen).
- Die Blockscout-API antwortet auf jedem Host und meldet die Chain-IDs 1, 42161, 10 und 137. Der Host von Optimism ist nach `explorer.optimism.io` umgezogen.

**Durch Ausprobieren geprüft:**

- Nyms RPC beantwortet `tx_search` nach `transfer.sender` und `transfer.recipient` in deutlich unter einer Sekunde. Ein früheres Projekt fand hängende Absender-Abfragen. Das ließ sich nicht nachvollziehen.
- Nyms RPC ist **gekürzt**: Sein ältester Block ist von 2025. Der RPC von Nodes Guru reicht bis zum ersten Block.
- Akash, geprüft am 27.09.2026: Jeder öffentliche Knoten ist gekürzt. Der von PublicNode behält am meisten (ab 25.05.2026). Die von Polkachu und Ecostake behalten nur wenige Wochen. Polkachus `/status` meldet trotzdem 0.
- Blockscout verweigert Seite × Größe über 10 000.
- Blockscouts `tokentx` nennt keinen Log-Index. Die Kennung einer Token-Überweisung besteht darum aus Vertrag, Absender, Empfänger und Betrag. Sie ist stabil, aber kein Log-Index.

**Nicht geprüft:**

- die Chain-ID von Base über ihre API. Die API war damals ratenbegrenzt; 8453 ist die bekannte.
- dass die Explorer-Seiten wirklich etwas anzeigen. Es sind Single-Page-Apps, die auf alles mit 200 antworten.
- wie weit Polkachus Akash-Knoten zurückreicht.

## Aleph-Cloud-Credits (Issue #113)

Aleph stellt keine Rechnungen aus. Hosting und Speicher werden mit Credits bezahlt.

Unter _Integrationen → Aleph Cloud_ fragt die Bridge die öffentliche Aleph-API, nur lesend (`POST /aleph/accounts`, `packages/chains/src/aleph.js`). Gefragt werden:

- die eigenen EVM-Wallets, wenn „Eigene Ethereum-Adressen bei Aleph prüfen“ an ist,
- jedes eingetragene Aleph-Konto.

Für ein Konto und einen Monat erstellt „Verbrauchsnachweis erstellen“ einen Eigenbeleg (`app/src/lib/aleph/`). So entsteht er:

- **Bestände:** Der Anfangsbestand ist der heutige Bestand abzüglich der Netto-Summe aus `credit_history/summary` seit Monatsbeginn. Der Endbestand ist der heutige Bestand abzüglich der Netto-Summe seit Monatsende. Belege prüft Anfang + Zugänge − Abgänge = Ende und druckt die Rechnung mit.
- **Zeilen:** Aufladungen (Käufe mit Preis und Transaktion, Überträge herein), Überträge hinaus und der Verbrauch je UTC-Tag. Speicher ist eine Zeile, weil Aleph alle Stores zusammen abrechnet, mit Anzahl und Größe. Jede Instanz und jedes Programm bekommt eine eigene Zeile, benannt aus ihrer Nachricht.
- **Euro-Wert:** der USD-Preis je Credit des letzten Kaufs bis zu diesem Tag, mal EZB-Kurs des Tages. Ohne Kauf gilt Alephs Listenpreis, 1 USD je 1.000.000 Credits. Der Steuerberater muss diese Bewertung bestätigen.
- **Ablage:** als Beleg im EB-Nummernkreis, Quelle `eigenbeleg`, `sourceRef aleph:<Adresse>:<Monat>`. Er ist keiner Buchung zugeordnet. Die Zahlen bleiben am Beleg (`selfReceipt.aleph`), für eine spätere Rechnung über die Rechnungs-App.

Ein Monat ohne Bewegung ergibt keinen Nachweis. Geprüft am 27.09.2026 gegen zwei eigene Konten für zwei Monate: Die Bestände gingen auf den Credit genau auf.

**Die Zahlung hinter einem Kauf.** Zu jedem Kauf nennt Aleph die Transaktion, die ihn bezahlt hat. „Bei Aleph prüfen“ liest die Käufe jedes gefundenen Kontos. Dafür fragt es den Nachweis des laufenden Monats ab, der alle Käufe bis heute aufführt. Konto, Hash, Zeit und Credits liegen danach versiegelt in den Einstellungen. „Verbrauchsnachweis erstellen“ merkt sich die Käufe ebenso.

Eine Buchung, die mit diesem Hash die Bücher verlassen hat, erklärt Belege dann selbst als Kauf von Aleph-Credits. Das gilt für eine eigene Wallet und für die Auszahlung einer Börse mit ihrem On-Chain-Hash. Sie braucht keinen eigenen Beleg, weil der Verbrauchsnachweis des Kontos der Beleg ist. Als Konto schlägt Belege **4960** Mieten für Einrichtungen vor, oder das Konto aus _Einstellungen → Buchhaltung (DATEV)_; das klärst du mit der Steuerberatung. Übernimmst du bei so einer Zahlung ein anderes Konto, steht es ab dann in den Einstellungen. Die Netzwerkgebühr derselben Transaktion bleibt eine Gebühr. Eine ältere Bridge nennt nur die Käufe des abgefragten Monats.

## Bestände zum Stichtag (#1193)

_Zahlungen → Export → Bestandsliste zum Stichtag_ öffnet die Seite **Krypto-Bestände zum Stichtag**: für jede Wallet und jedes Börsenkonto die Menge am Bilanzstichtag, die Anschaffungskosten, den Marktwert und den anzusetzenden Wert. Sie ist eine Arbeitsunterlage für den Steuerberater: **Verfahren und Zahlen mit ihm prüfen.**

**Was berechnet wird** (`@le-space/holdings`, im Browser wie in Node gleich):

- **Die Menge zum Stichtag**: jede Buchung bis zum Stichtagszeitpunkt, nach ihrer Uhrzeit (nach ihrem Tag, wo sie keine hat). Eigene Umbuchungen bewegen Menge und Anschaffungskosten von einem Konto zum anderen – die Liste zeigt keine Umbuchung, die Anschaffungskosten einer Zeile sind, was die Umbuchungen dort gelassen haben, und der Export bucht jede Umbuchung mit diesen Kosten (#1234); Netzwerkgebühren und Fake-Token bringen keine Anschaffungskosten.
- **Ein Asset, unterschiedlich viele Nachkommastellen**: Eine Börse führt ein Asset vielleicht mit 10 Nachkommastellen, eine Wallet mit 8. Alle Buchungen eines Assets werden exakt auf eine gemeinsame Skala gebracht – hinauf auf die meisten Nachkommastellen, nie gerundet. So zählt jede, egal in welcher Reihenfolge sie stehen. Die Zeile eines Kontos behält dessen eigene Nachkommastellen. Kommt eine Umbuchung mit weniger Stellen an, als versandt wurden, nennt die Liste den winzigen Rest als versandt, aber nicht empfangen.
- **Eine Buchung, die nicht gezählt werden kann** (ohne gültige Menge, Nachkommastellen oder Wert), fällt nie still heraus: Die Seite und das PDF nennen Konto und Asset, die Seite führt zur Buchung, und die Prüfliste des Exports zeigt sie.
- **Anschaffungskosten nach beiden Verfahren nebeneinander**: FIFO-Posten und gleitender Durchschnitt. Das Verfahren der Bücher (_Einstellungen → Buchhaltung (DATEV)_, #1224) wählt, welches in den Wert eingeht; voreingestellt ist **FIFO**. Die Zahlen des anderen Verfahrens stehen daneben.
- **Strenges Niederstwertprinzip** (Krypto als Umlaufvermögen, § 253 Abs. 4 HGB): je Asset (voreingestellt) oder je Wallet der niedrigere Wert aus Anschaffungskosten und Menge × Stichtagskurs. Eine Abschreibung eines früheren Stichtags bleibt für die noch gehaltenen Einheiten bestehen; steigt der Kurs wieder, wird zugeschrieben, nie über die Anschaffungskosten (§ 253 Abs. 5 HGB). Die Seite zeigt die Abschreibung des Jahres, die Zuschreibung und die Summe.

**Was ein Asset ist** (`app/src/lib/holdings/coins.js`): Das Symbol sagt es nicht, denn jeder Vertrag kann sich jedes Symbol geben.

- Ein **gelistetes** Asset – an einer Börse gehalten, die eigene Münze einer Chain oder ein Token mit dem Vertrag, den Belege für die Chain führt – ist sein Symbol, egal wo es liegt: USDC bei Kraken, auf Ethereum und auf Base ist ein Topf.
- **Jeder andere Token** ist seine Chain und sein Vertrag. Zwei mit demselben Symbol haben je eigene Anschaffungskosten, einen eigenen Stichtagskurs und eine eigene Abschreibung; ebenso ein gelistetes Asset und ein Token, der nur dessen Symbol trägt.
- Eine **eigene Umbuchung**, deren beide Seiten in den Büchern stehen, verbindet ihre zwei Konten: Was die Börse verließ und in der Wallet ankam, ist eine Münze. Ist nur eine Seite bekannt, wird nichts verbunden; ein solcher Eingang wird als empfangen ohne Versand genannt.
- **Von Hand zusammengeführt**: Die Seite listet Tokens mit gleichem Symbol und bietet _… und … sind dieselbe Münze_ an, etwa für eine Münze, die auf zwei Chains gekauft und nie dazwischen bewegt wurde. Das steht an den Konten in den versiegelten Büchern und lässt sich mit _Wieder trennen_ zurücknehmen. Beides ändert Ergebnisse und Abschreibungen aller Jahre; die Seite sagt das vorher.

Stehen zwei Münzen mit demselben Symbol in der Liste, nennen Seite, PDF und CSV Chain und Vertrag (gekürzt; vollständig, wo zwei gleich aussehen) und je eine Summe. Bücher ohne solche Tokens behalten ihre Zahlen. Exportierte Dateien ändern sich nicht; ein erneuter Export eines Zeitraums kann andere Beträge ergeben, und der Vergleich mit dem früheren Export nennt das gemeinsame Symbol als Grund. Ob etwas Eingereichtes zu berichtigen ist, entscheidet die Steuerberatung.

**Der Stichtagskurs** (`@le-space/rates` `closingRate`), jeder mit Grundlage, Quelle und dem Zeitpunkt, für den er gefragt wurde:

- **Markt**: Krakens EUR-Preis in der Minute des Stichtags, über die Bridge gefragt (kein neuer Host); ein Token, den die Bücher über seinen Vertrag kennen, wird bei CoinGecko über den Vertrag gefragt, nie über das Symbol, das er sich gibt;
- **Pool**: ein Token mit Vertrag auf Ethereum oder Base, den kein Markt bewertet: sein tiefster Uniswap-Pool (mindestens 3.000 Euro auf der ETH- oder USDC-Seite) im **letzten Block bis zum Stichtag**, mal dem Marktkurs von ETH oder USDC in dieser Minute. Den Block findet die Bridge über die Zeiten der Blöcke bei Alchemy; das braucht den Schlüssel aus `pnpm setup:alchemy`, kein neuer Host. Drei Fälle werden abgelehnt, und die Seite sagt, welcher: Eine Marktquelle war nicht erreichbar oder hat abgelehnt (ein Pool springt nie für sie ein), der Pool ist zu flach, oder **der Preis hat nicht gehalten** – derselbe Pool muss 30 und 60 Minuten vorher und nachher (150 und 300 Blöcke auf Ethereum, 900 und 1.800 auf Base) tief genug sein und höchstens 10 % abweichen, denn den Preis eines einzelnen Blocks kann ein Tausch verbiegen. Den Kurs gibt es deshalb frühestens etwa anderthalb Stunden nach dem Stichtag, wenn diese Blöcke endgültig sind. Die Liste (Seite, PDF, CSV `kurs_herkunft`) und der Jahresauszug nennen Chain, Vertrag, Pool, Block, den Preis in ETH oder USDC, dessen Kurs mit Quelle und Zeitpunkt, die verglichenen Blöcke und die größte Abweichung: genug, um den Kurs nachzurechnen;
- **Bindung**: USDC und USDT (Einstellung) als 1 USD × EZB-Kurs des Tages;
- **von Hand**: ein eingetragener Kurs mit Begründung, der vor den anderen gilt; ist das Netz pausiert oder keine Bridge gekoppelt, gehen Kurse nur so, und die Seite sagt es.

Ein Kurs gehört zu einer Münze. Ein Kurs, der für ein Symbol gesetzt wurde, bevor Tokens unterschieden wurden, gilt für das gelistete Asset; für einen nicht gelisteten Token nur, wenn am Stichtag keine andere Münze mit diesem Symbol gehalten wird. Die Stablecoin-Einstellung gilt genauso. Ein nicht gelisteter Token wird über seinen Vertrag gefragt, nie über das Symbol, das er sich gibt.

**Der Stichtag**: Datum, Uhrzeit (voreingestellt 23:59:59) und Zeitzone (IANA-Name, voreingestellt Europe/Berlin) ergeben einen Zeitpunkt, der auch in UTC gedruckt wird; Sommer- und Winterzeit sind berücksichtigt. Bilanzstichtag ist der letzte Tag des Geschäftsjahres der Bücher (Startmonat unter _Einstellungen → Buchhaltung (DATEV)_), ein anderes Datum lässt sich eintragen.

**Der Buchungstag folgt derselben Zeitzone** (#1236). Ein Block einer Chain und ein Eintrag im Ledger einer Börse tragen einen Zeitpunkt; ihre Quellen nennen den Tag in UTC. Der Export, die Monats- und Jahresauszüge und das realisierte Ergebnis nehmen stattdessen den Tag, den dieser Zeitpunkt in der Zeitzone der Bücher hat. So schneiden Buchhaltung und Bestandsliste an derselben Stelle: Ein Abgang am 31.12. um 23:30 UTC ist in Berlin der 01.01. um 00:30 – er steht im Januar-Export mit Belegdatum 01.01., und die Liste zum 31.12. führt die Einheiten noch. Dasselbe gilt an jedem Monatsende (im Winter die letzte Stunde des UTC-Tages, im Sommer die letzten zwei). Die gespeicherte Buchung, ihr Kurs und die Zahlungsliste behalten den Tag der Quelle; der Tag einer Bankbuchung ist immer der der Bank. Mit einer anderen Stichtags-Uhrzeit als dem Tagesende schneidet die Liste früher als der Tag des Exports – dann weichen beide gewollt voneinander ab. `app/src/lib/holdings/books-day.js`.

**Abgleich mit der Quelle**: Wo ein Konto einen eigenen Bestand kennt – Explorer oder Verlauf einer Wallet und Krakens Ledger zum Monatsende (UTC), oder den Saldo des letzten Abrufs –, werden die Buchungen bis zu diesem Zeitpunkt damit verglichen, und eine Differenz wird aufgeführt. Ein Saldo aus der Chain am letzten Block vor dem Stichtag ist noch nicht für jede Chain verfügbar.

**Die Bestandsliste** als PDF/A und CSV (`BL-<Datum>`): nummerierte Zeilen mit Konto, Sachkonto, Menge, Kurs, Marktwert, Anschaffungskosten nach beiden Verfahren, Ansatz, Abschreibung; jeder Kurs mit Grundlage, Quelle, Zeitpunkt und Begründung; das Verfahren, der Stichtag in Ortszeit und UTC, der Abgleich und der Hinweis, alles mit dem Steuerberater zu prüfen.

Die Einstellungen (Bewertungseinheit, Zeitzone, Uhrzeit, Stablecoins, Kurse von Hand) liegen in den versiegelten Einstellungen der Bücher. Das Verfahren ist die Einstellung der Bücher unter _Einstellungen → Buchhaltung (DATEV)_, auf die die Einstellungen der Seite verweisen (#1224). Ab- und Zuschreibung kommen in den DATEV-Export des letzten Monats des Geschäftsjahres und sind auf der Seite ein eigener Download (_DATEV-Buchungen Ab-/Zuschreibung_, #1221): zum Stichtag, das Sachkonto des Krypto-Kontos gegen ein Aufwandskonto für die Abschreibung und ein Ertragskonto für die Zuschreibung, jede Zeile mit der Liste und ihren Zeilen (`BL-<Datum>/<Zeilen>`) als Beleg. Die beiden Konten werden unter _Einstellungen → Buchhaltung (DATEV)_ gespeichert, vorbelegt mit einem Vorschlag (aus dem eingelesenen Kontenplan, sonst SKR 03 oder SKR 04), und gebucht wird erst, wenn sie dort einmal gespeichert sind (#1230, [export.de.md](export.de.md#die-konten-dieser-zeilen-ein-ort-gebucht-erst-nach-dem-speichern-1230)); welche richtig sind und das Verfahren selbst entscheidet die Steuerberatung. Einzelheiten in [export.de.md](export.de.md#ab--und-zuschreibung-der-krypto-bestände-zum-stichtag-1221).

### Realisiertes Ergebnis eines Abgangs (#1224)

Jede Krypto-Buchung geht mit dem Euro-Wert ihres Tages auf das Sachkonto ihres Kontos. Gehen Einheiten ab – ein Verkauf, die abgehende Seite eines Tauschs, eine Zahlung in Krypto, eine eigene gebuchte Netzwerkgebühr –, gehen sie zum Wert dieses Tages ab, nicht zu ihren Anschaffungskosten. Die Differenz ist das **realisierte Ergebnis**: ein Kursgewinn, wo der Wert über den Anschaffungskosten liegt, ein Kursverlust, wo darunter. Belege rechnet es für jeden Abgang mit `@le-space/holdings` aus, demselben Code wie die Bestandsliste, in derselben Bewertungseinheit (je Asset oder je Wallet), und bucht es im DATEV-Export als eigene Zeile (siehe [den Export](export.de.md#krypto-abgänge-der-realisierte-kursgewinn-oder--verlust-1224)). Mit diesen Zeilen trägt ein Krypto-Sachkonto die Anschaffungskosten dessen, was noch gehalten wird – bei Menge 0 also nichts.

- **Das Verfahren ist eine Einstellung der Bücher**: _Einstellungen → Buchhaltung (DATEV)_, neben dem Geschäftsjahr, **FIFO** (voreingestellt) oder **gleitender Durchschnitt**. Bestandsliste, Jahresauszug und Export lesen diese eine Einstellung. Bücher, die in den Einstellungen der Bestandsliste schon ein Verfahren gewählt hatten, behalten es, bis dort eines gewählt wird. Ein Wechsel zeigt einen Hinweis: Das Verfahren soll von Jahr zu Jahr gleich bleiben (Stetigkeit), ein Wechsel ist Sache der Steuerberatung.
- **Eine eigene Umbuchung ist kein Abgang**: Sie bewegt die Einheiten samt Anschaffungskosten auf das andere Konto und geht mit diesen Anschaffungskosten in den Export, nicht mit dem Wert ihres Tages (#1234, #1235): Beide Seiten tragen denselben Betrag, und die Sachkonten tragen weiter Anschaffungskosten. Eine Umbuchung ohne bekannte Anschaffungskosten wird zurückgehalten und genannt, nie auf Verdacht gebucht. Eine Netzwerkgebühr, die unterwegs im Asset bezahlt wird, ist ein eigener Abgang. Gemeint ist eine Umbuchung zwischen zwei Konten desselben Assets (Wallet ↔ Börse, Spot ↔ Earn, eine Bridge) oder eine, deren Gegenseite nicht in den Büchern ist. **Das Bein eines Handels ist keine** (#1247): Die beiden Beine eines Börsenhandels werden über ihre gemeinsame Referenz als eigene Umbuchung erkannt, aber ein Bein gegen Euro oder ein anderes Asset bewegt keine Anschaffungskosten – abgehend ist es ein Abgang mit seinem Ergebnis, eingehend ein Zugang zu seinem Wert (`movementsOf` in `app/src/lib/holdings/books.js`). Einzelheiten in [export.de.md](export.de.md#eigene-krypto-umbuchungen-zu-anschaffungskosten-1234-1235).
- **Ein Ergebnis wird nie geraten.** Kam ein Teil der abgehenden Menge ohne Kurs herein, ging mehr ab, als gebucht war, oder hat der Abgang selbst keinen Kurs, ist sein Ergebnis nicht bekannt: Der Export bucht dafür keine Zeile und nennt ihn bei den Prüfungen, die Buchungsdetails sagen, warum.
- **Wo man nachsieht**: in den Details der Buchung (_Abgang: Anschaffungskosten 20,00 EUR nach FIFO, Ergebnis +15,00 EUR_), im Jahresauszug eines Krypto-Kontos (die Rechnung _Realisiertes Ergebnis_: Wert der Abgänge − Anschaffungskosten = Gewinn oder Verlust, mit dem Verfahren) und in der Bestandsliste (die Ergebnisse seit dem vorigen Stichtag, Seite und PDF).
- **Die crypto-ledger-Datei** (`schema/crypto-ledger.v1.schema.json`) hat kein Feld für Anschaffungskosten oder Ergebnis, und ihre Bewegungen erlauben keine weiteren Felder: Sie bleibt, wie sie ist. Das Ergebnis folgt aus den Bewegungen und dem Verfahren.

Verfahren und die beiden Konten sind **mit der Steuerberatung abzustimmen**; Belege macht Vorschläge, nie „das richtige“. Das ist keine Steuerberatung.

**Jahresauszüge**: Dasselbe Menü gibt die Auszüge aller Konten eines Geschäftsjahres (ein ZIP) oder eines Kontos, mit Anfangs- und Endbestand – auch für ein Konto ohne Buchung im Jahr, als Saldenbestätigung.

**Der Schlussteil eines Jahresauszugs** besteht aus kleinen Rechnungen unter den Buchungen, jede mit Vorzeichen vorn und einem Strich über dem Ergebnis. So lässt sich jede Zahl aus den gezeigten Zeilen nachrechnen (`app/src/lib/export/statement-closing.js`; ein Test rechnet die gedruckten Zahlen auf den Cent und die kleinste Einheit nach). Es steht nur da, was für das Konto zutrifft:

- **Menge** (beim Euro-Konto: **Saldo**): Anfangsbestand + Zugänge − Abgänge = Endbestand, mit der Quelle der Bestände und ob sie abgestimmt sind. Sind sie es nicht, folgen die Zahl der Buchungen, der Bestand der Quelle und die Differenz. Auch im Monatsauszug.
- **Buchwert** (#1255), mit dem Verfahren: Anfangsbestand zum Buchwert + Zugänge zu Anschaffungskosten ± eigene Umbuchungen − Abgänge zu Anschaffungskosten ± _Verschiebung zwischen den Konten_ ± frühere Abschreibung, die mit den Einheiten ging, ± Ab- oder Zuschreibung zum Stichtag = Endbestand zum Buchwert. Der Anfangswert ist der, den die Bestandsliste des vorigen Stichtags für das Konto führt (kein Marktkurs: Ein Anfangsbestand wird nicht neu bewertet), der Endwert der dieses Stichtags.
- **Realisiertes Ergebnis** (#1224): Wert der Abgänge − Anschaffungskosten der Abgänge = Gewinn oder Verlust, wie der Export es bucht.
- **Wert am <Datum>** (#1220): Endbestand × Schlusskurs = Marktwert, und wo der anzusetzende Wert steht: _Anzusetzender Wert: Bestandsliste BL-<Datum>, Zeile <n>_. Eine Zahl dafür steht hier nicht, denn der Niederstwert gilt in der Voreinstellung je Asset über alle Wallets. Der Kurs ist der der Bestandsliste, auf demselben Weg gefragt; die beiden Dokumente stimmen überein.
- **Hinweise**: nummeriert und nur die, die zutreffen – Quelle und Zeitpunkt des Schlusskurses, was _AK_ und ein Stern bedeuten, die Quellen der Tageskurse.

**Die Verschiebung zwischen den Konten.** Werden die Anschaffungskosten je Asset über alle Konten geführt (die Voreinstellung), trägt ein Konto den Anteil, der seiner Menge entspricht. Ein Abgang auf einem Konto ändert deshalb den Anteil der anderen. Der Auszug zeigt das als eigene Zeile. Sie ist aus den Beständen hergeleitet und steht nur da, wenn sie über alle Konten des Assets genau null ergibt; sonst sagt der Auszug, dass sich der Buchwert nicht herleiten lässt.

**Was nicht bekannt ist, steht als solches da, nie geschätzt.** Statt der Buchwert-Rechnung steht der Grund, wenn die Quelle einen anderen Anfangsbestand meldet, als die Buchungen ergeben (der Bestand ist älter als die Buchungen), wenn mehr ab- als zuging, wenn ein Zugang keinen Euro-Wert hat oder wenn eine Buchung in den Beständen nicht mitzählt. Am Anfangsbestand steht dann _nicht bekannt_, nie 0. Weicht nur der Endbestand ab, gilt die Rechnung für die Menge der Buchungen und sagt es. Wo kein Buchwert durch den Zeitraum führt, und im Monatsauszug, stehen unter _Euro-Beträge der Buchungen_ die Beträge nach Art, **ohne Summe**: Sie würde Umbuchungen zu Anschaffungskosten mit Verkäufen zum Tageskurs mischen und sich bei Menge 0 wie ein Bestand oder Gewinn lesen.

**Kein Schlusskurs.** Bevor die Dateien entstehen, nennt das Menü jedes Konto, das ohne Wert bliebe, mit dem Grund (Netzwerk pausiert, keine Bridge, die Antwort der Quelle), und bietet _Noch einmal versuchen_ und _Trotzdem erstellen_ an. Ein Endbestand von 0 ist 0,00 wert und braucht keinen Kurs. Trotzdem erstellt, führt der Auszug bis zum Endbestand zu **Anschaffungskosten** und sagt: _Zum 31.12.2026 liegt kein Schlusskurs vor._ Was in der App einzuschalten wäre, gehört nicht in ein Dokument; die Bestandsliste als PDF hält es ebenso.

**Handel.** Der Auszug sagt, was ein Handel mit dem Asset des Kontos gemacht hat, aus der Richtung der Buchung und der Gegenseite: _Verkauf gegen EUR_, _Kauf gegen EUR_, _Tausch in ETH_, auf dem Euro-Konto _Verkauf von BTC_, und _Handel, Abgang_, wo die Gegenseite nicht in den Büchern ist. Kraken meldet Sofortkauf, Sofortverkauf und Tausch mit denselben zwei Typen, darum steht an der gespeicherten Buchung immer _Kauf_; sie wird nicht geändert.

Die Auszüge sind PDF/A-2b, wie die Bestandsliste. Die Zahlen sind aus den Büchern vorbereitet; die Steuerberatung bestätigt sie.

### Bankkonten in Fremdwährung (§ 256a HGB, #1222)

Ein Bankkonto in einer anderen Währung als Euro (ein USD- oder CHF-Konto aus einer CAMT-Datei oder über Enable Banking) bekommt auf derselben Seite und in der Bestandsliste einen eigenen Abschnitt, nummeriert nach den Krypto-Zeilen: den **Saldo zum Stichtag** aus den Buchungen, abgeglichen mit dem Saldo, den die Bank gemeldet hat, wo es einen gibt (Monatsendsaldo eines Auszugs oder der des letzten Abrufs); den **Kurs**; den **Euro-Wert**; den **Buchwert** – die Summe der Euro-Beträge der Buchungen zu ihren Tageskursen –; und die **Differenz**, ein Kursgewinn (> 0) oder Kursverlust (< 0) zum Stichtag.

- **Kurs**: der EZB-Referenzkurs des Stichtags oder der letzte davor (das Dokument sagt es: _Referenzkurs vom 30.12., letzter vor dem Stichtag_), als Devisenkassamittelkurs nach § 256a HGB. Er kommt über `@le-space/rates` (`closingRate(…, { reference: true })`, Grundlage `reference`), so wie die App die EZB schon fragt – kein neuer Host. Ein Kurs von Hand mit Begründung geht vor, wie bei Krypto. Bei einer Restlaufzeit bis zu einem Jahr gelten Anschaffungskosten- und Realisationsprinzip nicht; der Wert ist der Saldo zu diesem Kurs, ob über oder unter dem Buchwert.
- **Zu buchen** ist die Änderung der Differenz seit dem vorigen Stichtag: was damals gebucht wurde, wird nicht noch einmal gebucht. Die Differenz enthält auch die Kursergebnisse der Zahlungen des Jahres (jede zu ihrem Tageskurs gebucht); nach der Buchung steht das Sachkonto der Bank auf Saldo × Referenzkurs.
- **Eine Einstellung** (_Einstellungen → Bankkonten in Fremdwährung_) entscheidet, ob die Differenz **nur angezeigt** (Vorgabe) oder **auch gebucht** wird: dann enthält der DATEV-Export des letzten Monats des Geschäftsjahres je Konto eine Zeile zum Stichtag – ein Gewinn auf dem Sachkonto der Bank gegen das Ertragskonto, ein Verlust gegen das Aufwandskonto – mit `BL-<Datum>/<Zeile>` in Belegfeld 1, das auch einen zweiten Export vor doppelten Zeilen schützt. Die beiden Konten werden unter _Einstellungen → Buchhaltung (DATEV)_ neben den anderen gespeichert, vorbelegt mit einem Vorschlag (SKR03 2660 / 2150, SKR04 4840 / 6880 oder die Konten, die der importierte Kontenplan für Kursdifferenzen nennt); bevor sie einmal gespeichert sind, entsteht keine Zeile, und Seite und Export sagen es (#1230). Ohne Sachkonto am Bankkonto, ohne Kurs oder mit Buchungen ohne Euro-Betrag entsteht keine Zeile, und die Seite sagt warum. **Behandlung und Konten mit dem Steuerberater abstimmen.**
- **Der Jahresauszug** eines solchen Kontos hat denselben Schlussteil wie der eines Krypto-Kontos: den Saldo in der Währung; den Buchwert zu Tageskursen (Anfang + Eingänge − Ausgänge = Ende); Saldo × Referenzkurs = Wert in Euro − Buchwert = Kursgewinn oder -verlust, nicht realisiert; und die Zeile in der Bestandsliste (`BL-<Datum>, Zeile <n>`) – die Zahlen der Liste.
- **Stablecoin-Wallets** (USDC, USDT) bleiben Krypto-Konten, bewertet zu 1 USD × EZB-Kurs.

## Eine Wallet, die zu einem Zeitpunkt übernommen wurde

Eine Wallet oder ein Börsenkonto kann es schon gegeben haben, bevor es der Firma gehörte: mit den Schlüsseln übergeben – etwa als Sachdarlehen –, ohne Bewegung auf der Chain. Ihr Verlauf, wie Belege ihn liest, beginnt dann früher als die Bücher der Firma. _Integrationen → Wallets → ⋯ → Übernommen am …_ sagt, ab wann das Konto zählt (`app/src/lib/takeover/`).

- **Der Zeitpunkt** ist ein Tag und eine Uhrzeit in der Zeitzone der Bücher. Geschnitten wird nach dem Zeitpunkt der Buchung, nicht nach ihrem Tag: Eine Zahlung später am selben Tag gehört der Firma.
- **Der Bestand von da** – die Summe der Buchungen vor diesem Zeitpunkt – kommt als **eine Buchung** zu diesem Zeitpunkt in die Bücher, bewertet zum Kurs dieses Zeitpunkts wie jede Wallet-Buchung, mit der Quelle des Kurses. Dieser Wert sind die Anschaffungskosten der Firma: ein Los für FIFO und die Durchschnittsmethode. Ein Euro-Wert von Hand ist möglich und braucht eine Begründung, die beim Kurs steht.
- **Die Gegenseite** ist das Darlehen eines Darlehensgebers – die Buchung trägt dann die Darlehensmarke und ist die Auszahlung dieses Darlehens auf der Darlehensseite, verzinst ab diesem Tag – oder ein Sachkonto, das du nennst. Mit Darlehensgeber wird das gespeicherte Darlehenskonto an der Buchung bestätigt; solange es nicht gespeichert ist, hat die Buchung kein Konto und die Prüfliste des Exports wartet darauf.
- **Was davor bewegt wurde**, bleibt unter Zahlungen stehen, mit der Marke _Vor der Übernahme_, und ist nicht in den Büchern: kein Bestand, kein Los, keine Zeile in einem Auszug oder im Export, kein Beleg und kein Konto verlangt, nicht in den Summen auf Home. Die Exportseite nennt, wie viele Buchungen eines Monats draußen blieben.
- **Die Salden gehen weiter auf.** Die Buchung der Übernahme steht für das, was da war: Buchungen und gemeldeter Saldo der Wallet ergeben dasselbe wie zuvor. Monatssalden, die eine Quelle für Monate vor der Übernahme gemeldet hat, werden nicht verglichen; der Monat der Übernahme beginnt bei null.
- **Ändern und Zurücknehmen.** Eine Übernahme lässt sich neu setzen – anderer Zeitpunkt, andere Gegenseite, anderer Wert – oder zurücknehmen; ihre Buchung wird dann gelöscht und eine neue angelegt. Ein früherer Export zeigt die weggefallenen Zeilen mit dem Grund _Übernahme_ und die neue Buchung als hinzugekommen. Bringt ein späterer Import ältere Bewegungen, sagt die Zeile der Wallet, dass der Bestand zur Übernahme nicht mehr passt; still geändert wird nichts.
- Die Krypto-Hauptbuch-Datei (`schema/`) führt die Übernahme als gewöhnlichen Zugang und lässt weg, was davor bewegt wurde.

Ob die früheren Bewegungen privat waren, welcher Wert als Anschaffungskosten gilt und was eine Übergabe ohne Überweisung für die Verfügungsmacht bedeutet, klärt die Steuerberatung; Belege hält fest, was du sagst. Keine Steuerberatung.

## Tagessalden (#1208)

_Zahlungen → Export → Tagessalden_ öffnet die Seite **Tagessalden**: den Saldo jedes Wallets und Börsenkontos am Ende eines Tages, berechnet aus den Buchungen (`@le-space/holdings/daily`, im Browser wie in Node).

- **Das Tagesende** ist 23:59:59 in der Zeitzone der Bücher, der für den Bilanzstichtag eingestellten (Standard Europe/Berlin). Eine Buchung um 23:30 UTC am 31. Dezember zählt in Berlin am 1. Januar. Die Seite nennt das Tagesende auch in UTC.
- **Ein Tag vor der ersten Buchung eines Kontos hat keinen Saldo**, nicht null. Die Seite listet die Konten ohne Saldo an dem Tag und warum: noch keine Buchung (mit dem Tag der ersten), gar keine Buchung, oder kein Kurs für den Tag. Wo der **erste Auftritt eines Kontos belegt** ist, unterscheidet sie zwei Fälle: Einem Konto, das es an dem Tag noch nicht gab, fehlt nichts, es steht in einer ruhigen Zeile (_n Konten gab es noch nicht_); ein Konto, das es da schon gab und das so früh keine Buchung hat, meldet _Historie fehlt_ mit beiden Tagen. Belegt durch die erste Transaktion des Assets auf der Chain – wo der Reader des Wallets vom Beginn der Adresse an gelesen hat: EVM, Bitcoin, Filecoin, Hedera, Cosmos ab Block 1 oder vom Indexer ergänzt, die Token auf NEAR; nicht natives NEAR, nicht Solana, nicht Monero –, durch den ersten Eintrag des Assets in Krakens Ledger, sobald es ab einem Tag vor Krakens Gründung (2011) abgerufen wurde, oder durch die eigene Angabe _gibt es seit_ mit Begründung, der ein Beleg aus einer Quelle immer vorgeht. Bei einem übernommenen Wallet ist der Moment der Übernahme der Beginn: Davor gehörte das Konto nicht der Firma. Ein Konto, dessen Beginn niemand belegt hat, behält seinen Hinweis. Die **Bestandsliste** nutzt dieselbe Angabe: Ein Konto ohne Buchung bis zum Stichtag zählt sie mit null, und unter _Hinweise_ (Seite und PDF/A) nennt sie die Konten, bei denen das eine Lücke sein kann – erste Buchung nach dem Stichtag ohne belegten Beginn, _Historie fehlt_, oder gar keine Buchung, während die Quelle einen Saldo meldet.
- **In Euro zum Tageskurs**: der Kurs, mit dem eine Buchung dieses Tages bewertet wurde, sonst der Tageskurs über die Bridge (Kraken, CoinGecko, EZB, wie im Diagramm der Wallets; kein neuer Host). Ein Asset, das nur die Bücher selbst bewerten (Pool-Kurs, Kurs von Hand), behält den Kurs seiner letzten Buchung, und die Seite sagt das. Ohne Bridge oder bei pausiertem Netzwerk wird nichts gefragt: ein Wert nur, wo die Bücher den Tageskurs haben.
- **Abgeglichen mit den Quellen** am Tag ihres Zeitpunkts: der eigene Saldo der Quelle am Ende jedes UTC-Monats (Explorer, Wallet-Historie, Krakens Ledger), der beim letzten Abgleich gelesene Saldo und ein **Saldo von Hand** mit Begründung, für eine Quelle, die sich nicht lesen lässt. Eine Abweichung steht an diesem Tag.
- **Ein Konto Tag für Tag**: ein Monat auf einmal, der neueste Tag zuerst, mit der Veränderung jedes Tages und der Zahl seiner Buchungen; dort werden die Salden von Hand eingetragen und in den versiegelten Einstellungen der Bücher gehalten (`dailyBalances`).
- **CSV**: alle Konten an dem Tag (`Tagessalden_<Datum>.csv`) oder ein Konto für den gezeigten Monat; Semikolon, Dezimalkomma, UTF-8 mit BOM, wie die Bestandsliste. Mengen ungekürzt, Beträge in Euro, Quelle, Saldo, Differenz und Begründung des Abgleichs.

## Im Export

Der Buchungstext einer Krypto-Buchung endet mit der Menge, zum Beispiel `Konto B -0,015 BTC`. DATEV erlaubt 60 Zeichen. Reichen die nicht, wird der Name gekürzt, nie die Menge. Der Umsatz steht wie bei jeder anderen Zeile in Euro.

Jede eigene Wallet kann drei Angaben haben. Du setzt sie beim Hinzufügen oder später unter _Bezeichnung, Konto, Kostenstelle_:

- **Bezeichnung** (Projekt, Zweck): Sie ersetzt das Adressende an allen Asset-Konten der Wallet, etwa `Projekt Nord · USDC (Ethereum)`.
- **Konto, je Asset eines:** geht in den DATEV-Export (_Konto_).
- **Kostenstelle:** gilt für alle Asset-Konten der Wallet, im DATEV-Export als _KOST1_.

**Jedes Asset hat sein eigenes Sachkonto.** Ein DATEV-Konto summiert in Euro. Stehen NEAR und USDC auf einer Nummer, lassen sich Bestand und Gewinn je Asset nicht mehr auseinanderhalten. Deshalb hat der Dialog ein Feld je Asset-Konto (`Konto (Finanzkonto) für USDC`). Eine Änderung dort oder in einer Zeile unter _Einstellungen → Buchhaltung (DATEV)_ setzt nur die Nummer dieses Assets. Das Synchronisieren überschreibt nie eine Nummer, die ein Asset-Konto schon hat.

Beim Hinzufügen gilt die Nummer für das eigene Asset der Chain (NEAR, ETH, AKT …). Jedes weitere Asset bekommt danach seine eigene. Die Einstellungen schlagen eine vor: das Konto deines Kontenplans, das Wallet und Asset nennt („Wallet Projekt Nord USDC“), sonst die nächste freie Nummer nach deinen anderen Wallets. Nie eine, die schon ein anderes Asset hat.

Wallets von früher hatten eine Nummer für alle Assets, und das Synchronisieren gab sie jedem Asset-Konto. Ihre Konten behalten, was sie haben; nichts wird umnummeriert. _Einstellungen → Buchhaltung (DATEV)_ zeigt jedes Sachkonto, auf dem zwei verschiedene Assets stehen, etwa „ETH und USDC teilen 1210 – eigenes Konto für USDC eintragen“. Daneben steht ein Vorschlag für das Asset, das umziehen soll. Geändert wird erst, wenn du ihn übernimmst und speicherst. Börsenkonten (Kraken) hatten schon je Asset ein Konto mit eigener Nummer; die Prüfung gilt für sie genauso.

Der Export liest das Sachkonto jedes Kontos, wenn er läuft; die Buchungen speichern es nicht. Noch nicht exportierte Monate gehen also mit der neuen Nummer hinaus. Monate, die schon beim Steuerberater sind, stehen dort auf dem alten gemeinsamen Konto. Sie brauchen eine Umbuchung vom alten auf das neue Konto oder einen neuen Export dieser Monate.

## In der App

Die Detailansicht einer Zahlung zeigt **Menge** (`-0,015 BTC`) und **Kurs**: `60.000,00 EUR je BTC · Kurs um 20:05 UTC, 01.09.2026 (Kraken, Handel 4242)` für einen Kurs zur Uhrzeit der Buchung, `60.000,00 EUR je BTC · Tageskurs (Eröffnung) · CoinGecko, 01.09.2026` für den Tageskurs. Die Bewertung hält den Zeitpunkt des Kurses (`at`), seine Quelle, den Handel (`ref`) und `precision` fest.

**Wer sendet, wer empfängt.** Eine Krypto-Buchung nennt immer beide Seiten, `Von … → An …`, in der Liste und im Detail. Jede Seite heißt nach dem ersten Punkt, der zutrifft:

1. eine eigene Wallet, mit ihrem Namen und markiert als _eigene_;
2. ein Partner, der unter dieser Adresse bekannt ist;
3. ein Modul, das der Abruf nennt (Staking, IBC, Gebührensammler);
4. sonst die Kurzadresse, markiert als _fremde Adresse_. Die volle Adresse erscheint beim Darüberfahren.

Ein IBC-Empfänger wird auf seiner eigenen Chain gesucht. Eine Netzwerkgebühr geht von der eigenen Wallet an _Netzwerk (Gebühr)_. Die Überschrift in der Liste ist der Name der Gegenseite, nie eine volle Hex-Adresse (`bank/payee.js`).

**Die Mail zu einer Krypto-Zahlung finden.** Bei einer Buchung einer eigenen Wallet sucht _Im privaten Postfach suchen_ nach dem, was die Bestätigung eines Anbieters nennt:

- den Hash,
- die Gegenadresse,
- die Menge, genau und auf zwei Stellen, mit Punkt und mit Komma,
- im Zeitraum ± 3 Tage,
- als Text den Anbieter, den Belege für diese Adresse gelernt hat, sonst das erste Wort des Memos.

Nicht gesucht wird der Euro-Betrag. Der ist unsere eigene Bewertung.

Ordnest du einer Wallet-Zahlung einen Beleg zu, lernt Belege deren Adresse. Sie steht dann als `addr:<Chain oder evm>:<Adresse>` unter den Aliasen des Partners. Die nächste Zahlung an dieselbe Adresse bekommt so die Punkte für diesen Anbieter, und die Suche nimmt seine Mail-Domains.

Ein Eingang mit Memo, den sonst nichts erklärt, sagt dir: Meist ist das deine eigene Auszahlung von einer Börse, mit dem Memo, das du dort eingetragen hast.

**Welche Belege eine Krypto-Zahlung bekommt.** Für eine Buchung einer eigenen Wallet kommt ein Beleg oder eine Mail nur in Frage, wenn er die Zahlung nennt. Das gilt bei den Vorschlägen, beim KI-Vorschlag und beim automatischen Abgleich. Gesucht wird in Betreff, Mailtext, ausgelesenem Text, Dateiname und Nummer, und zwar nach:

- dem Hash,
- der Gegenadresse,
- oder der Menge zusammen mit dem Asset-Kürzel, mit mindestens drei signifikanten Ziffern.

Das steht in `cryptoEvidence` in `matching/view.js`. Auch eine eigene Rechnung kommt in Frage, von der die Rechnungs-App sagt, dass sie mit genau dieser Transaktion bezahlt wurde ([matching.de.md](matching.de.md#eine-eigene-rechnung-auf-ihrer-bezahlseite-in-usdc-oder-bitcoin-bezahlt)). Ein naher Euro-Betrag ist kein Zeichen, denn Krypto wird zum Tageskurs bewertet. Von Hand lässt sich jeder Beleg unter _Alle Belege_ zuordnen.

Ein Link in einer Mail wird vor dem Versand an das Sprachmodell auf seinen Host gekürzt (`[LINK host]`). Ein Hash, der nur in einem Explorer-Link steht, wird darum im Mailtext gefunden, nicht in einer PDF.
