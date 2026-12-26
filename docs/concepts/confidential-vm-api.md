# Konzept: Die Eigenbeleg-API als Launcher für eine eigene vertrauliche VM

Stand: 24.12.2026 (Entscheidungen von Nico eingearbeitet) · Status: Entwurf, nichts davon gebaut · Sprache: Deutsch (interne Planung; Issues/PRs dazu auf Englisch)

## 0. Worum es geht

Gegen Aufpreis soll ein Kunde der API seine Anfrage nicht auf unserem normalen Server laufen lassen, sondern in **einer eigenen vertraulichen VM** (Phala/Intel TDX oder Aleph/AMD SEV-SNP), die erst auf seine Anfrage hin startet. Das heißt Wartezeit und mehrere Aufrufe: Die API wird zum **Launcher**. Danach spricht der x402-Agent des Aufrufers **direkt mit der VM**; die Eigenbeleg-API sieht keine Query.

### Welche API, welche „Query“

„Unsere API“ ist hier die **bezahlte x402-API von Eigenbeleg** (`~/Projects/eigenbeleg-agent`, `apps/api`, `https://eigenbeleg.le-space.de`). Eine **Query** ist ein Aufruf von `POST /eigenbeleg`:

- Eingabe: `chain`, `network`, `addresses`, `period` (höchstens 92 Tage), `document` (`eigenbelege` | `kontoauszug` | `beide`), `includeKinds`, `format`, **`payer` (Name und Postanschrift)**, optional `issuerLogo`.
- Ablauf heute, **synchron in einem Aufruf**: `validate` → x402-`402` mit Preis → `workFirst` (Chain lesen, bewerten, PDF/A + CSV) → `pay` (Settlement nur bei Erfolg; ein 5xx wird nicht abgerechnet) → Antwort.
- Preise heute: Eigenbelege 0,005 USDC je Anfrage (NEAR/Base), 0,10 auf Ethereum; Kontoauszug 0,10 USDC (1,00 auf Ethereum); `beide` die Summe. `maxTimeoutSeconds` der Zahlung: 300 s.
- Die eigentliche Arbeit dauert Sekunden bis selten eine Minute.

Was daran schützenswert ist: **wer** (Name, Anschrift, Logo) **welche Adressen** besitzt. Die Adressen und Buchungen selbst sind öffentlich auf der Chain.

### Was eine eigene VM ehrlich schützt – und was nicht

| Schützt                                                                                                                                               | Schützt nicht                                                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Name/Anschrift/Logo und die Zuordnung „Firma ↔ Adressen“ vor Le Space (Host, Logs, Container, Admins) und vor dem VM-Betreiber (Phala, Aleph-Knoten) | vor den Datenquellen: NearBlocks, Alchemy, RPCs sehen die abgefragten Adressen weiterhin (heute auch) |
| vor einem kompromittierten Eigenbeleg-Server: die Query geht gar nicht über ihn                                                                       | vor einem Fehler im Code, der in der VM läuft (deshalb: gemessenes, öffentliches Image)               |
| die Ergebnisdateien (verschlüsselt an den Kunden)                                                                                                     | dass Le Space weiß, _dass_ und _wann_ ein Kunde (Zahler-Adresse) eine VM gestartet hat                |

Wichtig für die Positionierung: Die **Web-UI ist schon heute kostenlos und vollständig im Browser** – dort sieht Le Space nichts. Die VM-Variante ist also für **Agenten und Server-Kunden**, die die Pipeline nicht selbst laufen lassen wollen, aber Le Space nicht vertrauen müssen.

---

## 1. Was es schon gibt (gelesen, nicht verändert)

### 1.1 Phala über NEAR (`bridge/tee/`, #696)

- **Launcher** (`bridge/tee/launcher`, Container auf Hetzner, `https://bridge-launcher.le-space.de`): liest Startanfragen aus dem NEAR-Vertrag, provisioniert auf Phala, reicht Quotes ein, löscht VMs. Hält Phala-API-Key und NEAR-Key für Gas; kann nichts lesen.
- **NEAR-Vertrag**: genehmigte Messungen (MRTD, RTMR0–3, Compose-Hash) und PPIDs, `request_start/stop`, `register_bridge` prüft DCAP-Quote und speichert `H(intake key)`.
- **Browser** (`app/src/lib/integrations/near-bridge.js`, `launcherClient`, `startNearBridge`): Phasen `requested → provisioned → booting → attested → secretsHandedOver`; Env an den KMS-signierten Env-Key verschlüsselt; Geheimnisse an den Intake-Key der attestierten VM versiegelt, Hash gegen den Vertrag geprüft; jede Übergabe mit einem Schlüssel der Books signiert.
- **Gemessen** (`bridge/tee/README.md`, „Measured on testnet“; beide Läufe `tdx.small` in US-WEST-1):
  - 07.11.2026, Launcher auf einem Laptop, noch einphasig: **ca. 85 s** von der Anfrage bis zur attestierten Bridge; Stop ca. 27 s.
  - 10.11.2026, gehosteter Launcher, zweiphasig: **ca. 65 s** von der Anfrage bis zur attestierten Bridge mit Geheimnissen.
  - In beiden Läufen 56 s von „VM erstellt“ bis `register_bridge` (Boot, Quote, Vertragsprüfung).
  - Also startet Phala in **etwa 1–1,5 min**, Aleph in etwa 35 s bis zur laufenden Bridge (26.12.2026).
- **Grenzen im Launcher**: Testnet max. 2 VMs gleichzeitig, 6 VM-Stunden/Tag gesamt, 60 min Laufzeit; Mainnet nur `LAUNCHER_ALLOW_BOOKS`, sonst `no credits`. Zustand nur im Speicher; nach Neustart werden VMs per Namenspräfix wiedergefunden.
- **Region**: Phala bietet diesem Konto nur **US-WEST-1** → Bridge bleibt „Prototyp, nur Testdaten“, bis es eine EU-Region gibt.

### 1.2 Aleph (`bridge/rootfs/`, `hosted-aleph.js`, `hosted-bridge.js`)

- Die VM gehört dem **Aleph-Schlüssel der Books** (oder dem Credits-Unterkonto mit diesem Schlüssel als Delegate). Die Launch-Messung enthält die Owner-Adresse; der Browser rechnet sie selbst aus, prüft den SEV-SNP-Report über einen Attest-Relay (RA-TLS, `@le-space/attest-wasm`) und schickt erst dann Plattenpassphrase und Geheimnisse, vom Owner signiert.
- Image: verschlüsseltes Aleph-STORE (LUKS2), nichts wird nach dem Unlock nachgeladen; Auto-Stop im Image (Idle/Uhrzeit, vorab signiertes FORGET).
- **Gemessen** (bridge-try, 5 Läufe am 26.12.2026): **≈ 35 s** bis zur attestierten, laufenden Bridge, **4–11 min** bis HTTPS über den 2n6-Namen (Zertifikat, DNS-Sync). Am 01.12. waren es noch ≈ 3 min bzw. 6,5–8,5 min.
- Kein Server-Launcher: Aleph-Starts macht heute der Browser selbst.

### 1.3 Le Space Credits (`app/src/lib/credits/credits.js`, Dienst `credits.le-space.de`)

- 1 Credit = 1 Cent, je `(product, address)`, Konto = eigener Schlüssel des Kunden, EIP-191-signierte Anfragen. Produkte heute: `belege`, `paperless-anywhere`.
- Dienst-Routen **`/v1/reserve` → `/v1/commit` | `/v1/release`**: genau das Muster für mehrphasige Abrechnung mit Rückgabe bei Fehlschlag.
- Bridge-Pläne: 60 h = 700 Credits (≈ 11,7 ct je Stunde einer vertraulichen Aleph-VM mit 2 CU).
- Credits, Stripe und AGB gehören dem Projekt Le Space Credits, nicht hierher.

---

## 2. Entscheidungen (Nico, 24.12.2026)

| #   | Frage                           | Entscheidung                                                                                                                                                |
| --- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Wer spricht mit der VM?         | **Der Agent des Aufrufers direkt.** Die Eigenbeleg-API ist nur Launcher: Startgebühr, Start, Status, URL, Attestierung                                      |
| 2   | Wie werden Queries bezahlt?     | **Die VM nimmt x402 selbst**, je Dokument wie heute                                                                                                         |
| 3   | Auf welchen Netzen?             | **Base und NEAR.** Base über den Facilitator, ohne Schlüssel in der VM. NEAR über einen **externen Relayer-Dienst** von Le Space, der nur die Zahlung sieht |
| 4   | Startgebühr                     | **Erst autorisieren und bei Attestierung abrechnen.** Kommt keine attestierte VM zustande, wird nichts abgerechnet                                          |
| 5   | Backends für echte Daten        | **Phala auch für echte Daten**, trotz US-WEST-1, mit Hinweis und Einwilligung (§ 5.3). Aleph als zweites Backend                                            |
| 6   | Prüfung der Attestierung        | **Beides:** NEAR-Vertrag mit Jobs als einfacher Weg und ein eigenes Prüfpaket für Agenten, die selbst prüfen wollen                                         |
| 7   | VM-Modell                       | **Zwei Stufen:** _privat_ (nur der Starter) und _teilbar_ (andere treten ohne Wartezeit bei, der Starter bekommt einen Anteil gutgeschrieben)               |
| 8   | Lese-Schlüssel der Datenquellen | **Unsere, versiegelt an die attestierte VM.** Der Kunde kann optional eigene mitbringen                                                                     |
| 9   | Launcher                        | **Gemeinsam mit Belege:** Der Hetzner-Launcher wird generisch und bekommt einen zweiten Eingang                                                             |
| 10  | Preise                          | **1,00 USDC Start / 0,50 USDC Beitritt bzw. Verlängerung**, zusätzlich **Kostenmessung und kaufmännische Rechnung** (§ 9)                                   |
| 11  | Erstattung nach Attestierung    | **Gutschrift für 7 Tage**, an die Zahler-Adresse gebunden                                                                                                   |

---

## 3. Architektur

```mermaid
flowchart LR
  K["Agent des Aufrufers<br/>Wallet (Base/NEAR)<br/>X25519-Schlüssel fürs Ergebnis"]
  E["Eigenbeleg-API = Launcher-Haustür<br/>Startgebühr · Status · URL · Attestierung<br/>sieht nie eine Query"]
  L["Launcher (Hetzner, gemeinsam mit Belege)<br/>Phala-Key · Aleph-Schlüssel · NEAR-Gas<br/>Limits · Journal"]
  V["Vertrauliche VM<br/>Eigenbeleg-Pipeline + x402<br/>Intake-Key · Quote/Report"]
  N[("NEAR-Vertrag<br/>genehmigte Releases, Jobs")]
  F["x402-Facilitator (Base)"]
  R["NEAR-Relayer von Le Space<br/>sieht nur die Zahlung"]
  Q["Datenquellen<br/>NearBlocks · Alchemy · RPCs"]

  K -- "1 Start + Autorisierung" --> E
  E -- "2 Start (internes Token)" --> L
  L -- "provisionieren, löschen" --> V
  V -- "Quote/Report" --> L
  L -- "register_job (Phala)" --> N
  K -- "3 Status: URL, Evidence" --> E
  K -- "4 prüft: NEAR-View oder selbst" --> N
  K == "5 Query, versiegelt + x402, direkt" ==> V
  V -- "verify/settle" --> F
  V -- "Delegate-Action" --> R
  V -- "liest" --> Q
  V == "6 Ergebnis, verschlüsselt an den Agenten" ==> K
```

**Rollen:**

- **Eigenbeleg-API = Haustür des Launchers.** Sie nimmt die Startgebühr (x402), legt eine Session an, nennt Status, URL und Evidence, verwaltet Beitritte und Gutschriften. Sie sieht **keine Query und kein Ergebnis**. Provider-Schlüssel bekommt sie keine.
- **Der Launcher** (Hetzner, derselbe Dienst wie für die Belege-Bridge) startet und löscht VMs auf Phala und Aleph, prüft die Attestierung, registriert sie auf NEAR, setzt Limits durch und führt ein Journal.
- **Die VM** ist ein eigenes, gemessenes Image mit der Eigenbeleg-Pipeline und einem x402-Paywall wie heute. Sie ist **direkt erreichbar**, das ist neu gegenüber der Belege-Bridge, die keinen Port öffnet.
- **Der Agent des Aufrufers** prüft die Attestierung, versiegelt die Query an den Intake-Key der VM und zahlt dort je Dokument.

### 3.1 Erreichbarkeit und Ende-zu-Ende-Schutz

- **Phala:** über das dstack-Gateway, idealerweise im TLS-Passthrough, sodass TLS in der VM endet. Ob unser Konto Passthrough bekommt, ist **zu prüfen**.
- **Aleph:** heute über einen 2n6-Namen mit Caddy in der VM, wie bei der Bridge. Gemessen am 26.12.: Die attestierte VM läuft nach **≈ 35 s**, HTTPS über 2n6 aber erst nach **4–11 min** (meist 11). Schnellere Wege: § 3.2.
- **Der Schutz hängt nicht am TLS:** Jede Query wird zusätzlich an den Intake-Key der VM versiegelt (X25519 + HKDF + AEAD, ein frischer Schlüssel je Anfrage, wie `sealSecrets`). Das Ergebnis wird an den Schlüssel des Agenten verschlüsselt. Ein Gateway, Proxy oder ein anderer Teilnehmer einer teilbaren VM sieht nur Chiffrat. TLS ist nur der Transport.
- **Offene Ports der VM:** nur 443. Kein SSH, keine Logs mit Inhalt, tmpfs statt Platte.

### 3.2 Schneller als 2n6 (Aleph)

**Wo die Zeit bleibt.** Laut Certificate-Transparency-Logs hat Let's Encrypt in allen fünf Läufen ausgestellt: einmal ≈ 5 min nach dem Unlock, viermal ≈ 12 min danach. Caddy holt das Zertifikat per TLS-ALPN über den 2n6-Namen. Das klappt erst, wenn das 2n6-Gateway die Route zur VM kennt; die Synchronisierung dauert einige Minuten. Bis dahin scheitert Caddy, wartet mit wachsendem Abstand und trifft meist erst den Versuch nach ≈ 12 min. Die VM selbst ist nach ≈ 35 s bereit. Dazu teilen sich alle 2n6-Namen das Wochenlimit von Let's Encrypt für 2n6.me.

**WebRTC und WebTransport brauchen kein CA-Zertifikat.** HTTPS braucht nur die _Seite_, von der aus gewählt wird. Die Gegenstelle darf ein selbst erzeugtes Zertifikat haben; der Client prüft es am Hash, der in der Adresse steht (`/webrtc-direct/certhash/…`, bei WebTransport `serverCertificateHashes`). Ein Domainname ist nicht nötig, eine IP reicht. Nur WebSocket (`wss://`) und `fetch` verlangen ein Zertifikat, dem der Browser vertraut.

| Weg                                                                                                                                                                                                                                                         | bereit nach                            | Wer kann ihn nutzen                                                                                                               | Aufwand                                                                                                                                                   | Bewertung                                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| **A. HTTPS direkt mit gepinntem Zertifikat (RA-TLS)**: Caddy oder der VM-Dienst nimmt ein selbst erzeugtes Zertifikat, dessen Hash in den SEV-SNP-Report (`report_data`) kommt; erreichbar über die IPv6 der VM oder die IPv4-Portweiterleitung des Knotens | ≈ 35 s                                 | unser Agent und jeder mit `@le-space/vm-verify` (Node); kein Browser                                                              | klein: Der Attest-Agent auf 8443 macht RA-TLS schon so; `vm-verify` pinnt das Zertifikat statt einer CA zu vertrauen                                      | **Empfehlung für den Agent.** Stärker als ein CA-Zertifikat, weil die Attestierung den TLS-Schlüssel bindet |
| **B. WebRTC-Direct (libp2p)** mit Certhash, den die Attestierung bindet                                                                                                                                                                                     | ≈ 35 s                                 | Browser (Chrome, Firefox, Safari) und Node (`@libp2p/webrtc`)                                                                     | mittel: Die Bridge hört schon so (`bridge/src/lan-relay.js`); UDP muss zur VM durch (IPv6 direkt, oder eine UDP-Weiterleitung des Knotens, **zu prüfen**) | **Empfehlung für Browser.** HTTP-Aufrufe laufen dann über einen libp2p-Stream statt `fetch`                 |
| C. Über den Circuit-Relay, der schon läuft                                                                                                                                                                                                                  | ≈ 35 s (Stream nach gut 1 s)           | alles, was libp2p spricht                                                                                                         | keiner, geht heute                                                                                                                                        | gut als Brücke; ein Sprung mehr und Limits des Relays; Upgrade auf B per DCUtR möglich                      |
| D. WebTransport mit Certhash                                                                                                                                                                                                                                | ≈ 35 s                                 | Chromium, Firefox; Safari erst sehr neu                                                                                           | groß: js-libp2p kann in Node nicht als WebTransport-Server hören; Zertifikat höchstens 14 Tage                                                            | **nicht jetzt**                                                                                             |
| **E. Let's Encrypt für die IPv6-Adresse** (seit 15.01.2026 allgemein verfügbar, nur als 6-Tage-Zertifikat, Profil `shortlived`) per TLS-ALPN direkt auf `[IPv6]:443`                                                                                        | **≈ 35 s + 5 s** (gemessen 26.12.2026) | jeder normale HTTPS-Client, auch generische x402-Clients, **aber nur mit IPv6** (GitHub-Runner und viele Firmennetze haben keins) | klein, aber nicht mit dem Caddy aus Debian 12 (2.6, kennt keine ACME-Profile): neueres Caddy (≥ 2.10) oder ein ACME-Client wie lego im Image              | **gemessen, funktioniert.** Ersetzt 2n6 für IPv6-Clients                                                    |
| F. 2n6 behalten, Caddy erst starten, wenn die Route steht                                                                                                                                                                                                   | ≈ 5–6 min                              | jeder HTTPS-Client, auch ohne IPv6                                                                                                | klein                                                                                                                                                     | Rückfallweg für Clients ohne IPv6 und ohne `vm-verify`                                                      |
| G. Warmer Vorrat: 1–2 VMs laufen fertig mit HTTPS und warten                                                                                                                                                                                                | ≈ 0 s                                  | alle                                                                                                                              | mittel (Launcher hält den Vorrat, ersetzt verbrauchte VMs)                                                                                                | geht, weil die VMs dem Launcher gehören, nicht dem Kunden; je warmer VM ≈ 0,057 $/h ≈ 37 € im Monat         |

**Messung E (26.12.2026, ein Lauf, Knoten `bb0aa1a9fc75`):** Die VM hat eine öffentliche IPv6 (`/128`), die von außen auf 443 erreichbar ist. Let's Encrypt hat über TLS-ALPN validiert und nach **5,0 s** ein Zertifikat ausgestellt (lego 5.10.3, Profil `shortlived`, inklusive Anlegen des ACME-Kontos), SAN nur die IP, gültig 6 Tage und 16 h. Das reicht für jede Session; eine VM, die länger läuft, erneuert es. Rate-Limits von Let's Encrypt gelten je IP, nicht für 2n6.me gemeinsam.

**Vorschlag:** A für unseren Agent (Standard), B für Browser, **E für generische HTTPS-Clients mit IPv6**, F (2n6) nur noch als Rückfallweg ohne IPv6. G nur, wenn Kunden die Wartezeit nicht hinnehmen. Weil die Query ohnehin an den Intake-Key versiegelt ist (oben), hängt die Vertraulichkeit bei keinem dieser Wege am TLS. Das Pinnen schützt vor allem davor, dass jemand die Antwort oder den Ablauf der Zahlung verfälscht.

---

## 4. Der Ablauf

### 4.1 Start, Status, direkte Queries

```mermaid
sequenceDiagram
  autonumber
  participant K as Agent
  participant E as Eigenbeleg-API
  participant L as Launcher
  participant V as VM
  participant N as NEAR

  K->>E: POST /v1/vm-sessions {backend, tier, idle_minutes, client_key, nonce, accept_us?}
  E-->>K: 402 (1,00 USDC)
  K->>E: dasselbe + x402-Autorisierung
  E->>E: verify (nicht settle)
  E->>L: start(session_id, backend, nonce)
  E-->>K: 202 {session_id, token, poll, eta_s}
  L->>V: provisionieren, booten
  V->>L: Quote: report_data = H(session_id ‖ nonce ‖ intake_key ‖ tls_key)
  L->>L: Messung prüfen
  L->>N: register_job(session_id, quote, H(intake_key))
  L->>V: Lese-Schlüssel, versiegelt; H(token) der Berechtigten
  L->>E: ready {url, evidence, intake_key}
  E->>E: settle Startgebühr
  K->>E: GET /v1/vm-sessions/<id>
  E-->>K: {state: ready, url, evidence, intake_key, expires_at}
  K->>N: get_job(session_id) – oder Quote selbst prüfen
  K->>V: POST <url>/eigenbeleg {envelope, sealed}, Authorization: token
  V-->>K: 402 (Dokumentpreis wie heute)
  K->>V: dasselbe + x402
  V->>V: entsiegeln, arbeiten (work first)
  V->>V: settle nur bei Erfolg (Base: Facilitator, NEAR: Relayer)
  V-->>K: Ergebnis, verschlüsselt an client_key
  Note over V: Idle-Stop oder DELETE /v1/vm-sessions/<id>
```

### 4.2 Routen

**An der Eigenbeleg-API (Haustür):**

| Route                                       | Bezahlt                                                           | Antwort                                                                                                                                                                                |
| ------------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /v1/vm-sessions`                      | Startgebühr 1,00 USDC (autorisiert, bei Attestierung abgerechnet) | `202` + `session_id`, `token`, `poll`, `eta_s`; `429`/`503` + `Retry-After`, wenn voll                                                                                                 |
| `GET /v1/vm-sessions/:id`                   | –                                                                 | `state` (`queued`, `provisioning`, `booting`, `attested`, `ready`, `stopping`, `stopped`, `failed`), `phase_times`, `url`, `evidence`, `intake_key`, `expires_at`, `failure`, `credit` |
| `GET /v1/vm-sessions/open?backend=&region=` | –                                                                 | teilbare VMs mit freier Zeit: `session_id`, Backend, Region, Release, Restlaufzeit. Kein Hinweis auf den Starter                                                                       |
| `POST /v1/vm-sessions/:id/join`             | Beitritt 0,50 USDC je 30 min                                      | `200` + eigener `token`, `url`, `evidence`, `intake_key`                                                                                                                               |
| `POST /v1/vm-sessions/:id/extend`           | 0,50 USDC je 30 min                                               | neues `expires_at`                                                                                                                                                                     |
| `DELETE /v1/vm-sessions/:id`                | –                                                                 | Stop (nur der Starter, bei teilbar erst nach dem letzten Teilnehmer bzw. sofort mit Gutschrift an die anderen)                                                                         |

**An der VM (direkt):** `POST /eigenbeleg` wie heute, nur mit versiegeltem Inhalt und `Authorization: Bearer <token>`. Dazu `GET /attest` (Evidence noch einmal frisch, mit eigener Nonce des Agenten) und `GET /health`.

**Zugang:** Der Launcher übergibt der VM über seinen authentisierten Kanal nur `H(token)` je Teilnehmer. Ein Token gilt für eine Session und endet mit ihr. Eine VM ohne gültiges Token antwortet `401`, auch vor dem `402`.

**Umschlag:** Unverschlüsselt sind nur `document`, Zahlungsnetz, Anzahl Adressen und Länge des Zeitraums, damit die VM den Preis vor dem Entsiegeln nennen kann. Passt der Inhalt nicht zum Umschlag, antwortet sie `422`, und es wird nichts abgerechnet.

**Discovery:** `/openapi.json`, `/llms.txt` und Bazaar nennen die Haustür-Routen. Der Agent in `apps/agent` lernt den Ablauf; sein Budget umfasst Start, Beitritt und Dokumente zusammen.

### 4.3 Zahlung

- **Startgebühr (Haustür):** x402 `exact`, beim Start nur `verify`, `settle` bei Attestierung. `maxTimeoutSeconds` dafür ~15 min (Phala) bzw. ~20 min (Aleph). Gültigkeitsfenster **zu prüfen**: EIP-3009 `validBefore` auf Base, `max_block_height` der NEAR-Delegate-Action. Risiko: Leert der Zahler die Wallet vorher, trägt Le Space die VM-Kosten eines Starts (Cent-Bereich). Gegenmittel: Limit je Zahler (§ 8).
- **Dokumente (VM):** wie heute „work first, settle bei Erfolg“.
  - **Base:** Die VM kennt nur `payTo` und die Facilitator-URL; der Facilitator settelt, kein Schlüssel in der VM.
  - **NEAR (gaslos):** Die VM reicht die signierte Delegate-Action an den **Relayer-Dienst von Le Space** weiter. Der Relayer nimmt nur Delegate-Actions an, die USDC in genau der Höhe des Preises an unser `payTo` überweisen, und reicht sie ein. Er sieht Zahler, Betrag und Zeit, aber nicht die Query. Er ist nur aus VMs mit gültiger Session erreichbar (Token der VM vom Launcher) und hat ein Tageslimit.
  - **Buchführung/Ledger:** Die VM hat keinen Schlüssel fürs HCS-Ledger. Die Verkäufe trägt der Relayer bzw. ein Abgleich der Settlements (Facilitator-Antwort, Chain) ein; Inhalte nie.
- **Gutschriften:** Eigene, signierte Gutschriften an der Haustür, gebunden an die Zahler-Adresse, einlösbar beim nächsten Start oder Beitritt. **Kein** Le-Space-Credits-Produkt (das wäre Sache des Credits-Projekts).

**Erstattungsregeln:**

| Fall                                                | Folge                                                                                                                                           |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Keine attestierte VM innerhalb der Frist            | Startgebühr nie abgerechnet                                                                                                                     |
| VM attestiert, stirbt vor der ersten fertigen Query | Startgebühr als **Gutschrift, 7 Tage** gültig                                                                                                   |
| Query scheitert in der VM                           | Dokumentpreis nicht abgerechnet (wie heute)                                                                                                     |
| Session läuft ungenutzt aus                         | keine Erstattung                                                                                                                                |
| Teilbare VM: Beitritte                              | Starter bekommt 50 % jedes Beitritts als Gutschrift, höchstens bis zur eigenen Startgebühr. Gültigkeit wie oben 7 Tage, **ggf. länger (offen)** |

---

## 5. Backends: Phala und Aleph

|                  | **Phala (Intel TDX, dstack)**                                                                                                 | **Aleph (AMD SEV-SNP)**                                                                                                                                                                                             |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Startzeit        | **ca. 1–1,5 min** bis attestiert (Bridge, Testnet: 85 s am 07.11., 65 s am 10.11.2026; davon 56 s Boot bis `register_bridge`) | **≈ 35 s** bis attestiert und laufend; **4–11 min** bis HTTPS über 2n6 (bridge-try, 5 Läufe am 26.12.2026). Für den direkten Weg zählt HTTPS, also eher die längere Zahl, bis es einen schnelleren Weg gibt (§ 3.1) |
| Attestierung     | DCAP-Quote; Messungen + Compose-Hash; NEAR-Vertrag als öffentlicher Prüfer                                                    | SEV-SNP-Report über RA-TLS/Attest-Relay; Messung enthält die Owner-Adresse (Launcher); `@le-space/attest-wasm`                                                                                                      |
| Wer zahlt die VM | Le Space (Phala-Konto des Launchers)                                                                                          | Le Space (Aleph-Schlüssel des Launchers)                                                                                                                                                                            |
| Region           | nur **US-WEST-1**                                                                                                             | Knoten wählbar; EU-Knoten mit SEV-SNP **zu prüfen**                                                                                                                                                                 |
| Reife bei uns    | Launcher läuft, Wiederfinden nach Neustart, Limits                                                                            | Server-Treiber fehlt; heute startet der Browser                                                                                                                                                                     |

### 5.1 Reihenfolge

Phala zuerst (schnell, Launcher da), Aleph danach als zweites Backend und als EU-Option. `backend: auto` nimmt Phala, solange der Kunde der US-Verarbeitung zugestimmt hat, sonst Aleph.

### 5.2 Teilbare VMs und Backends

Eine teilbare VM steht nur Beitretenden mit demselben Backend und derselben Region offen; `GET /v1/vm-sessions/open` filtert danach. Wer nicht in die USA will, sieht Phala-VMs nicht.

### 5.3 Phala mit echten Daten: was dafür nötig ist

Name und Anschrift einer Firma werden dann in den USA verarbeitet (Phala, US-WEST-1). Vor dem Start mit echten Daten:

- Datenschutzerklärung von Eigenbeleg: Phala als Ort der Verarbeitung, Drittlandübermittlung (Art. 44 ff. DSGVO) und worauf sie sich stützt; ob Phala einen Auftragsverarbeitungsvertrag anbietet, **prüfen**. Dabei ehrlich sagen, dass Phala wegen TDX den Inhalt nicht lesen kann, die Übermittlung aber trotzdem eine ist.
- AGB von Eigenbeleg: die VM-Stufe, Preise, Gutschriften, Teilbarkeit.
- Je Start eine ausdrückliche Wahl (`accept_us: true`), sonst nur Aleph.
- Das betrifft **nur Eigenbeleg**. Die Belege-Bridge auf Phala bleibt „Prototyp, nur Testdaten“, bis es eine EU-Region gibt.

---

## 6. Privat und teilbar

|                      | **privat**                                                            | **teilbar**                                                                                                                                                                               |
| -------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Wer nutzt die VM     | nur der Starter (A)                                                   | A und Beitretende (B, C, …)                                                                                                                                                               |
| Preis für A          | 1,00 USDC Start (30 min)                                              | 1,00 USDC Start (30 min)                                                                                                                                                                  |
| Preis für B          | –                                                                     | 0,50 USDC je 30 min, ohne Wartezeit                                                                                                                                                       |
| Gutschrift für A     | –                                                                     | 50 % jedes Beitritts, höchstens 1,00 USDC                                                                                                                                                 |
| Lebensdauer          | Idle-Stop (5–30 min, Standard 10), höchstens 60 min ohne Verlängerung | Idle-Stop zählt über alle Teilnehmer; Höchstdauer verlängert nur, wer zahlt                                                                                                               |
| Schutz untereinander | –                                                                     | jede Query an den Intake-Key versiegelt, mit frischem Schlüssel; Ergebnis je Teilnehmer an dessen Schlüssel; A sieht in der VM nichts, weil sie dem Launcher gehört und TEE-geschützt ist |

**Was A und B voneinander erfahren:** nichts über Inhalte. B erfährt, dass es eine teilbare VM in Region X gab; A erfährt nur die Höhe seiner Gutschrift (nicht, wer beigetreten ist). Die Zeit, zu der eine Gutschrift kommt, verrät, dass jemand beigetreten ist; das ist in Ordnung und steht so in der Beschreibung der Stufe.

**Trennung im Code:** Die Pipeline läuft je Query in einem eigenen Prozess (oder Worker) ohne gemeinsamen Zustand, ohne Cache über Teilnehmer hinweg. Das ist die einzige Grenze zwischen A und B – und wird im Prüfpaket und im Sicherheitsabschnitt so benannt.

---

## 7. Attestierung und Versiegelung

### 7.1 Wie der Agent prüft (beide Wege)

1. **Veröffentlichte Erwartungswerte je Release:** Phala MRTD/RTMR/Compose-Hash, Aleph Launch-Messung (Image + Owner-Adresse des Launchers), in jedem Release von eigenbeleg-agent und unter `/.well-known/eigenbeleg-vm.json`.
2. **Frische:** `report_data = H(session_id ‖ nonce ‖ intake_key ‖ tls_key)`. Die Nonce kommt vom Agenten (beim Start, Beitretende über `GET <url>/attest?nonce=…`).
3. **Einfacher Weg (Phala):** NEAR-View `get_job(session_id)`: Der Vertrag hat Quote, Messung und PPID gegen die genehmigten Eigenbeleg-Releases geprüft und speichert `H(intake_key)`. Le Space kann ein Release widerrufen; dann sind dessen VMs sofort ungültig.
4. **Selbst prüfen:** Paket `@le-space/vm-verify` (in `packages/`, Browser + Node, Chromium-Test) prüft Phala-Quotes per DCAP und Aleph-Reports per `@le-space/attest-wasm` gegen die Erwartungswerte. Der Agent in `apps/agent` nutzt es und versiegelt nichts, bevor die Prüfung hält; `receipt.json` nennt Plattform, Messung, Prüfweg und Ergebnis.

### 7.2 Was in die VM kommt

| Daten                                            | Von      | Versiegelt an                                      | Sieht Le Space                               |
| ------------------------------------------------ | -------- | -------------------------------------------------- | -------------------------------------------- |
| Query (Adressen, Zeitraum, `payer`, Logo, Kinds) | Agent    | Intake-Key der VM, frischer Schlüssel je Anfrage   | nein – geht nicht einmal über unseren Server |
| Lese-Schlüssel (NearBlocks, Alchemy, RPCs)       | Launcher | Intake-Key, nach der eigenen Prüfung des Launchers | ja, es sind unsere                           |
| Eigene Lese-Schlüssel des Kunden (optional)      | Agent    | Intake-Key, in der Query                           | nein                                         |
| `H(token)` der Teilnehmer                        | Launcher | Launcher-Kanal                                     | ja (nur Hashes)                              |
| Ergebnis                                         | VM       | Schlüssel des Agenten                              | nein                                         |

Die VM hat keine Zahlungs-, Relayer-, Mail-, Abo- oder Ledger-Schlüssel. Mail und Abos gibt es in der VM-Stufe nicht. Die Datenquellen sehen die abgefragten Adressen (wie heute); mit eigenen Schlüsseln sieht sie nur der Anbieter des Kunden.

---

## 8. Missbrauchsgrenzen

- **Keine VM ohne verifizierte Autorisierung**; die kostenlose Vorschau bleibt auf dem normalen Server.
- **Je Zahler:** höchstens 1 laufende eigene Session, 3 Starts je Stunde, 10 je Tag; Beitritte höchstens 2 gleichzeitig.
- **Global je Backend (Launcher):** gleichzeitige VMs, VM-Stunden je Tag, Höchstlaufzeit (die bestehenden `LAUNCHER_MAX_*`, getrennt je Produkt) und ein **Tagesbudget in Euro**; darüber `503` + `Retry-After`.
- **Je VM:** `401` ohne Token vor allem anderen, Body-Limit wie heute (Logo 512 kB), 92-Tage-Grenze, höchstens z. B. 50 Queries je Teilnehmer und Session, Rate-Limit je Token.
- **Relayer:** nur exakte Preise an unser `payTo`, nur aus VMs mit gültiger Session, Tageslimit.
- **Leistungsschalter:** viele Fehlstarts eines Backends → Backend aus, `auto` weicht aus.
- **Kein Rechenknecht:** Das Image führt nur die Pipeline aus; ausgehend nur zu Datenquellen, Facilitator, Relayer und Launcher.

---

## 9. Kaufmännische Rechnung

> Alle Beträge netto, ohne Umsatzsteuer, ohne Kursverluste beim Tausch von USDC in Euro. **Annahme 1 USDC = 0,90 €** (vor der Entscheidung den aktuellen Kurs einsetzen). Werte mit „Annahme“ sind zu messen oder nachzuschlagen (§ 9.5).

### 9.1 Fixkosten, Break-even, Ergebnis

Fixkosten (Unternehmerlohn, Hosting, Entwicklung), Break-even und Gewinn- und Verlustrechnung stehen nicht im öffentlichen Repository. Hier stehen nur die Werte je Nutzung.

### 9.2 Erlöse und variable Kosten je Nutzung

|                                                                                                                                            | privater Start     | Beitritt (teilbar)         |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------ | -------------------------- |
| Gebühr                                                                                                                                     | 1,00 USDC = 0,90 € | 0,50 USDC = 0,45 €         |
| Dokumente (**Annahme:** 3 Kontoauszüge à 0,10 USDC)                                                                                        | 0,27 €             | 0,27 €                     |
| abzüglich Gutschrift an den Starter (50 %)                                                                                                 | –                  | −0,225 €                   |
| VM (Listenpreis bzw. Aleph-Abrechnung, § 9.5: Phala ≈ 0,03 € je 30 min, Aleph ≈ 0,03–0,05 € je nach Stunden-Stichtag; vorsichtig gerundet) | −0,06 €            | −0,03 € (längere Laufzeit) |
| Fehlstarts (**Annahme:** 10 %, noch nicht gemessen)                                                                                        | −0,006 €           | –                          |
| Gas, Relayer, `register_job` (**Annahme**)                                                                                                 | −0,015 €           | –                          |
| **Deckungsbeitrag**                                                                                                                        | **≈ 1,09 €**       | **≈ 0,47 €**               |

Eine Verlängerung um 30 min bringt ≈ 0,45 € − 0,03 € VM ≈ 0,42 €.

### 9.5 Kostenmessung (Aleph gemessen; Phala blockiert)

Messplan und Ergebnisse: [confidential-vm-cost-measurement.md](confidential-vm-cost-measurement.md).

- **VM-Kosten** sind ohne neue Läufe geklärt: Phala `tdx.small` ≈ 0,058–0,06 $/h, sekundengenau abgerechnet; Aleph vertraulich 2 CU = 57.000 Credits/h ≈ 0,057 $/h (1 Mio. Credits ≈ 1 $). Aleph bucht jede Stunde um :30 UTC die Zeit seit Start bzw. letztem Schnappschuss ab; eine VM, die ganz zwischen zwei Schnappschüssen liegt, kostet nichts (gemessen mit 5 Läufen, Messplan § 8.1). Eine Session von 30 min kostet im Mittel ≈ 0,007 $, höchstens ≈ 0,03 $. Die Rechnung bleibt bei 0,06 €, weil das Verfahren kein zugesagter Tarif ist.
- **Query in der Pipeline** (lokal): ein Kontoauszug für einen Monat ≈ 36 s Wartezeit, 1,8 s CPU, ≈ 150 MB RAM. Die Zeit ist fast nur Warten auf die Datenquellen; ohne Schlüssel antworten NearBlocks und der RPC mit 429. `tdx.small` bzw. 1 CU reicht also, und die VM braucht unsere Lese-Schlüssel (Entscheidung 8).
- **Aleph, 5 Läufe:** 0 Fehlstarts; Anfrage → attestierte, laufende VM **≈ 35 s**; HTTPS über 2n6 erst nach 4–11 min. Der Engpass für den direkten Weg des Agents ist also der Name mit Zertifikat, nicht die VM (§ 3.1).
- **Phala: nicht gemessen.** Der Launcher lehnt die Quotes der VM ab, weil sein Image älter ist als die Härtung vom 21.11. (Messplan § 8.2). Ein neues Image ist gebaut; der Wechsel auf dem Host steht aus.

---

## 10. Was sich im Hetzner-Launcher ändert

1. **Zweiter Eingang:** `POST /v1/jobs` (intern, nur von der Eigenbeleg-API, Token + IP-Allowlist), daneben der NEAR-Eingang der Belege-Bridge unverändert.
2. **Generalisierung:** „Books“ → „Subjekt“ (Books-Account oder `session_id`); VM-Namen `eigenbeleg-s-<16 hex>` (Testnet) / `eigenbeleg-m-<16 hex>` (Mainnet), damit `list()` je Produkt und Netz nur seine findet.
3. **Eigenes Image/Compose** für Eigenbeleg mit offenem Port 443 → eigener Compose-Hash, eigene Genehmigung im Vertrag.
4. **NEAR-Vertrag:** `register_job(session_id, attestation, H(intake_key))`, nur vom Launcher, nur für genehmigte Eigenbeleg-Releases; `get_job(session_id)` als View; Widerruf wie bei der Bridge.
5. **Aleph-Treiber:** INSTANCE erstellen/FORGET mit dem Aleph-Schlüssel des Launchers, Messung mit dessen Adresse vorab berechnen, Unlock signieren. Code aus `hosted-aleph.js` und `bridge/rootfs/test/release.mjs` in ein Paket ziehen statt kopieren.
6. **Übergabe an die VM nach eigener Prüfung:** Lese-Schlüssel und `H(token)` der Teilnehmer (bei Beitritten nachgereicht).
7. **Dauerhaftes Journal:** bezahlt, gestartet, attestiert, abgerechnet, gutgeschrieben – nur IDs, Zeiten, Beträge, Zustand; überlebt einen Neustart (verschlüsselte Datei oder SQLite auf einem Volume).
8. **Limits je Produkt**, Tagesbudget in Euro, getrennte Phala-Projekte bzw. Keys je Produkt.
9. **Neu daneben:** der NEAR-Relayer für Zahlungen aus VMs (eigener kleiner Dienst oder Route im Launcher, mit eigenem knapp gefüllten Konto).
10. **Rechtstexte:** Datenschutzerklärung und AGB von Eigenbeleg (Phala/USA, Aleph, Relayer, Teilbarkeit, Gutschriften). Der Consent-Screen von Belege ändert sich nur, wenn die App selbst einen neuen Host anspricht.

---

## 11. Noch offen

- Gültigkeit der Gutschriften aus Beitritten: auch 7 Tage oder länger?
- Phala: TLS-Passthrough im dstack-Gateway für unser Konto; Auftragsverarbeitungsvertrag.
- Aleph: EU-Knoten mit SEV-SNP und Kapazität; schnellerer Weg zu HTTPS als 2n6 (§ 3.2: UDP zur VM für WebRTC-Direct prüfen; IP-Zertifikat für IPv6 funktioniert, braucht ein neueres Caddy im Image).
- Gültigkeitsfenster der x402-Autorisierung (Base `validBefore`, NEAR `max_block_height`) für ~15–20 min.
- Startzeiten und Fehlstartquote für Phala nachmessen, sobald der Launcher das neue Image startet (§ 9.5); für Aleph die Wege aus § 3.2 ausprobieren; danach die Preise prüfen.
