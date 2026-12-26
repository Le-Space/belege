# Messplan: Kosten und Zeiten einer vertraulichen VM je Session

Stand: 26.12.2026 · Status: **freigegeben; Aleph gemessen (5 Läufe), Phala blockiert (keine Quote)** (Ergebnisse in § 8) · gehört zu [confidential-vm-api.md](confidential-vm-api.md), § 9.5

Die kaufmännische Rechnung (§ 9 des Konzepts) steht auf Annahmen. Diese Messung ersetzt sie. Sie kostet Geld und startet VMs. Deshalb läuft sie **erst nach Nicos ausdrücklicher Freigabe**.

---

## 1. Was schon ohne Messung feststeht (öffentliche Preise, 24.12.2026)

|                  | Phala `tdx.small`                                                                                                                                                                                     | Aleph, vertraulich (SEV-SNP)                                                                                                                                    |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ausstattung      | 1 vCPU, 2 GB RAM, 20 GB Platte                                                                                                                                                                        | je Compute Unit (CU) 1 vCPU, 2 GB RAM, 20 GB; die Bridge nutzt 2 CU                                                                                             |
| Preis            | ca. **0,058–0,06 $ je Stunde** ([Instance Types](https://cloud.phala.com/about/instance-types), [Pricing](https://phala.com/pricing)); Platte ca. 0,000139 $ je GB und Stunde, auch wenn die VM steht | **28.500 Credits je CU und Stunde** (Aleph-Preis-Aggregat, `instance_confidential`); Le Space rechnet das in den Bridge-Plänen als ≈ 11,7 ct je Stunde für 2 CU |
| Abrechnungstakt  | **je Sekunde bzw. Minute**, nur solange die VM läuft, ohne Mindestlaufzeit ([Billing](https://cloud.phala.com/about/billing))                                                                         | **unbekannt** → messen                                                                                                                                          |
| Folge für 30 min | ≈ 0,03 $ + Platte ≈ **0,03 €**                                                                                                                                                                        | ≈ 0,06 € bei Abrechnung je Minute, ≈ 0,12 € bei Abrechnung je Stunde                                                                                            |

Die Rechnung im Konzept nimmt 0,15 € VM-Kosten je Session an. Bei Phala liegt der Preis also deutlich darunter. Bei Aleph hängt es vom Abrechnungstakt ab. Das ändert den Break-even nur wenig, weil die VM-Kosten ohnehin ein kleiner Posten sind. Gemessen werden müssen trotzdem die Fehlstartquote, Kosten, die man nicht sieht, und der Abrechnungstakt.

---

## 2. Was gemessen wird

| Größe                                                                                  | Warum                                                           | Phala                                                            | Aleph                                                    |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------- |
| Zeit je Phase: Anfrage → provisioniert → VM erstellt → attestiert → erreichbar (HTTPS) | Wartezeit des Kunden, Gültigkeitsfenster der x402-Autorisierung | ✓                                                                | ✓                                                        |
| Fehlstartquote und Gründe                                                              | Posten „Fehlstarts“                                             | ✓                                                                | ✓                                                        |
| tatsächlich abgerechnete Kosten je Session (30 min)                                    | Posten „VM“                                                     | Phala-Abrechnung im Dashboard                                    | `aleph credit summary` / `history` vor und nach dem Lauf |
| Abrechnungstakt                                                                        | 30 min oder 1 h bezahlt?                                        | aus der Abrechnung bestätigen                                    | aus dem Credit-Verlauf ablesen                           |
| Kosten nach dem Stop (Platte, Speicher)                                                | versteckte Kosten                                               | ✓ (Platte wird auch gestoppt berechnet)                          | ✓ (STORE, Volumes)                                       |
| Gas je Start                                                                           | Posten „Gas“                                                    | `register_bridge` auf NEAR Testnet (Gas in NEAR, in € umrechnen) | –                                                        |
| Laufzeit einer Query in der Pipeline                                                   | Wie viele Queries passen in 30 min, CPU-Last                    | lokal (§ 4)                                                      | lokal (§ 4)                                              |

---

## 3. Stellvertreter: die Bridge-Images

Ein Eigenbeleg-Image gibt es noch nicht. Gemessen wird deshalb mit den **Bridge-Images**, die schon laufen. Boot, Attestierung und Abrechnung hängen von der Plattform ab, nicht vom Inhalt. Der Unterschied (ein offener Port 443, eine andere Anwendung) wird später mit einem einzelnen Lauf des echten Images nachgeprüft.

### 3.1 Phala: 20 Läufe

- **Werkzeug:** `bridge/tee/launcher/scripts/start-as-browser.mjs` gegen den gehosteten Testnet-Launcher (`https://bridge-launcher.le-space.de`). Das Skript schreibt jeden Schritt mit Sekunden seit dem Start (`ts()`). Danach ein `request_stop`.
- **Je Lauf:** Start, 30 min laufen lassen (damit die Abrechnung einer Session entspricht), Stop. Die Zeit bis zum Löschen notieren.
- **Grenzen des Launchers auf Testnet:** höchstens 2 VMs gleichzeitig, 6 VM-Stunden je Tag, 60 min Laufzeit. 20 Läufe × 30 min = 10 VM-Stunden → **auf zwei Tage verteilen**, je zwei Läufe parallel.
- **Braucht:** ein Testnet-Books-Konto mit Schlüssel in `~/.near-credentials` (nur Testsecrets, nichts ausgeben), `BRIDGE_CONTRACT_ID`, `LAUNCHER_URL`.
- **Kosten:** 10 h × 0,06 $ + Platte ≈ **0,70 $**; NEAR-Testnet-Gas kostenlos.
- **Wichtig:** Die Läufe laufen gegen den gemeinsamen Testnet-Launcher. Vorher mit der Session absprechen, die die Belege-Bridge auf Phala betreut, damit die Grenzen nicht deren Tests blockieren.

### 3.2 Aleph: 10 Läufe

- **Werkzeug:** der Workflow `Bridge on a confidential node` (`.github/workflows/bridge-try.yml`). Er misst jeden Schritt, schreibt eine Tabelle in die Zusammenfassung des Laufs und vergisst die VM am Ende, auch wenn etwas fehlschlägt.
- **Eingaben:** `rootfs_item_hash` = das aktuelle Bridge-Image (`HOSTED_IMAGE` in `app/src/lib/integrations/hosted-bridge.js`), `keep_minutes` = so viel, dass die VM insgesamt ~30 min läuft, `auto_stop_minutes` leer.
- **Knoten:** 2–3 verschiedene SEV-SNP-Knoten (`crn`), nach Möglichkeit **einer in der EU**. Das beantwortet nebenbei die offene Frage nach EU-Knoten.
- **Reihenfolge:** Die Concurrency-Gruppe `bridge-try` lässt die Läufe nacheinander laufen. Ein Lauf dauert laut Workflow bis zu ~30 min für Boot und Prüfungen plus Haltezeit, 10 Läufe also rund **einen halben bis ganzen Tag**.
- **Kosten:** 10 × ~40 min × 2 CU ≈ 13 VM-Stunden ≈ **1,50–3 €** in Aleph-Credits (je nach Abrechnungstakt). Dazu Minuten von GitHub Actions. Sind die Minuten der Organisation gesperrt, läuft er auf dem eigenen Aleph-Runner.
- **Abrechnung:** `aleph credit summary` für die Adresse von `ALEPH_PRIVATE_KEY` vor dem ersten und nach dem letzten Lauf; mit `history` pro Lauf zuordnen. Keine Schlüssel und keine Adressen ins Repository.

### 3.3 Gesamtkosten

|                                             | Kosten         |
| ------------------------------------------- | -------------- |
| Phala, 20 × 30 min                          | ≈ 0,70 $       |
| Aleph, 10 × ~40 min, 2 CU                   | ≈ 1,50–3 €     |
| Puffer für Fehlstarts und eine Wiederholung | ≈ 2 €          |
| **Summe**                                   | **unter 10 €** |

---

## 4. Laufzeit einer Query (kostenlos, lokal)

- `npm run local -- --chain near --network mainnet --address <Testkonto> --month <Monat> --preview` in `~/Projects/eigenbeleg-agent`, je Dokumentart (`eigenbelege`, `kontoauszug`, `beide`) und für 1, 3 und 10 Adressen, mit Zeit und Spitzen-RAM (`/usr/bin/time -l`).
- Ziel: Wie viele Queries schafft eine VM mit 1 vCPU / 2 GB in 30 min, und reicht `tdx.small` bzw. 1 CU, oder braucht es 2?
- Nur öffentliche Testkonten, keine Daten von Kunden. Ergebnisse ohne Adressen, nur Zeiten und Anzahl.

---

## 5. Nebenbei klären (kostenlos, nur lesen)

- **Phala:** TLS-Passthrough im dstack-Gateway für unser Konto (Doku, Support); Auftragsverarbeitungsvertrag.
- **x402:** maximales Gültigkeitsfenster einer Autorisierung beim Facilitator (Base, EIP-3009 `validBefore`) und bei der NEAR-Delegate-Action (`max_block_height`) für 15–20 min; Gebühren des Facilitators.
- **Aleph:** schnellerer Weg zu HTTPS als 2n6 (IPv6 direkt, Zertifikatsschlüssel im Report).

---

## 6. Ergebnisvorlage

Je Lauf eine Zeile, in einer Datei außerhalb des Repositorys (im Notizordner der Session). Ins Konzept kommen nur Mittelwerte, Streuung und die Fehlstartquote.

| Lauf | Backend | Knoten/Region  | Anfrage → attestiert (s) | → erreichbar (s) | Stop → gelöscht (s) | Laufzeit (min) | abgerechnet | Fehlstart (Grund) |
| ---- | ------- | -------------- | ------------------------ | ---------------- | ------------------- | -------------- | ----------- | ----------------- |
| P01  | Phala   | US-WEST-1      |                          |                  |                     | 30             |             |                   |
| A01  | Aleph   | `<crn-Präfix>` |                          |                  |                     | ~40            |             |                   |

**Danach:** § 9.2 des Konzepts mit den gemessenen Werten füllen (VM je Session, Fehlstartquote, Gas), die Rechnung neu machen, Preise noch einmal vorlegen.

---

## 7. Freigabe

Zum Start braucht es von Nico:

1. die Freigabe der Kosten (unter 10 €, Aleph-Credits und ein wenig Phala-Guthaben);
2. die Wahl, wer die Läufe macht: diese Session oder eine eigene Mess-Session;
3. für Phala die Absprache mit der Session der Belege-Bridge wegen der gemeinsamen Grenzen des Testnet-Launchers.

---

## 8. Ergebnisse (24.12.2026)

### 8.1 Aleph: so rechnet Aleph ab (gemessen 26.12.2026)

Die Credit-Historie der Adresse, die `bridge-try` bezahlt (öffentlich), zusammen mit den Läufen A01–A05 (§ 8.3):

- Ein Dienst von Aleph schreibt **jede Stunde um :30 UTC** einen Schnappschuss der laufenden VMs (POST `aleph-network-executions`). Etwa 7 min später bucht Aleph für jede VM darin die Zeit **seit ihrem Start bzw. seit dem letzten Schnappschuss** ab, minutengenau.
- A05 (gestartet 14:19:26, vergessen 15:31:05) stand in den Schnappschüssen 14:30:34 und 15:30:34. Abgebucht: **10.568 Credits** (≈ 11,1 min) und **57.004 Credits** (60 min). Die letzte Minute nach 15:30 kostete nichts.
- A01–A04 lagen ganz zwischen zwei Schnappschüssen (12:38–12:48, 12:50–13:17, 13:43–14:00, 14:01–14:18) und wurden **nicht berechnet**, auch A02 nicht, das über die volle Stunde lief. Das passt zu den beiden älteren Läufen vom 07.11. und 01.12.
- Preis: 2 CU vertraulich = 950 Credits/min = 57.000 Credits/h; 1 Mio. Aleph-Credits ≈ 1 $ (so rechnet Le Space Credits, `products.js`) → **≈ 0,057 $/h ≈ 0,053 €/h**.
- Folge für eine Session der Länge L (Start zufällig in der Stunde): Unter 60 min wird sie mit Wahrscheinlichkeit L/60 berechnet, dann für die Zeit bis zum Schnappschuss. **Im Mittel L²/120 min**, höchstens L. Eine Session von 30 min kostet im Mittel ≈ 7,5 min ≈ 0,007 $, höchstens 30 min ≈ 0,03 $. Ab 60 min im Mittel L − 30 min.
- Vorsicht: Das ist Alephs heutiges Verfahren, kein zugesagter Tarif. Ändert Aleph den Takt, gilt der volle Minutenpreis (30 min ≈ 0,03 $). Die Rechnung im Konzept nimmt deshalb weiter 0,06 € je Session an.

### 8.2 Phala: Lauf gestartet, nicht attestiert

- 13:01 UTC Pilot: `request_start` ging durch, dann brach mein Skript an einem Netzfehler auf meiner Seite ab. Ich habe sofort `request_stop` gesendet (nach 17 s beantwortet). Keine VM blieb übrig.
- 13:06 UTC Lauf P01: provisioniert und Env-Key nach 10,8 s, Env hochgeladen nach 13,3 s (`booting`). Danach kam **keine Attestierung**; nach 622 s wurde der Start ohne Bridge beantwortet (Abbruch des Launchers nach 10 min). Stop gesendet, die Schleife habe ich angehalten.
- **Ursache (berichtigt 26.12.2026):** Der Launcher hat den Start auf NEAR mit `request_answered … "outcome": "no quote in time"` beantwortet. Weder in diesem Lauf noch davor gab es ein `register_bridge` des Launchers, auch kein fehlgeschlagenes. Die VM hat ihre Quote also **nie an den Launcher geschickt**. Der Vertrag hat nichts abgelehnt. Ursache (Session „phala-no-quote“, 26.12.2026): Der Quote kommt etwa 55 s nach „VM created“ beim Launcher an, wird aber mit `400 bad fetch key` abgelehnt, ohne Zeile im Log. Das Image, das der Launcher startet, stammt vom 13.11. und schickt noch keinen `fetch_key_hash`. Der Launcher verlangt ihn seit der Härtung 0aada58 vom 21.11.; ein neues Image wurde danach nicht gebaut. Abhilfe (Nicos Entscheidung): neues dstack-Image bauen, `BRIDGE_IMAGE` auf dem Host umstellen, Teststart, dann `approve_measurements` mit den Werten aus diesem Quote.
- Nebenbefund: Der Compose-Hash, den der Launcher nennt (`441dafb96004…`), steht nicht in `get_approved_measurements` (dort fünf andere). Sobald eine Quote ankommt, muss das Release wohl auch noch freigegeben werden. Die Messwerte dafür (MRTD, RTMR0–2, Key-Provider-Digest) kommen aus der Quote selbst; ohne Quote gibt es nichts freizugeben.
- Kosten: zwei VMs zusammen ≈ 12 min ≈ 0,01 $.

### 8.3 Aleph-Läufe A01–A05 (26.12.2026)

`bridge-try` auf main, Image `c6bd5ec9…` (das `HOSTED_IMAGE` der App), Knoten `bb0aa1a9fc75`, 2 vCPU/2 GB, abwechselnd die beiden aktuellen Relays (`awake-expire-guitar-stumble`, `venture-bleak-artwork-spoon`). Relays veralten oft; aktuelle findet man über die Registrierungen auf Aleph (`channel simple-todo`, `type relay-bootstrap-v2`). Die am 24.12. geprüften Namen waren solche veralteten Namen, 2n6 war nicht ausgefallen.

| Lauf | Haltezeit | INSTANCE läuft (s) | 443 + Name (s) | Attest + Unlock (s) | Bridge bereit nach Unlock (s) | **Anfrage → Bridge bereit (s)** | HTTPS über 2n6 nach Unlock (s) | Stream direkt / Relay (ms) | erneut attestiert (ms) | RAM (MB) | abgerechnet    |
| ---- | --------- | ------------------ | -------------- | ------------------- | ----------------------------- | ------------------------------- | ------------------------------ | -------------------------- | ---------------------- | -------- | -------------- |
| A01  | 5 min     | 9                  | 6              | 5                   | 16                            | **36**                          | 225                            | 1.143 / 1.261              | 4.385                  | 269      | nein           |
| A02  | 15 min    | 7                  | 6              | 6                   | 19                            | **38**                          | 659                            | 1.567 / 2.009              | 6.185                  | 269      | nein           |
| A03  | 5 min     | 11                 | 4              | 6                   | 16                            | **37**                          | 666                            | 1.254 / 1.636              | 5.243                  | 270      | nein           |
| A04  | 5 min     | 12                 | 4              | 6                   | 16                            | **38**                          | 661                            | 1.316 / 1.794              | 5.185                  | 266      | nein           |
| A05  | 60 min    | 6                  | 6              | 6                   | 13                            | **31**                          | 659                            | 1.585 / 1.863              | 5.920                  | 277      | 67.572 Credits |

- **Fehlstarts: 0 von 5.** Zwei Läufe, die ich dazwischen mit leerem Relay-Namen abgeschickt hatte (Fehler in meinem Skript), brachen bei der Eingabeprüfung ab, bevor eine VM entstand; sie zählen nicht.
- **Bis zur attestierten, laufenden Bridge ≈ 35 s.** Das ist viel schneller als die ~3 min aus den Läufen im November.
- **HTTPS über den 2n6-Namen ist der Engpass:** einmal 4 min, viermal ≈ 11 min. Für den direkten Weg des Agents zur VM (Konzept § 3.1) ist das zu langsam. Über Stream und Relay ist die VM nach gut 1 s erreichbar.
- Stop → gelöscht: FORGET in 2–4 s angenommen.
- RAM: ≈ 270 MB von 1,7 GB belegt; 1 CU (1 vCPU/2 GB) reicht.

### 8.3a HTTPS ohne 2n6: Let's-Encrypt-Zertifikat für die IPv6 der VM (26.12.2026)

Ein Lauf von `bridge-try` auf einem Testzweig (danach gelöscht) mit einem zusätzlichen Schritt: Caddy kurz anhalten, `lego run --tls --profile shortlived --domains <IPv6>` in der VM, Caddy wieder starten.

- Die VM hat eine öffentliche IPv6 (`/128` im Gast). Let's Encrypt erreicht sie direkt auf 443.
- Validiert per TLS-ALPN, Zertifikat nach **5,0 s**, inklusive Anlegen des ACME-Kontos. SAN nur die IP-Adresse, Aussteller Let's Encrypt (YE2), gültig 6 Tage 16 h.
- Das Caddy aus Debian 12 (2.6) kann das nicht (keine ACME-Profile); dafür braucht das Image ein neueres Caddy oder einen ACME-Client.
- Kosten: keine (VM lief 16:32–16:40, zwischen zwei Abrechnungen).

### 8.4 Query-Laufzeit (lokal, kostenlos)

Eine eigene, öffentliche Testnet-Adresse, Kontoauszug für November 2026, ohne Lese-Schlüssel:

|                | Wert                                                                                                                 |
| -------------- | -------------------------------------------------------------------------------------------------------------------- |
| Gesamtzeit     | ≈ 36 s                                                                                                               |
| CPU            | ≈ 1,8 s                                                                                                              |
| Spitzen-RAM    | ≈ 150 MB                                                                                                             |
| Ohne Schlüssel | NearBlocks (öffentliches Mainnet-Konto) und der NEAR-RPC antworten mit **429**; mehrere Läufe sind daran gescheitert |

Folgen: 1 vCPU / 2 GB reicht deutlich. Die Laufzeit ist Warten auf Datenquellen. Eine VM braucht unsere Lese-Schlüssel, sonst scheitern Queries an Rate-Limits.

### 8.5 Ausgegeben

- Phala: ≈ 0,01 $ (zwei kurze VMs am 24.12.), NEAR-Testnet-Gas kostenlos.
- Aleph: 67.572 Credits ≈ 0,07 $ (nur A05) und ≈ 55 min GitHub-Actions-Minuten.

### 8.6 Was fehlt, um weiterzumessen

1. **Phala:** neues dstack-Image bauen und auf dem Host eintragen, Teststart, Release mit den Werten aus dem ersten Quote freigeben (siehe § 8.2). Dann dieselbe Schleife: 10 Läufe, sofort gestoppt, ≈ 0,05 $.
2. **Aleph:** erledigt (§ 8.1, § 8.3, § 8.3a).
