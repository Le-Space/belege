# Architecture: how Belege keeps working when the network does not

_Deutsch: [architecture.de.md](architecture.de.md)_

Belege runs entirely in the browser. Every device holds a full, sealed copy of the books, and no server holds them in the clear or could stop them. This page is the overview: what the parts are, how they fit, and where each is described in detail.

## The degradation ladder

Each step removes one more piece of infrastructure. What is on the right keeps the books usable.

```mermaid
flowchart LR
    S1["1 · Same room<br/>no uplink, no server, no relay"] --> M1["Signed QR handshake<br/>direct WebRTC between browsers"]
    S2["2 · Offline, apart<br/>no connection between devices"] --> M2["Local replica + CRDT merge<br/>OrbitDB joins heads on reconnect"]
    S3["3 · Device or passkey lost<br/>local storage, device, every passkey"] --> M3["Vault + sealed backup<br/>restore from Aleph with a passkey or the recovery words"]
    S4["4 · No IP network<br/>no Wi-Fi, no mobile data"] -.-> M4["LoRa mesh courier<br/>work in progress"]
```

Steps 1–3 are built and measured ([resilience-report.md](resilience-report.md)). Step 4 is work in progress in [funkpost](https://github.com/NiKrause/funkpost): a first transfer succeeded once, it is not yet stable, and it is not part of Belege.

## The layers

| Layer                 | What it does                                                                                                                                                                                                                                                                                               | In detail                                                                                 | Package                                                                                                                |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Keys and identity** | A passkey's PRF answer opens its slot in the books' vault; every key is derived from the root the vault holds. A second passkey or 24 recovery words open the same books. The books write as an identity of their own; entries are signed with Ed25519.                                                    | [keys.md](keys.md)                                                                        | [@le-space/orbitdb-identity-provider-webauthn-did](https://github.com/Le-Space/orbitdb-identity-provider-webauthn-did) |
| **Sealing**           | Every record and receipt file is sealed before it is written; what syncs and what is backed up is ciphertext.                                                                                                                                                                                              | [keys.md](keys.md), [backup.md](backup.md)                                                | –                                                                                                                      |
| **Transport**         | Own devices meet through a Le Space relay, a relay in the own bridge, or directly after two scanned QR codes (signed WebRTC offer and answer). No DHT, no discovery.                                                                                                                                       | [device-proof.md](device-proof.md)                                                        | [@le-space/libp2p-webrtc-qr](https://github.com/Le-Space/libp2p-webrtc-qr), js-libp2p                                  |
| **Device proof**      | Before a peer gets anything – heads, blocks, gossipsub – it proves it holds the passkey. A relay learns only that two peers are connected.                                                                                                                                                                 | [device-proof.md](device-proof.md)                                                        | [`@belege/device-gate`](../packages/device-gate)                                                                       |
| **The bridge**        | A program on the person's computer for what a browser may not do: bank, mail, a language model, customer portals. Over HTTP on 127.0.0.1 with a token; paired by invitation, also as a peer of its own that the devices reach through the relays, with a key of its own that opens no books and no device. | [bridge/README.md](../bridge/README.md), [keys.md](keys.md#what-the-bridge-holds-and-why) | [@le-space/ucep](https://github.com/Le-Space/ucep-js)                                                                  |
| **Replication**       | OrbitDB logs over js-libp2p and Helia. Each device writes to its own replica; divergent histories merge by joining heads, with no leader and no server copy.                                                                                                                                               | [resilience-report.md](resilience-report.md)                                              | [OrbitDB](https://github.com/orbitdb/orbitdb)                                                                          |
| **Backup**            | A sealed CAR of every block, kept on Aleph Cloud, paid in credits. An empty device restores it with a passkey or the recovery words.                                                                                                                                                                       | [backup.md](backup.md)                                                                    | [@le-space/orbitdb-storage-bridge](https://github.com/NiKrause/orbitdb-storage-bridge)                                 |
| **The app itself**    | Delivered from belege.le-space.de and from IPFS by CID, installable, the shell offline.                                                                                                                                                                                                                    | [deploy.md](deploy.md)                                                                    | –                                                                                                                      |

What this protects against, and what it cannot: [threat-model.md](threat-model.md). What it means for keeping books in Germany: [gobd.md](gobd.md).

## Which version counts

When two devices change the same record one after the other, the later version counts. When they change it before either has the other's change, OrbitDB picks the same whole version on every device: the one with the higher counter of the log, not the one later by the time of day. The other stays in the log.

When a person decided something in the replaced version, Belege says so and lets a person choose ([`conflicts/`](../app/src/lib/conflicts/detect.js)):

- **What counts as at the same time.** Every entry names the entries its device had when it wrote. Two versions were written at the same time when neither can be reached from the other. Neither the counter nor the time of day decides that.
- **What it is about.** For a payment: account, tax key and private share, "Kein Beleg nötig", what is private, the kind of payment, a loan, a rate by hand, and deleting. For a receipt: the corrected amount, setting it aside, releasing its sender, trip and hospitality. For a link: whether it is confirmed or undone. What only a run wrote is not told. When a run replaced a person's decision, it is.
- **Choosing.** The notice is on the payment or the receipt, on Home and before the export. It shows both versions with the device or member and the time. Belege merges nothing by itself; "Take both changes" is there where the decisions do not contradict each other. The choice is a new version, settles the notice on every device and is in the history. Who only reads sees the notice without the buttons.
- **What is not told.** Versions from before this feature ([`since.js`](../app/src/lib/conflicts/since.js)), and entries of a member taken out that no longer count. Nor when someone saves a form that still shows the old state although the other change is already there. Two devices that link different receipts to one payment make two records.

## What is measured

From [resilience-report.md](resilience-report.md), two browser contexts on one machine, made-up books:

- **Same room, two QR codes:** 0 requests leave the machine; pairing in 0.9–1.4 s.
- **Partition with writes on both sides:** 0 of 90 bookings lost; both sides agree 0.4 s after reconnecting.
- **A browser that lost everything:** 10 000 bookings back from the backup in 79 s, linear, none lost.
- **A relay that closes its circuit under gossipsub:** gossipsub loses its streams and opens none on the direct connection beside it (#393); the app puts it on the connection that is left and exchanges heads again, within seconds and without hanging up. A device that stays mute all the same is hung up after 45 s. The fix belongs in gossipsub.

Open: a device that loses its relay never redials it (#403), and the 23 s reconnect after a pause.
