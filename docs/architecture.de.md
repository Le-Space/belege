# Architektur: wie Belege weiterarbeitet, wenn das Netz es nicht tut

_English: [architecture.md](architecture.md)_

Belege läuft vollständig im Browser. Jedes Gerät hält eine vollständige, versiegelte Kopie der Bücher, und kein Server hält sie im Klartext oder könnte sie anhalten. Diese Seite ist der Überblick: welche Teile es gibt, wie sie zusammenpassen und wo jeder genauer beschrieben ist.

## Die Stufenleiter

Jede Stufe nimmt ein weiteres Stück Infrastruktur weg. Was rechts steht, hält die Bücher benutzbar.

```mermaid
flowchart LR
    S1["1 · Gleicher Raum<br/>kein Uplink, kein Server, kein Relay"] --> M1["Signierter QR-Handshake<br/>direktes WebRTC zwischen Browsern"]
    S2["2 · Offline, getrennt<br/>keine Verbindung zwischen den Geräten"] --> M2["Lokale Kopie + CRDT-Merge<br/>OrbitDB führt die Heads beim Wiedersehen zusammen"]
    S3["3 · Gerät oder Passkey verloren<br/>lokaler Speicher, Gerät, jeder Passkey"] --> M3["Tresor + versiegeltes Backup<br/>Wiederherstellung von Aleph mit Passkey oder Wiederherstellungswörtern"]
    S4["4 · Kein IP-Netz<br/>kein WLAN, keine Mobildaten"] -.-> M4["LoRa-Mesh-Kurier<br/>in Arbeit"]
```

Stufe 1–3 sind gebaut und gemessen ([resilience.de.md](resilience.de.md)). Stufe 4 ist in Arbeit in [funkpost](https://github.com/NiKrause/funkpost): Eine erste Übertragung hat einmal geklappt, sie ist noch nicht stabil und nicht Teil von Belege.

## Die Schichten

| Schicht                     | Was sie tut                                                                                                                                                                                                                                                                                                                       | Im Detail                                                                                       | Paket                                                                                                                  |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Schlüssel und Identität** | Die PRF-Antwort eines Passkeys öffnet seinen Platz im Tresor der Bücher; jeder Schlüssel wird aus der Wurzel abgeleitet, die der Tresor hält. Ein zweiter Passkey oder 24 Wiederherstellungswörter öffnen dieselben Bücher. Die Bücher schreiben als eigene Identität; Einträge werden mit Ed25519 signiert.                      | [keys.de.md](keys.de.md)                                                                        | [@le-space/orbitdb-identity-provider-webauthn-did](https://github.com/Le-Space/orbitdb-identity-provider-webauthn-did) |
| **Versiegelung**            | Jeder Datensatz und jede Belegdatei wird vor dem Schreiben versiegelt; was synchronisiert und gesichert wird, ist Chiffretext.                                                                                                                                                                                                    | [keys.de.md](keys.de.md), [backup.de.md](backup.de.md)                                          | –                                                                                                                      |
| **Transport**               | Eigene Geräte treffen sich über ein Le-Space-Relay, ein Relay in der eigenen Bridge oder direkt nach zwei gescannten QR-Codes (signiertes WebRTC-Angebot und -Antwort). Kein DHT, keine Discovery.                                                                                                                                | [device-proof.de.md](device-proof.de.md)                                                        | [@le-space/libp2p-webrtc-qr](https://github.com/Le-Space/libp2p-webrtc-qr), js-libp2p                                  |
| **Gerätenachweis**          | Bevor ein Peer irgendetwas bekommt – Heads, Blöcke, gossipsub –, beweist er, dass er den Passkey hält. Ein Relay erfährt nur, dass zwei Peers verbunden sind.                                                                                                                                                                     | [device-proof.de.md](device-proof.de.md)                                                        | [`@belege/device-gate`](../packages/device-gate)                                                                       |
| **Die Bridge**              | Ein Programm auf dem eigenen Rechner für das, was ein Browser nicht darf: Bank, Postfach, ein Sprachmodell, Kundenportale. Über HTTP auf 127.0.0.1 mit einem Token; per Einladung gekoppelt auch als eigener Peer, den die Geräte über die Relays erreichen, mit einem eigenen Schlüssel, der keine Bücher und kein Gerät öffnet. | [bridge/README.md](../bridge/README.md), [keys.de.md](keys.de.md#was-die-bridge-hält-und-warum) | [@le-space/ucep](https://github.com/Le-Space/ucep-js)                                                                  |
| **Replikation**             | OrbitDB-Logs über js-libp2p und Helia. Jedes Gerät schreibt in seine eigene Kopie; auseinandergelaufene Verläufe werden über ihre Heads zusammengeführt, ohne Leader und ohne Server-Kopie.                                                                                                                                       | [resilience.de.md](resilience.de.md)                                                            | [OrbitDB](https://github.com/orbitdb/orbitdb)                                                                          |
| **Backup**                  | Ein versiegeltes CAR aller Blöcke, aufbewahrt bei Aleph Cloud, bezahlt in Credits. Ein leeres Gerät stellt es mit einem Passkey oder den Wiederherstellungswörtern wieder her.                                                                                                                                                    | [backup.de.md](backup.de.md)                                                                    | [@le-space/orbitdb-storage-bridge](https://github.com/NiKrause/orbitdb-storage-bridge)                                 |
| **Die App selbst**          | Ausgeliefert von belege.le-space.de und per CID von IPFS, installierbar, die App-Hülle offline.                                                                                                                                                                                                                                   | [deploy.md](deploy.md)                                                                          | –                                                                                                                      |

Wogegen das schützt und wogegen nicht: [threat-model.de.md](threat-model.de.md). Was das für die Buchführung in Deutschland heißt: [gobd.de.md](gobd.de.md).

## Welche Fassung gilt

Ändern zwei Geräte denselben Datensatz nacheinander, gilt die spätere Fassung. Ändern sie ihn, bevor eines die Änderung des anderen hat, wählt OrbitDB auf jedem Gerät dieselbe ganze Fassung: die mit dem höheren Zähler des Logs, nicht die nach der Uhrzeit spätere. Die andere bleibt im Log.

Hat eine Person in der ersetzten Fassung etwas festgelegt, sagt Belege das und lässt wählen ([`conflicts/`](../app/src/lib/conflicts/detect.js)):

- **Was als gleichzeitig zählt.** Jeder Eintrag nennt die Einträge, die sein Gerät beim Schreiben hatte. Zwei Fassungen sind gleichzeitig, wenn keine von der anderen aus erreichbar ist. Zähler und Uhrzeit entscheiden das nicht.
- **Worum es geht.** Bei einer Zahlung um Konto, BU-Schlüssel und Privatanteil, „Kein Beleg nötig“, Privates, die Art der Zahlung, Darlehen, einen Kurs von Hand und das Löschen. Bei einem Beleg um den berichtigten Betrag, das Aussortieren, die Freigabe des Absenders, Reise und Bewirtung. Bei einer Zuordnung darum, ob sie bestätigt oder gelöst ist. Was nur ein Lauf schrieb, meldet Belege nicht. Hat aber ein Lauf die Entscheidung einer Person ersetzt, schon.
- **Wählen.** Der Hinweis steht an der Zahlung oder am Beleg, auf der Startseite und vor dem Export. Er zeigt beide Fassungen mit Gerät oder Mitglied und Zeit. Belege führt nichts von selbst zusammen; „Beide Änderungen übernehmen“ gibt es, wo sich die Entscheidungen nicht widersprechen. Die Wahl ist eine neue Fassung, erledigt den Hinweis auf jedem Gerät und steht im Verlauf. Wer nur liest, sieht den Hinweis ohne Knöpfe.
- **Was nicht gemeldet wird.** Fassungen aus der Zeit vor dieser Funktion ([`since.js`](../app/src/lib/conflicts/since.js)) und Einträge eines entfernten Mitglieds, die nicht mehr zählen. Auch nicht, wenn jemand ein Formular speichert, das noch den alten Stand zeigt, obwohl die andere Änderung schon da ist. Ordnen zwei Geräte einer Zahlung verschiedene Belege zu, sind das zwei Datensätze.

## Was gemessen ist

Aus [resilience.de.md](resilience.de.md), zwei Browser-Kontexte auf einer Maschine, erfundene Bücher:

- **Gleicher Raum, zwei QR-Codes:** 0 Anfragen verlassen die Maschine; Kopplung in 0,9–1,4 s.
- **Netztrennung mit Schreiben auf beiden Seiten:** 0 von 90 Buchungen verloren; beide Seiten sind 0,4 s nach der Wiederverbindung gleich.
- **Ein Browser, der alles verloren hat:** 10 000 Buchungen in 79 s aus dem Backup zurück, linear, keine verloren.
- **Ein Relay, das seine Verbindung unter gossipsub schließt:** gossipsub verliert seine Streams und öffnet auf der direkten Verbindung daneben keine neuen (#393); die App setzt es auf die verbliebene Verbindung und tauscht die Heads erneut aus, binnen Sekunden und ohne aufzulegen. Ein Gerät, das trotzdem stumm bleibt, wird nach 45 s aufgelegt. Die Korrektur gehört in gossipsub.

Offen: Ein Gerät, das sein Relay verliert, wählt es nie wieder an (#403), und die 23 s Wiederverbindung nach einer Pause.
