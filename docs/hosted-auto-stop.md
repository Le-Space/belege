# A hosted bridge that stops by itself (#1059)

A hosted bridge is an Aleph confidential VM ([bridge/rootfs/README.md](../bridge/rootfs/README.md)). It costs credits for as long as it runs. "Stoppen" in the app sends a FORGET of the VM, signed in the browser (`stopHostedBridge` in [`hosted-aleph.js`](../app/src/lib/bridge-connection/hosted-aleph.js), #1036). A forgotten tab or a closed laptop leaves it running.

With auto-stop the VM ends itself. It follows Paperless anywhere's auto-stop (Le-Space/paperless-anywhere, `docs/auto-stop.md`, #431, #433, #434).

**Status:** all three phases have passed. The image of v0.67.0 carries it and is the one the app starts. The paid round trip ran on 2026-12-01 (`bridge-try.yml` with 15 idle minutes): the VM sent its own FORGET one second after the stop was due, and Aleph processed it. Auto-stop is still off by default; switching the default on is a separate change.

## What makes it simple here

- **The bridge holds no books.** Its node has no OrbitDB ([`bridge/src/node.js`](../bridge/src/node.js)). What it has comes with the unlock and lives in a tmpfs. Unlike Paperless, there is no backup before the stop. See "Run-time state" below for the one thing that changes there.
- **A stop is a FORGET.** Only a FORGET ends the cost. Stopping the process alone would save nothing.
- **The bridge starts nothing by itself.** Every bank or mail fetch is a command from a device over the node's stream. A stopped bridge misses no scheduled import.

## When a stop is due

Either of these, whichever comes first:

- **Idle**: no command from a device for the chosen minutes (15 to 1440; the form offers 30 min, 1 h, 2 h or another value).
- **Daily hour**: a time of day in the person's IANA time zone, once nothing has come for ten minutes. The image has `tzdata`, so 18:00 stays 18:00 across daylight saving time. Without the zone, the UTC offset at the hand-over is used.

The quiet time counts from the latest of the last command and the moment the setting arrived. A new setting starts the count anew; the same one handed over again, or only postponed, does not. A daily hour counts only if the setting was there before it: a setting saved at 19:00 for "18:00" stops the next day.

**Never while a command runs.** A command counts as running while the bridge writes its activity file (every minute at least) and for at most three hours, so a hung one does not keep the VM up. **Never before "postponed until".**

**What counts:** every command of the command table that a device of the books calls over the node's stream, by name or as `request`, counted from the moment it is let through until it ended. **What does not count:** the status reads an open app makes by itself (`bridge.health`, `backup.status`, `llm.status`, `lanRelay.status`), the node's own management (`help`, the device list, grants, pairing), the relay's pings and reservation, and an attestation through `/attest` (that is Caddy, not the bridge).

## How it is built

**In the bridge** ([`bridge/src/activity.js`](../bridge/src/activity.js)): started with `--hosted`, the bridge writes `activity.json` beside its config, in the VM its tmpfs `/run/belege-bridge` (0700). It holds the time of the last command, how many run and since when, the process and when it wrote. No command name, no argument, no device. There is no listener and no route for it, so nothing of it faces the network. `belege-bridge-check` passes unchanged.

**In the image** ([`belege-bridge-auto-stop`](../bridge/rootfs/files/belege-bridge-auto-stop), run once a minute by `belege-bridge-auto-stop.service`, as root):

1. A hand-over of `auto_stop` is moved from `/tmp/secrets` into `/run/belege-bridge-auto-stop/` (a tmpfs only root reads). The copy in `/tmp/secrets` is zeroed and removed. It never reaches the bridge's user.
2. It reads the setting and the bridge's `activity.json`, and decides whether a stop is due.
3. When one is, it sends the FORGET as it is to Aleph's API (`POST /api/v0/messages`). It then asks each minute until Aleph says `processed`. If Aleph rejects it (a delegation taken back, say), the VM runs on until it is stopped in the app or a new setting comes. If Aleph cannot be reached, it tries again after five minutes.
4. The status page `/bridge/status.json` (`belege-bridge-status`) says `capabilities.autoStop: 1` and `autoStop: { reason, at, stopping }`: the reason (`idle`, `schedule`) and one time – when the stop is due, or when the VM sent its FORGET. Nothing else. The log says only "sent the FORGET (idle)"; the message is never printed.

The FORGET is checked before it is sent: a FORGET with an item hash, of exactly one VM, forgetting no aggregate, to an `https` API.

## Who signs the FORGET

Le Space never holds a key ([AGENTS.md](../AGENTS.md)).

1. At the unlock, after the attestation, the browser signs a FORGET of exactly this VM. The address is the VM's payer: the books' key itself, or Le Space's sub-account for these books with the books' key as its delegate. The sender is the books' key. The reason is fixed: `belege: hosted bridge stopped itself`.
2. The browser hands it to the VM inside the secret `auto_stop`, with the setting, in the same signed injection as the other secrets:

   ```json
   {
     "v": 1,
     "idleMinutes": 60,
     "dailyAt": "18:00",
     "tz": "Europe/Berlin",
     "utcOffsetMinutes": 60,
     "postponeUntil": 0,
     "forget": {
       "api": "https://api2.aleph.im",
       "message": { "…": "the signed FORGET" }
     }
   }
   ```

   `auto_stop` goes only when it fits the agent's limit of 16 secrets (the disk passphrase included). Only an owner's device signs; a member's device holds no key to sign with.

3. At each change and each postponement, the browser checks the INSTANCE against the published image and pins again, attests the guest again through the relay's `/attest`, signs a new FORGET, and hands over `auto_stop` alone. The disk passphrase does not go again. "Aus" hands over the "off" value, without a FORGET.

4. The books keep, with the record of the unlocked VM (`bridge/hosted`.`autoStop`), what that VM was handed: the setting and when, or none and why (unlocked on a member's device, or beyond the agent's limit). It is written at the unlock, and at a change only when the VM took it. The card and the warning go by this, not by the wanted setting alone ([`core/hosted/auto-stop.js`](../app/src/lib/bridge-connection/core/hosted/auto-stop.js)): a VM that holds no setting, an earlier one, or still one after "Aus", is said as that, and "Speichern" on an owner's device hands the setting over again.

Whoever got hold of this FORGET could only stop this VM early. That costs nothing and opens nothing.

## In the app

- **The setting** ("Selbst beenden" on the "Gehostete Bridge" card, [`HostedAutoStop.svelte`](../app/src/lib/integrations/HostedAutoStop.svelte)) lives in the sealed settings (`bridge/hosted-auto-stop`): idle minutes, daily time, time zone (the browser's), postponed until. Off by default.
- **A warning ten minutes before**, on every page while the app is open ([`HostedAutoStopWarning.svelte`](../app/src/lib/integrations/HostedAutoStopWarning.svelte)), with "1 Stunde später". The app reads the VM's status page once a minute, only while an auto-stop is kept. "1 Stunde später" sets "postponed until" to an hour past the coming stop and hands it over.
- **At the next opening**, the app finds the VM forgotten (`reconcileHostedVm`). If one of the FORGETs carries the fixed reason and names this VM, the VM stopped itself. It is recorded stopped at the time Aleph **received** that FORGET (`reception_time`), not at its `time`, which is when it was signed. The card says "Hat sich … selbst beendet", and the bridge leaves the device list.

## Checked before it was built

**Run-time state.** Does the bridge renew anything at run time that lives only in its tmpfs and would not come back with the next unlock?

- _The bridge's key of the books_ (`bridge_auth`) is derived from the books at each unlock (`bridgeAuthKeyOf`). Its peer key is kept in the sealed settings (`bridge/hosted`). A hosted bridge has no handover: it starts armed. Nothing to keep.
- _What each device may call_ (`device-grants.json`) comes back from the device list the browser hands over at the unlock, with what each device was given when added. On a hosted bridge no device holds the pairing scope, so nobody narrows a device's scopes at run time. Nothing to keep. The counters (rate limits) start anew, as after any restart.
- _Enable Banking_: a bank linked or unlinked on a hosted bridge changes the sealed file in its tmpfs (`enablebanking-links.js`). The next unlock would hand over the old one, and the link would be lost. **Now written back:** the bridge offers `enablebanking.sealed` (hosted only, over the stream only, scope `bridge:bank:link`). After a link or an unlink, an owner's device takes the sealed file back into the books' kept settings, as it is, sealed with the `enablebanking` key the books already hold. The next unlock hands it over again. `settings.export` cannot do this on a hosted bridge, because nobody there holds the pairing scope.
- Nothing else is written at run time: no handover key, no tokens, no LAN relay.

**The FORGET's timing and delegation.** Read in pyaleph (main ee62fc9, 2026-11-28); no message was sent:

- _An older `time` is accepted._ `base_pending_message_validator_check_time` only parses the field. Its docstring speaks of refusing times too far in the future, but the code has no bound either way. A FORGET signed at the unlock and sent hours later is processed like a fresh one.
- _The right is checked when the FORGET is processed, not when it was signed._ `ForgetMessageHandler.check_permissions` asks `is_sender_authorized_for_owner` for each target, against the owner's **current** `security` aggregate, "as if they were creating" the target. For the bridge this means:
  - When the books' key pays, it is sender and owner: always allowed.
  - When Le Space pays, the books' key must still be the sub-account's delegate for the INSTANCE when the VM sends the FORGET. If that delegation was taken back meanwhile, Aleph rejects the FORGET, and the VM runs until it is stopped in the app.
- _Idempotent, and only this VM._ The item hash is fixed by the signed content, so sending it twice is the same message. `hashes` holds this one INSTANCE.
- _When it came._ Every message status in pyaleph has a `reception_time` (`BaseMessageStatus`). The app takes the stop's time from there.

The fake Aleph (`@belege/bridge/testing/aleph`) does the same: it checks the signature and the signer's right when the FORGET comes, accepts any `time`, and answers `reception_time`. `bridge/test/auto-stop.test.js` covers an old `time`, a delegate payer, and a delegation taken back before the stop.

## Tests

- `bridge/test/auto-stop.test.js`: the activity counter, and the script with a fake clock against the fake Aleph. Covered: idle, the daily hour in winter and summer, after ten quiet minutes, postponed, a re-handed and a changed setting, a running, a hung and a silent bridge, Aleph out of reach, a delegate, a revoked delegation, and a FORGET of more than one VM. Also `enablebanking.sealed`.
- `bridge/test/node.test.js`: a device's command counts over the stream; a status read and `help` do not.
- `app/src/lib/integrations/hosted-auto-stop.spec.js`, `hosted-forgotten.spec.js`: the setting, the secret, the status page, the warning, the postponement, and the VM's own FORGET at the next opening.
- `bridge/test/try-auto-stop.test.js`: the secret the paid try hands over, taken by the script against the fake Aleph, and the try's wait: its own FORGET passes; another FORGET, the reason on another VM, an image without auto-stop, a hand-over that never shows and a timeout fail.
- `app/e2e/hosted-auto-stop.spec.js`: the full path against the fake Aleph and a fake attestation agent. The setting is kept. The start hands over `auto_stop` with a FORGET of this VM, after the attestation. The warning and "1 Stunde später" hand over a later time and a new FORGET. The VM's FORGET is sent, and the next opening says the VM stopped itself and takes the bridge off the devices.

## Phases

1. **Guest (image sources): built.** The activity file, the unit, `tzdata`, and `autoStop: 1` in `status.json`. It needs the next image round (`bridge-image.yml`) on the maintainer's word.
2. **App: built.** The setting, the hand-over at the unlock and at each change, the warning, and recognising the FORGET.
3. **One paid round trip** on a confidential node, on the maintainer's word: start, idle, the VM's own FORGET, and the next opening sees it. **How it runs:** "Bridge on a confidential node" (`bridge-try.yml`) with a STORE of an image that has auto-stop and `auto_stop_minutes` (15 to 60). The unlock hands over `auto_stop` with those idle minutes and a FORGET of this INSTANCE, pre-signed with the workflow's key (payer and owner there) by `bridge/rootfs/test/auto-stop-secret.mjs` with the app's own `forgetContent`, `signedMessage` and `autoStopSecret`: the same shape and reason as from the browser. After the checks the run sends nothing. `bridge/rootfs/test/wait-self-stop.mjs` reads `/bridge/status.json` and asks Aleph (`instanceStatus`, `selfForgetOf`, as the app at the next opening) until the VM's own FORGET is processed, for at most the idle minutes + 15; it fails at once on an image without `capabilities.autoStop`, after five minutes when the status page never shows the setting, and when another FORGET forgot the VM. The summary gives the FORGET's `reception_time` and the time from the unlock (the try's dial calls no command, so the quiet time counts from the hand-over). The run passes only if the VM forgot itself; the workflow's own FORGET still runs on any failure. Not covered by the run: "the next opening sees it" in the app, which `app/e2e/hosted-auto-stop.spec.js` covers against the fake Aleph.

Phase 3 passed on 2026-12-01. Auto-stop stays off by default until the default is changed in a change of its own; idle 60 minutes may then become the default.
