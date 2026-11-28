# A hosted bridge that stops by itself (concept, #1059)

A hosted bridge is an Aleph confidential VM ([bridge/rootfs/README.md](../bridge/rootfs/README.md)). It costs credits for as long as it runs. Today it stops only when someone presses "Stoppen" in the app. That sends a FORGET of the VM, signed in the browser (`stopHostedBridge` in [`hosted-aleph.js`](../app/src/lib/bridge-connection/hosted-aleph.js), #1036).

A forgotten tab or a closed laptop leaves it running. This page describes how the VM can end itself. It follows Paperless anywhere's auto-stop (Le-Space/paperless-anywhere, `docs/auto-stop.md`). **Status: concept. Nothing on this page is built yet.**

## What makes it simple here

- **The bridge holds no books.** Its node has no OrbitDB ([`bridge/src/node.js`](../bridge/src/node.js)). Everything it has comes with the unlock and lives in a tmpfs. A stop loses nothing that the next unlock does not bring again. Unlike Paperless, there is no backup before the stop.
- **A stop is a FORGET.** Only a FORGET ends the cost. Stopping the process alone would save nothing.
- **The bridge starts nothing by itself.** Every bank or mail fetch is a command from a device over the node's stream. A stopped bridge misses no scheduled import; the next command simply needs a running bridge again.

## When a stop is due

A stop is due in either of these cases, whichever comes first:

- **Idle**: no command from a device for the chosen minutes. Default: 60.
- **Daily hour**: a time of day in the person's time zone (IANA, tzdata in the image), once nothing has come for ten minutes.

What does not count as activity: polls of `/bridge/status.json`, the relay's pings, keeping the relay reservation, and an attestation through `/attest`.

**Never while a command runs.** A fetch still in progress postpones the stop until it ends.

The bridge keeps the time of the last command and whether one is running. It shows both on 127.0.0.1 only. A unit in the image reads them each minute.

## Who signs the FORGET

Le Space never holds a key ([AGENTS.md](../AGENTS.md); hosted bridge payer: the books' key, or its delegate with the Le Space package).

1. At the unlock, the browser signs a FORGET of exactly this VM with the key that pays for it. The FORGET carries a fixed reason.
2. The browser hands it to the VM as the sealed secret `auto_stop`, together with the setting. This happens only after the attestation, like every other secret.
3. When a stop is due, the VM broadcasts that FORGET to Aleph. Aleph then ends the VM.

Whoever got hold of this FORGET could only stop this VM early. That costs nothing and opens nothing.

## In the app

- **The setting** lives in the sealed settings: idle minutes, daily time, time zone, postponed until. A change hands a new `auto_stop` to the running VM.
- **A warning ten minutes before**, while the app is open, offers "1 Stunde später". This hands over a later "postponed until".
- **At the next opening**, the app recognises its own FORGET. It marks the VM stopped at the FORGET's time and takes the bridge off the device list. [`reconcileHostedVm`](../app/src/lib/bridge-connection/hosted-aleph.js) does most of this already.

## Before it is built

Two things are checked first:

- **Run-time state.** Whether the bridge renews anything at run time that lives only in its tmpfs and is not handed over again at the next unlock: an Enable Banking session refresh, a handover's key. The scopes in `grants.js` come back with the next device list.
- **The FORGET's timing and delegation.** Whether Aleph accepts a FORGET signed with an older `time`, and checks a delegate's right when it processes it. Paperless found yes for both (paperless-anywhere #434).

## Phases

1. **Guest (image):** the idle watch, the unit, and capability `autoStop: 1` in `status.json`. Tested with a fake clock and a fake Aleph.
2. **App:** the setting, the hand-over, the warning, and recognising the FORGET. E2E against the fake Aleph.
3. **One paid round trip** on a confidential node, and the image round for phase 1, both on the maintainer's word.

Auto-stop stays off by default until phase 3 has passed.
