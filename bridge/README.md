# @belege/bridge

A small local service on `127.0.0.1` that does what the browser app cannot: read accounts and
transactions from a local [Hibiscus](https://github.com/willuhn/hibiscus) over XML-RPC, read receipt
mails over IMAP, ask an LLM to read a receipt, and download invoices from a customer portal
([Kundenportale](#kundenportale)) with a browser of its own. The app calls it with a bearer token it got by
pairing; the bridge hands out only accounts whose IBAN ends in a suffix you allowed, only mails
addressed to the accounting alias, and sends only redacted text to the LLM.

## Setup (macOS)

1. **Jameica plugins**: install `jameica.webadmin`, `jameica.xmlrpc` and `hibiscus.xmlrpc` from
   the repository "Plattform-Erweiterungen" (not the default one), restart Jameica.
2. **Loopback only**: Jameica's web server listens on all interfaces (`*:8080`) by default. Set
   `listener.http.address=127.0.0.1` in the webadmin plugin's properties file under
   `~/Library/jameica/cfg/` (with Jameica stopped), start Jameica, and check with
   `lsof -nP -iTCP:8080 -sTCP:LISTEN` that it shows `127.0.0.1:8080`, not `*:8080`.
3. **Set up the bridge** (from the repo root):
   ```bash
   pnpm install
   pnpm setup:hibiscus
   ```
   It asks for host and port, shows the certificate fingerprint for you to compare with the one
   Jameica shows, pins it on "yes", asks for the IBAN suffixes that may leave the bridge and the app
   origins, then the Jameica master password in a hidden prompt (stored in the keychain), and
   offers one test call.
4. **Start it**: `pnpm bridge`. Until a browser is paired it prints a one-time pairing code (10
   minutes, one use). `pnpm bridge -- --pair` prints a new one to pair another browser.
5. **Pair**: in the app, Integrationen → Bridge → enter the code → Koppeln.

   **Which pages may call the bridge** (`appOrigins`): `http://localhost:5173` (the app from
   `pnpm dev`) and `https://belege.le-space.de` for a new bridge. Any other page gets 403, the
   log says `refused origin "…"` with the command that lets it in, and the app's "Status prüfen"
   says "Die Bridge läuft, lässt diese Seite … aber nicht herein" with the same command to copy.
   An origin is scheme, host and port: `http://127.0.0.1:5173` is another one than
   `http://localhost:5173`.

   ```bash
   pnpm setup:origins                                         # the list, and how to change it
   pnpm setup:origins -- --add https://belege.le-space.de     # allow a page
   pnpm setup:origins -- --remove http://127.0.0.1:5173       # take one back
   pnpm setup:origins -- --defaults                           # the list a new bridge has
   ```

   Only `appOrigins` in `bridge.json` changes; restart the bridge afterwards. `pnpm setup:hibiscus`
   asks for the list too, and keeps what you answer – an answer without the domain is why
   belege.le-space.de may be refused.

6. **Mail** (optional): `pnpm setup:mail` asks for IMAP host, port and user, the accounting
   address (default `buchhaltung@le-space.de`) and the password or Mailu auth token (hidden prompt,
   into the keychain). `IMAP_*` from the repo's `.env` are offered as defaults, `IMAP_PASSWORD`
   once instead of the prompt. It offers one test login that only counts folders.
7. **LLM** (optional): `pnpm setup:llm` first asks which kind of model (see [LLM](#llm)):
   - **1, Ollama on this computer** (the default): nothing leaves the computer. The base URL
     (default `http://127.0.0.1:11434/v1`), the model and the retry model (default
     `qwen3:4b-instruct-2507-q4_K_M`, 2.5 GB, for a laptop with 16 GB; with 32 GB
     `qwen3:30b-a3b-instruct-2507-q4_K_M` reads better, see [`docs/ollama.md`](../docs/ollama.md)),
     and whether the model runs on this machine itself (then nothing is blacked out, #423). No API
     key. It then checks that Ollama answers and has the model, and if not says what to do:
     install it from ollama.com/download, `ollama pull <model>`, start it.
   - **2, LibertAI confidential** (#416): the model in LibertAI's attested enclave
     (`qwen3.8-27b-tee`). It looks the enclave up in LibertAI's signed manifest, attests it, shows
     what it pinned (and the source commit to rebuild), and asks for the API key from
     console.libertai.io (hidden prompt, into the keychain; `LIBERTAI_API_KEY` from `.env` is
     offered).
   - **3, another OpenAI-compatible URL**: a provider on the internet, only on purpose – the URL
     has no default (https only), and the provider and its country are shown before it is taken
     (for example _DeepSeek – China_); or another server on this machine (`http://localhost`,
     LM Studio). The model and the retry model (for DeepSeek `deepseek-flash`, `deepseek-v4-pro`),
     the terms to black out (your name, family names; `;`-separated) and, for a provider, the API
     key (hidden prompt, into the keychain). `DEEPSEEK_*` and `REDACT_TERMS` from `.env` are
     offered.

   Until 2026-11-16 DeepSeek was the default. A config that still has DeepSeek and never said it
   wants it is asked once – by `pnpm setup:llm`, at the bridge's start (in a terminal; otherwise
   its log says where to answer), and on the app's KI page – whether to switch to the local model
   or to keep DeepSeek on purpose. The answer is kept in `bridge.json` (`llm.cloudOnPurpose`),
   never in the browser; switching takes effect after a restart, and text stays blacked out until
   `pnpm setup:llm` is told the model runs on this machine.
8. **Alchemy** (optional, for own EVM wallets): `pnpm setup:alchemy` asks for an Alchemy API key
   in a hidden prompt (Enter keeps a stored one, `-` deletes it), checks it with `eth_chainId` on
   each network (Ethereum, Base, Arbitrum, OP Mainnet, Polygon – enable them for the app in the
   Alchemy dashboard) and stores it in the keychain. Without it, EVM wallets are read from
   Blockscout, which answers only a few requests per half hour and IP address. Read on every
   sync: no restart needed. Nothing is taken from `.env`.
   **Blockscout** (optional, for the Filecoin Pay statement): `pnpm setup:blockscout` asks for a
   Blockscout API key (dev.blockscout.com, the free plan is enough) in a hidden prompt (Enter keeps
   a stored one, `-` deletes it), checks it with one call to Blockscout's keyed host and stores it
   in the keychain. Without it Blockscout answers about ten requests and then none for minutes.
   Read on every statement: no restart needed. Nothing is taken from `.env`.
   **Helius** (optional, for own Solana wallets): `pnpm setup:helius` asks for a Helius API key
   (dashboard.helius.dev, the free plan is enough) in a hidden prompt (Enter keeps a stored one,
   `-` deletes it), checks it with `getSlot` and stores it in the keychain. Without it Solana
   wallets are read from the public node, a few calls a second. Used only for a wallet that names
   no RPC endpoint of its own; read on every sync: no restart needed. Nothing is taken from `.env`.
   `GET /chains` also says `helius: true` when one is set up – never the key.
9. **Relay for own devices in the own network** (optional, [#148](https://github.com/Le-Space/belege/issues/148)):
   `pnpm setup:relay` lists this Mac's addresses in a private network, asks which one and a UDP
   port (default 4990), and saves them in `bridge.json`; `pnpm setup:relay -- --off` switches it
   off. The bridge then runs a circuit relay on that one address only (never `0.0.0.0`) over
   WebRTC-Direct, with a P-256 certificate of its own valid for ten years, so its address and
   certhash stay the same. Allow `node` incoming connections when macOS asks, and never forward
   the port in the router. The app takes the address from `GET /lan-relay` once paired; then
   "Nur im eigenen Netz" can be chosen in its network menu.
10. **Enable Banking** (optional; the whole way in [docs/banking.md](../docs/banking.md)):
    register your own application in Enable Banking's Control Panel (Production; link your own
    accounts there with "Link accounts", which activates it in restricted mode), with the redirect URL
    `https://belege.le-space.de/integrationen/bank/verbunden` (Enable Banking accepts no
    `localhost`). `pnpm setup:enablebanking` asks for the application id, the path of the private key
    (the downloaded .pem, or the `-keyout` file of your own certificate – not the .crt) and the redirect URL (`EB_*` from `.env` are offered), checks the key with
    `GET /application` (environment, whether it is active yet, whether the redirect URL is
    registered), and seals the key into a file beside `bridge.json`. Keep the downloaded key file
    safe: Enable Banking cannot hand it out again. Then link a bank in the app under
    Integrationen → Bank, and say which of its accounts may leave the bridge:
    `pnpm setup:enablebanking -- --accounts` lists them (last four of the IBAN) and asks for the
    suffixes, as `setup:hibiscus` does. Every other account stays in the bridge.
11. **Backup on Aleph Cloud** (optional, [#77](https://github.com/Le-Space/belege/issues/77)):
    `pnpm setup:aleph` makes the bridge's own backup key on this machine, stores it in the keychain
    (account `aleph-backup`) and prints its address – the Aleph account that pays for keeping the
    backups, never anyone's wallet. Put credits on it (app.aleph.cloud → Credits).
    The bridge uploads a backup the app has already sealed to Aleph and signs a STORE
    message for it with that key; Aleph keeps it while the account can pay. A second run shows the
    address again; `pnpm setup:aleph -- --new` replaces the key (backups kept so far stay with the
    old account). A backup is paid in credits; Aleph refuses one when the account has less than a
    day of it, and the app says how many credits it takes. Another key may keep backups at this
    account's expense, so that an application backs up from the browser without the bridge
    (Le-Space/invoice#28): `pnpm setup:aleph -- --authorize <address> --channel <CHANNEL>`
    (STORE only, on that channel only); `-- --grants` lists the keys, `-- --revoke <address>`
    takes one back. See [docs/backup.md](../docs/backup.md).
12. **Restart the bridge** after any setup: `pnpm bridge`. `/health` says what is set up.
13. **Unpair**: "Kopplung lösen" in the app makes the bridge forget that token too. For a device
    that cannot do it itself (lost, wiped, or the bridge was off): stop the bridge, then
    `pnpm bridge -- --list-pairings`, `pnpm bridge -- --revoke <n>` or `pnpm bridge -- --revoke-all`.

14. **Paperless-ngx** (optional, [#318](https://github.com/Le-Space/belege/issues/318)): `pnpm setup:paperless`
    asks where Paperless answers (default `http://127.0.0.1:8000`; https, or http on this machine
    only – never plain http to another host in the network) and for its API token (in Paperless:
    _My Profile_ → _API Auth Token_; hidden prompt, into the keychain; `PAPERLESS_API_TOKEN` from
    `.env` is offered). One test call prints how many documents Paperless holds. The bridge then
    lists what Paperless added, with its OCR text, and hands out each document's original file.
15. **Kraken** (optional, read only): on kraken.com create an API key with only _Query Funds_ and
    _Query Ledger Entries_ – nothing that can trade, deposit or withdraw. `pnpm setup:kraken` asks
    for the API key and the private key in hidden prompts (`KRAKEN_API_KEY` and
    `KRAKEN_PRIVATE_KEY` from `.env` are offered), stores both in the keychain (account `kraken`)
    and makes one test call that prints how many assets have a balance, never an amount.
16. **Bitcoin wallet** (optional, read only): not needed for keys entered in the app, which come
    with each request and are kept nowhere here (`accountKey` of `POST /bitcoin/wallet`). To keep
    one key in this keychain instead, `pnpm setup:bitcoin` asks for the wallet's extended
    public key – a zpub (`bc1q…`), ypub (`3…`) or xpub, from the wallet app's settings – in a
    hidden prompt, and for an xpub which kind of address the wallet shows. It can show every
    address and payment but spend nothing. The key goes into the keychain (account `bitcoin`;
    `BITCOIN_XPUB` from `.env` is offered); the app knows the wallet by the fingerprint this
    prints (`btc-` and eight hex digits). It also asks for the look-ahead: 20 unused receive
    addresses in a row end the search, which fits a wallet app; a service that gives every invoice
    an address of its own needs more (up to 200). Run it again to change that: Enter keeps the key
    ([docs/crypto.md](../docs/crypto.md#bitcoin)).
17. **CoinGecko** (optional, for the daily rates): `pnpm setup:coingecko` asks for a CoinGecko demo
    key in a hidden prompt (`COINGECKO_API_KEY` from `.env` is offered) and stores it in the
    keychain (account `coingecko`). Without it CoinGecko answers fewer requests. The bridge sends it
    as a header, never in a URL.
18. **Rate cache** (optional, nothing to set up): the bridge keeps every rate of a completed day it
    found in `rates-cache.json` next to `bridge.json`, so a source is asked once per asset and day,
    also across restarts (see [The rate cache](#the-rate-cache)). `pnpm seed:rates` loads the ECB's
    reference rates of USD, CHF and GBP since 1999 into it once – only when you run it.

## On Windows

The bridge runs on Windows 10 and 11 too (issue #205). Where this page says "keychain", Windows uses the **Credential Manager**: one generic credential per secret, named `belege-bridge:<account>` (`belege-bridge:hibiscus`, `belege-bridge:imap`, …). They show under _Control Panel → Credential Manager → Windows Credentials_ and can be removed there.

- The bridge reaches the Credential Manager through Windows PowerShell, which Windows ships; there is nothing to install. A secret goes in and out on the process's stdin and stdout, never on a command line.
- `bridge.json` and the other files are under `%USERPROFILE%\.config\belege\`. Windows has no file modes; the folder is protected by your user profile's access rights.
- Jameica's settings folder is `%USERPROFILE%\.jameica\cfg\` rather than `~/Library/jameica/cfg/`. Check the listener with `netstat -ano | findstr :8080` instead of `lsof`.
- Not there yet on Windows: the native password dialog for a portal ("Zugangsdaten speichern" in the app). Use `pnpm setup:portal <id>` in the terminal instead.
- A Windows runner in CI does a real round trip through the Credential Manager on every change. The rest of the bridge is tested on Linux and macOS; reports from Windows are welcome.

Linux has no secret store in the bridge yet, except in the hosted VM below.

## Hosted, in a confidential VM

The bridge can also run in a confidential VM, started when needed:

- **on Aleph**, an AMD SEV-SNP VM (#251, #583), started and paid from Belege as described below;
- **on Phala, started through NEAR** (#696, testnet, a prototype): an Intel TDX VM under dstack.
  A contract on NEAR checks its attestation before the browser seals the bridge's keys to the
  VM's own key (Integrationen → Bridge → _Gehostete Bridge auf Phala, über NEAR_). The image is
  the same bridge as a container (`.github/workflows/bridge-dstack-image.yml`).

Both images are made by `rootfs/deploy-bridge.sh` from this directory:
[`rootfs/README.md`](rootfs/README.md). In both the bridge runs as `cli.js --hosted`:

- **No keychain, nothing secret on disk.** Every secret comes with the unlock, after the owner's
  browser has checked the VM's attestation, and is read from `$BELEGE_BRIDGE_SECRETS_DIR` (one
  file per keychain account, in a tmpfs; `unlockedKeychain` in `src/keychain.js`). What the bridge
  writes – a handover's key – stays in memory and is gone at the next start.
- **A language model only in LibertAI's attested enclave** (#754; before it none, #251): `llm`
  stays in `bridge.json` only with a LibertAI pin (`llm.tee`) and LibertAI's base URL, and the key
  is written only beside it (`sort-secrets.mjs` `enclaveLlm`, `belege-bridge-run`); any other
  model counts as not set up (`startBridge` `llmEnclaveOnly`). Every request goes to the pinned
  enclave, attested (`src/llm/confidential.js`), or fails.
- **Its node is announced under the VM's name** (`node.announce` in `bridge.json`, only a
  `/dns4/<name>/tcp/<port>/tls/ws` address): Caddy in the VM ends TLS on 443 and passes the
  WebSocket on to the node on 127.0.0.1, so a device dials it directly besides the relays. The
  device gate is the same as on any machine. The HTTP API stays on 127.0.0.1 and is not proxied.
- **Paired with the unlock** (#585): under Integrationen → Bridge, "Gehostete Bridge", the
  browser attests the VM and, in the same signed injection, sends the bridge its own peer key
  (made in the browser, kept sealed per VM), its key of the books (`bridge_auth`) and the books'
  devices. The bridge starts armed and paired, with no invitation. Started without them (as by
  the try workflow) it starts unpaired. Its log is the host's, so it prints neither an
  invitation nor a pairing code there.
- **Started and stopped from Belege** (#587): on the same card, "Starten" picks a confidential
  node from Aleph's node list (crns-list.aleph.sh) and sends the INSTANCE – the published
  image, the launch measurement computed in the browser for the books' Aleph key – signed by
  that key. "Wer zahlt die VM?" picks who pays, a day in reserve as Aleph wants:
  - **Le Space, from the books' plan** (Le Space Credits, bought with the balance on the same
    card): the browser asks credits.le-space.de to authorize the books' key on Le Space's
    sub-account for these books (`POST /v1/vm/authorize`). That sub-account is the INSTANCE's
    `address` and pays; the books' key sends the INSTANCE, the port forward and the FORGET as
    its delegate. Le Space could stop the VM, but the measurement names the books' key and only
    it unlocks: no secret passes through Le Space.
  - **The books' Aleph key itself**, from credits on its own address. No Le Space service is
    involved.

  The browser tells the node, forwards 443, then attests, unlocks and pairs as above; a start
  that is interrupted carries on from the sealed record. "Stoppen" sends a FORGET, and the node
  drops the VM. The card shows how long it ran and about what it cost.
- **An image of the books' own** (#777): "Bridge-Image bauen" on the same card, offered while
  the books' Aleph key pays (a Le Space plan starts the shared image for now). The browser
  derives the image's passphrase from the books' keys (`deriveImagePassphrase`, from a base kept in
  memory like the bridge key's), starts the attested builder Belege pins
  (`app/src/lib/integrations/hosted-image.js`, one publication per plain image in
  NiKrause/relay-button's `@le-space/sealed-image`), hands it the passphrase only after its
  attestation, fetches the sealed image back through Le Space's attest relays, forgets the
  builder and stores the image as a STORE of the books' key. The next start boots that image and
  unlocks it with the derived passphrase; nobody types one, and no passphrase Le Space holds
  opens it. The shared image and its typed passphrase stay for a plan, a member's device and VMs
  started before. [`rootfs/README.md`](rootfs/README.md) says what the measurement covers in both
  cases.

## Where things are kept

On Windows, read "Credential Manager, `belege-bridge:<account>`" for "macOS keychain, service `belege-bridge`, account `<account>`".

| What                                                                                                                                                                                | Where                                                                                                                                                                                                                                                  |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Hibiscus master password                                                                                                                                                            | macOS keychain, service `belege-bridge`, account `hibiscus`                                                                                                                                                                                            |
| IMAP password or auth token                                                                                                                                                         | macOS keychain, service `belege-bridge`, account `imap`                                                                                                                                                                                                |
| LLM API key                                                                                                                                                                         | macOS keychain, service `belege-bridge`, account `llm`                                                                                                                                                                                                 |
| Paperless-ngx API token (optional; `pnpm setup:paperless`)                                                                                                                          | macOS keychain, service `belege-bridge`, account `paperless`; only ever in the Authorization header to the configured Paperless, which gets no redirect followed                                                                                       |
| Alchemy API key (optional; `pnpm setup:alchemy`)                                                                                                                                    | macOS keychain, service `belege-bridge`, account `alchemy`; only ever in the URL of the bridge's requests to Alchemy                                                                                                                                   |
| Helius API key (optional; `pnpm setup:helius`)                                                                                                                                      | macOS keychain, service `belege-bridge`, account `helius`; only ever in the URL of the bridge's requests to Helius                                                                                                                                     |
| Blockscout API key (optional; `pnpm setup:blockscout`) | macOS keychain, service `belege-bridge`, account `blockscout`; only ever in the `authorization` header of the bridge's requests to `api.blockscout.com`, in no URL |
| Aleph backup key (optional; `pnpm setup:aleph`, made on this machine)                                                                                                               | macOS keychain, service `belege-bridge`, account `aleph-backup`; only its signature leaves, on the STORE messages for the backups; the setup prints the address, never the key                                                                         |
| A portal password (optional; `pnpm setup:portal` or "Zugangsdaten speichern")                                                                                                       | macOS keychain, service `belege-bridge`, account `portal:<portal>`                                                                                                                                                                                     |
| A portal's browser profile (cookies, the live session) and `state.json` (last login, last run)                                                                                      | `~/.config/belege/portals/<portal>/` (0700), next to `bridge.json`                                                                                                                                                                                     |
| A recorded recipe ("Portal aufzeichnen"): route, download control, confirmed other hosts, review                                                                                    | `~/.config/belege/recipes/<portal>.json` (0600, directory 0700)                                                                                                                                                                                        |
| A portal of your own ("Neues Portal aufzeichnen"): name, start page, route, …                                                                                                       | `~/.config/belege/recipes/local-<slug>.json` (0600)                                                                                                                                                                                                    |
| Host, port, pinned SHA-256, IBAN suffixes, app origins, hashes of paired tokens; IMAP host/port/user, accounting address; LLM URL, models, terms to black out; a portal's user name | `~/.config/belege/bridge.json` (0600; `BELEGE_BRIDGE_CONFIG` overrides)                                                                                                                                                                                |
| The Enable Banking application key and, later, its sessions (optional; `pnpm setup:enablebanking`)                                                                                  | `~/.config/belege/enablebanking.sealed` (0600, AES-256-GCM), next to `bridge.json`; the key that opens it in the macOS keychain, account `enablebanking`. Sealed in a file because an RSA key does not fit the Windows Credential Manager (2560 bytes) |
| The LAN relay's peer key and certificate (optional; `pnpm setup:relay`)                                                                                                             | `~/.config/belege/lan-relay/` (0700; `peer-key`, `cert-key.pem` 0600), next to `bridge.json`                                                                                                                                                           |
| The node's peer key and UCEP grants (its own libp2p node, #573)                                                                                                                     | `~/.config/belege/node/` (0700; `peer-key` 0600, `grants.json`, `invitations.json`, `device-grants.json` 0600): a peer id names, it does not open; grants are ids and peer ids; `device-grants.json` holds each device's scopes, when it was granted and last used, and per command how often it was let through or refused and when last – command names, counts and times, nothing else |
| The bridge's own key (from the handover at pairing by invitation; never the books' device key)                                                                                     | macOS keychain, service `belege-bridge`, account `bridge-auth`; leaves with "Kopplung lösen"                                                                                                                                             |
| Rates of completed days already found (the rate cache, #1106): public market data, no secret | `~/.config/belege/rates-cache.json` (0600), next to `bridge.json`; delete it, best with the bridge stopped, to start empty |
| The bearer token                                                                                                                                                                    | the app's encrypted store (`settings`), never on the bridge's disk                                                                                                                                                                                     |
| Own wallets (chain, address, own endpoints)                                                                                                                                         | the app's encrypted store (`settings`, key `wallets`); the bridge keeps nothing, it gets them with each `POST /<chain>/wallet`                                                                                                                         |

## The rate cache

Rates of days that are over do not change, so the bridge keeps each one it found in
`rates-cache.json` next to `bridge.json` (`~/.config/belege/` by default) and asks no source for
that asset and day again, also after a restart. It holds public market data only – an asset, a day,
a rate and where it came from; nothing about a booking.

- **What:** every successful answer, under the source that gave it: CoinGecko, Kraken (candle or
  first trade), the Bank of Russia (also its cross rates, and the ruble leg of a rate in RUB), the
  National Bank of Kazakhstan, a token's DEX pool (with its block). The ECB's reference rates are
  kept as published, per currency and day, with the spans of days held completely.
- **When:** a day is taken from the cache first. When it holds the day from any of the asset's
  sources, no source is asked; with several, the usual order picks one (CoinGecko before Kraken, or
  Kraken first with `prefer=kraken`). `GET /rates/range` reads and fills the same cache.
- **Day price:** Kraken's daily candle gives the day's volume-weighted average by default (kept as
  `kraken-vwap`); `BELEGE_RATE_DAY_PRICE=open` makes it the open (kept as `kraken`, never mixed).
- **At a moment:** a price asked with `at` is kept under its minute in UTC
  (`kraken|BTC|EUR|2026-09-01T20:05`) once that minute is over – a CoinGecko point only an hour
  after it, when it no longer moves.
- **Never:** today or a later day (a minute not yet over), and never a failure – "no rate found" (502) and "source
  unreachable" (503) are asked again next time. The newest ECB days stay live: a day after the
  last reference rate the cache holds is asked of the ECB, as before.
- **Size:** at most 50,000 answers per source and 12,000 ECB days per currency (the whole history
  since 1999 is about 7,000); the oldest go first. Written a moment after a change, through a
  temporary file and a rename; a file that cannot be read is ignored and written anew.
- **Seed:** `pnpm seed:rates` (or `pnpm seed:rates -- JPY SEK`, `-- --config <path>`) loads the
  ECB's reference rates of USD, CHF and GBP since 1999 into the cache (named currencies instead,
  if given); every other rate fills the cache when it is first asked for. It asks only `data-api.ecb.europa.eu`, the host
  the bridge asks for every ECB rate anyway:
  - per currency in spans of five years, one request at a time, because the ECB refuses the whole
    history at once (503) and is slow to answer a span;
  - each span is waited for up to 90 s and asked again after 5, 15 and 45 s;
  - each span read is written at once. If the ECB stays down, the spans left are not asked. Run it
    again later and it asks only for what is still missing.

  It prints per currency what was read (`USD: 1999–2026 read (6950 days)`) or what is still missing.
  It runs only when you start it, never with the bridge. Restart the bridge afterwards so it reads
  them.
- **Clear:** stop the bridge and delete `~/.config/belege/rates-cache.json`.

## The bridge's node

Since #573 the bridge is a peer of the books, like a phone: it runs a libp2p node of its own
(`src/node.js`), so that every device of the books can reach it over a stream – through the
relays the books use, the bridge's LAN relay, or a WebSocket on `127.0.0.1` – and not only over
the HTTP below. The node has no DHT, no discovery, no gossipsub and no OrbitDB; the bridge holds
no books.

- **Identity:** an Ed25519 peer key, made at the first start and kept under
  `~/.config/belege/node/`. Its peer id is the bridge's name in the books' device list.
- **Who gets in:** the same gate as on every device (`@belege/device-gate`), on a key of the
  bridge's own: a peer proves that it holds the bridge's key before any protocol but identify, the
  relay's and the proof itself answers it, and only a peer the books list as a device is admitted –
  a device removed in the app is refused here too. Strangers and relays are told identify and the
  relay protocols, nothing else.
- **The bridge's own key:** a device derives it from the books' root for this bridge and one
  generation of its pairing, and hands it over at pairing. The books' device key never leaves the
  browser. Devices prove themselves with the bridge's key toward this one peer only and let it
  reach none of their own protocols (no gossipsub, no Bitswap), so a copy of the key opens no
  device. The one exception is `/le-space/bridge-blocks/1.0.0`, a Bitswap of its own on which the
  bridge hands over big answers (below); the books' own Bitswap stays shut to it. "Kopplung lösen" moves the books to the next generation: the old key is then worth
  nothing (#575).
- **Pairing by invitation:** until a device has handed the bridge's key over, the node is
  *unarmed* and offers one thing, pairing (UCEP): `pnpm bridge` prints an invitation,
  `web+ucep:pair?…`, valid ten minutes. Pasted into the app under _Integrationen → Bridge_
  ("Über Einladung koppeln", with device sync on), the device pairs over the stream (the
  invitation's secret is the proof), then sends `handover` with the bridge's key, the relays and
  the device list, and adds the bridge to the books as their bridge. The key goes to the keychain
  (`bridge-auth`), relays and devices to `bridge.json` (`node`), and the node restarts *armed*;
  the WebSocket keeps its port, so the invitation's address stays good. From then on every device
  of the books reaches the bridge through the relays, with no browser open on this machine, and
  the device that paired it keeps the bridge's device list current (`devices`); any other proved
  device may only take devices off it, so a device removed in the app is refused here too. The app's bridge client prefers the stream, falls back to HTTP on
  this machine (also when an answer is too big for the stream, e.g. a mail attachment above UCEP's
  limit), and to another device's bridge last (`app/src/lib/sync/remote-bridge.js`).
- **Paired by code, device sync off (#580):** the app on this machine reaches the node too. After
  the code it fetches the node's invitation (`POST /node/invitation`, with the token) and pairs the
  node with it over a WebSocket on 127.0.0.1, from a small libp2p node of its own that dials this
  machine only, listens nowhere and holds no books (`app/src/lib/sync/loopback-bridge.js`). It
  names no relays then, so the bridge keeps its own. From then on its calls go over that stream;
  HTTP keeps pairing, `/health`, the shares, the backup upload and the portals. A node already
  paired with other books is left alone; the app cannot use that bridge until it is unpaired.
- **Always on (#580):** `--no-node` is gone – the bridge's functions are called over its node
  only. `"node": { "enabled": false }` in `bridge.json` now means: the node runs on 127.0.0.1
  only, without relays, whatever `node.relays` says. A bridge paired by code gets no relays
  either, with device sync on or off, so it does not go online itself; to reach it from other
  devices, pair it by invitation, or let a desktop share it ("Bridge dieses Rechners für eigene
  Geräte freigeben"). `/unpair`, or `unpair` over the stream ("Kopplung lösen" on
  the device that paired it), removes the bridge's key and the node runs on unarmed, with a new invitation; the UCEP grants and
  invitations of the last pairing go with it, and only a handover sealed by a new invitation pairs it again. A key a
  build before #575 kept under `device-auth` is removed at start.
- **What the stream offers:** `help`, `handover`, `devices`, `unpair`, and – armed – every command
  of the table below by its own name (`bank.transactions`, `mail.search`; protocol version 2,
  #577), its arguments one JSON object as `@le-space/bridge-protocol` (`packages/bridge-protocol`)
  describes them, checked against the command's schema before it runs, answered
  `{ status, contentType, json | base64 }`; an unknown name is `UNKNOWN_COMMAND`, an argument
  outside the schema `INVALID_ARGUMENTS`. `request`, the older form, stays for clients that still
  send `{ method, path, body? }` with the method and path of the API below (`src/stream.js`). It dispatches onto the same command
  table as HTTP (`src/commands.js`), with the same body limit per command and the same answer, so
  a device sees over the stream what it would see over HTTP. Not over the stream: `/pair`,
  `/unpair` and `/share…` (HTTP's own), and `POST /backup/aleph` (bytes in: a block in M2). Bytes
  out (a mail attachment, a raw mail, a Paperless original) go base64 while they fit UCEP's limit
  – 1 MiB on a direct connection or through a relay that grants at least 32 MiB, 64 KiB through
  one that grants less. **Requests up to 1 MiB (#976):** armed, the node states
  `limits: { request: 1 MiB }` in its UCEP manifest (`REQUEST_LIMIT` in `src/stream.js`), so a
  long receipt text or a whole chart of accounts goes in one call; only a device that proved the
  bridge's key at the gate opens the stream. Unarmed, and over a relay that grants less than
  32 MiB, UCEP's 64 KiB hold; the body limit per command still holds within it.
  **Bigger ones as blocks (#578):** a device that sends `$accept: ["blocks"]`
  beside the arguments gets bytes from 32 KiB on as `block: { cid, size, key }`. The bridge seals
  them with AES-256-GCM under a key made for this one answer, cuts them into blocks of at most
  1 MiB with a dag-cbor root (the layout of receipt files between devices), and offers them on
  `/le-space/bridge-blocks/1.0.0`, a Bitswap of its own (`@le-space/bridge-protocol/exchange`)
  that only proved devices reach, with no routing and nothing provided. The device fetches the
  blocks over the same proved connection, relayed too, checks each against its CID and the whole
  against the key and the size, and says `blob.done`; only the device the answer is for may.
  The bridge holds the blocks in memory only, at most 96 MiB, and drops them on `blob.done` or
  after ten minutes. A device that does not say `$accept` gets `TOO_LARGE` above the limit, as
  before. Each command needs its scope (below).
- **Taking the settings to a hosted bridge (#728):** `settings.export` answers the accounts a
  hosted bridge reads (mail, Kraken, Paperless, Enable Banking with its file
  `enablebanking.sealed` as it is, CoinGecko, the keychain's Bitcoin key, Alchemy) and the integrations'
  non-secret settings. The language model goes along only when it is pinned to LibertAI's
  attested enclave (#754), with its key and pin: a hosted bridge uses no other. Not Hibiscus,
  not portal passwords (a hosted image has no browser), not the bridge's own keys, origins or
  paired tokens. Only over the
  stream, and only to the device that paired this bridge; never over HTTP to a page. The app
  keeps them sealed in the books and hands them only to an attested VM at its start. This
  bridge keeps its own.
- **A hosted bridge that stops itself (#1059, [docs/hosted-auto-stop.md](../docs/hosted-auto-stop.md)):**
  started with `--hosted`, the bridge writes when a device last called a command and how many
  run to `activity.json` beside its config (`src/activity.js`; in the VM its tmpfs, read by the
  image's `belege-bridge-auto-stop`). Times and counts only, no command name; status reads
  (`bridge.health`, `backup.status`, `llm.status`, `lanRelay.status`) do not count. No listener,
  no route. It also offers `enablebanking.sealed`: after a link or an unlink the app takes the
  sealed Enable Banking file back into the books, as it is, so what was linked survives a stop.
- **What a device may call (#579):** getting through the gate is not all. Each device holds a set
  of scopes (`src/grants.js`, kept in `~/.config/belege/node/device-grants.json`), and `request`
  refuses a command whose scope the device does not hold (`SCOPE_MISSING`). A device the books
  list by its peer id alone holds every scope – every device paired before #579, and every device
  the app lists today – so what it could do before, it can do now. The device that paired the
  bridge sets one device's scopes with `device.scopes` (`{ peerId, scopes }`; the boxes on the
  Geräte card), or by listing it as `{ peerId, scopes }` in `devices`; the owner on this machine
  can do the same over HTTP with the token (`POST /node/scopes`). A set is a subset of the scopes
  the node offers (`settable` in `grants`); an unknown name is refused, not dropped. It is kept
  in `device-grants.json` until it is set again: the device list told again by peer ids alone
  keeps it, and only a device new to the list gets every scope. A device added in the app
  carries in its record what was ticked for it then; the app lists it as
  `{ peerId, initial }`, and the bridge gives a device new to it exactly those (never one only
  the holder holds), while one it knows keeps what it holds. `bridge:settings:export` and
  `bridge:grants:manage` belong to the device that paired the bridge whatever a list says, so it
  cannot lock itself out of managing the bridge, and no other device can widen its own set. A device that has not
  used the bridge for 90 days is refused `GRANT_EXPIRED` until the device that paired the bridge
  renews it (`renew`, _Integrationen → Eigene Geräte → Erweitert_); that device's own scopes do
  not lapse. What costs money is counted per device: calls to the language model a minute (30),
  its tokens a day (2,000,000, UTC) and backup calls an hour (10); above a limit a call is refused
  `RATE_LIMITED`. The counters live in memory, so a restart starts them again. All four numbers
  can be set in `bridge.json`: `"node": { "limits": { "llmPerMinute": 30, "llmTokensPerDay":
  2000000, "backupPerHour": 10, "idleDays": 90 } }`. Every call over
  the stream is also counted per device and command (`usage` in `grants`, shown on the Geräte
  card): how often it was let through, how often refused, and when last. Command names, counts
  and times only – never an argument, an answer or an error's text; written to
  `device-grants.json` at most once a minute and at stop, and gone with the device's grant. A member's device is on the list the app
  sends only if the owner let the member use the bridge when admitting them (#641); a member who
  only reads never is. Over HTTP, the token still is every command: only this machine has it.

### Commands and scopes

Every function of the bridge is a command (`src/commands.js`), with its arguments' and answer's
schema in `@le-space/bridge-protocol` (`test/protocol.test.js` keeps the two the same). Over HTTP
the token is all of them. Over the stream (by name, or `request`) a device needs the command's
scope (#579, above); a public command needs none. `test/readme.test.js` keeps this table complete.

| Command | HTTP | Scope | Over the stream |
|---|---|---|---|
| `bridge.health` | `GET /health` | public | yes |
| `session.pair` | `POST /pair` | public | no: HTTP only |
| `share.read` | `GET /share/<id>` | public | no: HTTP only |
| `share.create` | `POST /share` | `bridge:share` | no: HTTP only |
| `share.list` | `GET /share` | `bridge:share` | no: HTTP only |
| `share.revoke` | `DELETE /share/<id>` | `bridge:share` | no: HTTP only |
| `session.unpair` | `POST /unpair` | the token | no: HTTP only |
| `settings.export` | `GET /settings/export` | `bridge:settings:export` | **only** over the stream, and only for the device that paired the bridge; over HTTP it is not there (404) |
| `node.invite` | `POST /node/invitation` | `bridge:grants:manage` | no: HTTP only – the node's invitation while it is unarmed, so the app on this machine, paired by code, pairs the node over a stream on 127.0.0.1 (#580); 409 `NODE_ARMED` once it is paired |
| `device.scopes` | `POST /node/scopes` | `bridge:grants:manage` | yes, but only for the device that paired the bridge; not over HTTP since #580 |
| `bank.accounts` | `GET /hibiscus/accounts` | `bridge:bank:read` | yes |
| `bank.transactions` | `GET /hibiscus/transactions` | `bridge:bank:read` | yes |
| `mail.messages` | `GET /mail/messages` | `bridge:mail:read` | yes |
| `mail.attachment` | `GET /mail/attachment` | `bridge:mail:read` | yes |
| `mail.raw` | `GET /mail/raw` | `bridge:mail:read` | yes |
| `mail.trash` | `POST /mail/trash` | `bridge:mail:write` | yes |
| `mail.search` | `GET /mail/search` | `bridge:mail:read` | yes |
| `llm.match` | `POST /match/assist` | `bridge:llm` | yes |
| `llm.vendor` | `POST /vendor/assist` | `bridge:llm` | yes |
| `llm.travel` | `POST /travel/assist` | `bridge:llm` | yes |
| `llm.booking` | `POST /booking/assist` | `bridge:llm` | yes |
| `llm.transfer` | `POST /transfer/assist` | `bridge:llm` | yes |
| `llm.mail` | `POST /mail/assist` | `bridge:llm` | yes |
| `aleph.accounts` | `POST /aleph/accounts` | `bridge:chains:read` | yes |
| `aleph.statement` | `GET /aleph/statement` | `bridge:chains:read` | yes |
| `filecoinpay.statement` | `POST /filecoinpay/statement` | `bridge:chains:read` | yes |
| `backup.status` | `GET /backup/status` | `bridge:backup` | yes |
| `backup.list` | `GET /backup/aleph/list` | `bridge:backup` | yes |
| `backup.keep` | `POST /backup/aleph/pin` | `bridge:backup` | yes |
| `backup.put` | `POST /backup/aleph` | `bridge:backup` | no: bytes in (a block in M2) |
| `rates.rate` | `GET /rates` | `bridge:chains:read` | yes |
| `rates.range` | `GET /rates/range` | `bridge:chains:read` | yes |
| `kraken.balances` | `GET /kraken/balances` | `bridge:chains:read` | yes |
| `kraken.ledgers` | `GET /kraken/ledgers` | `bridge:chains:read` | yes |
| `paperless.documents` | `GET /paperless/documents` | `bridge:paperless:read` | yes |
| `paperless.search` | `GET /paperless/search` | `bridge:paperless:read` | yes |
| `paperless.document` | `GET /paperless/document` | `bridge:paperless:read` | yes |
| `enablebanking.banks` | `GET /enablebanking/banks` | `bridge:bank:read` | yes |
| `enablebanking.link` | `POST /enablebanking/link` | `bridge:bank:link` | yes |
| `enablebanking.finish` | `POST /enablebanking/finish` | `bridge:bank:link` | yes |
| `enablebanking.accounts` | `GET /enablebanking/accounts` | `bridge:bank:read` | yes |
| `enablebanking.transactions` | `GET /enablebanking/transactions` | `bridge:bank:read` | yes |
| `enablebanking.links` | `GET /enablebanking/links` | `bridge:bank:read` | yes |
| `enablebanking.unlink` | `DELETE /enablebanking/links/<session id>` | `bridge:bank:link` | yes |
| `enablebanking.sealed` | `GET /enablebanking/sealed` | `bridge:bank:link` | **only** over the stream, and only on a hosted bridge (#1059) |
| `chains.list` | `GET /chains` | `bridge:chains:read` | yes |
| `lanRelay.status` | `GET /lan-relay` | `bridge:chains:read` | yes |
| `chains.bitcoinKey` | `GET /bitcoin/key` | `bridge:chains:read` | yes |
| `chains.akashDeployments` | `POST /akash/deployments` | `bridge:chains:read` | yes |
| `chains.wallet` | `POST /<chain>/wallet` | `bridge:chains:read` | yes |
| `llm.status` | `GET /llm/status` | `bridge:llm` | yes |
| `llm.choice` | `POST /llm/choice` | `bridge:llm` | yes |
| `llm.extract` | `POST /extract` | `bridge:llm` | yes |

The node's own commands, beside those of the table:

| Command | Who may call | What it does |
|---|---|---|
| `help` | any peer that reaches the extension | the commands, armed or not, the protocol version, the requests offered with their scopes, and the scopes |
| `handover` | the device that paired by invitation (UCEP scope `belege-bridge:pairing:manage`), unarmed only | the bridge's key, relays and devices; the node restarts armed |
| `devices` | the device that paired by invitation; any other proved device of the books only to take devices off (never the one that paired) | the books' device list: each a peer id (what it holds; every scope for a new device), `{ peerId, scopes }`, or `{ peerId, initial }` (those for a device new to the bridge) |
| `grants` | a proved device of the books | per device its scopes, last use, when they lapse, and its calls per command (`usage`: name, let through, refused, last time) – every device's for the device that paired the bridge, its own for any other; `settable`: what a set is made of |
| `renew` | the device that paired by invitation (UCEP scope `belege-bridge:pairing:manage`), proved | a device whose scopes lapsed counts from now again |
| `unpair` | the device that paired by invitation (UCEP scope `belege-bridge:pairing:manage`), proved | the key leaves the keychain; the node runs unarmed with a new invitation |
| `request` | a proved device of the books, armed only, holding the command's scope, within the limits | one command of the table above, by its method and path – for a client from before #577; the app calls each command by its name and falls back to `request` only where a bridge answers `UNKNOWN_COMMAND` |

**What a relay sees** of the bridge: its peer id, the peer ids of the devices that call it,
when and how much – never content. Noise encrypts every connection end to end, and the relay
is never offered the proof, so it does not learn which app is behind the peer ids.

## API

All JSON, `127.0.0.1:8765` by default. Everything except `/health`, `/pair` and the link of a
read share (`GET /share/<id>`, whose random id is its key) needs `Authorization: Bearer <token>`.

**HTTP shrank (#580).** A route whose command the bridge's node serves over the stream is gone
here: `410 HTTP_GONE`, with `Deprecation: @1794700800` (RFC 9745, since 2026-11-15) and
`Link: <https://github.com/Le-Space/belege/issues/580>; rel="deprecation"` – said only with the
token; without it, `401` as before. The app calls those over the bridge's node, from another
device and on this machine alike (with device sync off over a WebSocket on 127.0.0.1). What HTTP
keeps: `/pair`, `/unpair`, `/node/invitation`, `/health`, `/lan-relay`, the shares an assistant
reads (`/share…`), the backup upload (`POST /backup/aleph`, bytes in) and the portals (`server.js`
`HTTP_KEPT`, `deprecatedOverHttp`). The table below still lists every command with its route:
the command's name and arguments are what the stream carries.

|                                                                                                                              |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /health`                                                                                                                | `{ ok, paired, pairingOpen, hibiscus: { configured }, mail: { configured, accountingAddress }, llm: { configured, models }, portals: { available }, kraken: { configured }, paperless: { configured }, enablebanking: { configured }, wallets: { available } }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `POST /pair` `{ code }`                                                                                                      | `{ token }`, once per code                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `POST /unpair`                                                                                                               | forgets the calling token; `{ ok: true }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `GET /hibiscus/accounts`                                                                                                     | allowed accounts: `id, ibanMasked, ibanLast4, name, currency, balanceCents, balanceDate`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `GET /hibiscus/transactions?account=<id>&since=YYYY-MM-DD`                                                                   | `date, valueDate, amountCents, currency, counterpartyName, counterpartyIban, purpose, endToEndId, bookingType, sourceId, fingerprint`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `GET /mail/messages?since=YYYY-MM-DD[&until=YYYY-MM-DD]&scope=accounting`                                                    | mails to the accounting address received in [since, until): `id, folder, uid, date, receivedAt, from { address, name }, subject, auth { verdict, dkim, spf, dmarc, domain }, outgoing, attachments [{ part, name, type, size, kind, isPdf, mime }], calendar [{ summary, location, start, end, allDay, cancelled }] (an invitation's appointments; never organiser, attendees, description or links), excerpt, addressedBy`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `GET /mail/attachment?id=<id>&part=<n>`                                                                                      | the bytes of one attachment: PDFs, images, e-invoices (by their bytes), at most 15 MB                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `POST /mail/trash` `{ id }`                                                                                                  | moves that one mail into the mailbox's Trash (MOVE); `404` for a mail the id does not name (any more), `409` without a Trash folder or for a mail already in it. The app asks before it calls this                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `GET /mail/search?text=&amount=&from=&term=…&around=YYYY-MM-DD&days=14`                                                      | the targeted search in the whole mailbox (Junk included, Trash and Drafts not): the same shape plus `matched` (`"text"`, `"term"`, `@domain`, or which amount spelling). `term` (up to 6, each 3–100 of letters, digits and `.,:_-`): more words anywhere in the mail, e.g. a crypto payment's hash, address and quantity                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `GET /llm/status`                                                                                                            | `{ configured, provider, providerInfo { id, name, country, local }, models { primary, fallback }, keyConfigured, keyRequired, ollama, defaultQuestion, restartNeeded, redactTerms, mail { authServId } }`: the provider's host only (no path, query or `user:password@`) and whose it is with its country (ISO 3166; `local` for this computer), whether the keychain holds a key (yes/no, never the key) and whether one is needed (not for a model on this computer), for Ollama `{ state: running | unreachable | model-missing, model }`, whether the question about the old DeepSeek default is open, and how many terms are blacked out (a count, never the terms) |
| `POST /llm/choice` `{ answer }` | the answer to the question about the old DeepSeek default, `local` or `keep`: `local` writes Ollama and its default model into `bridge.json` (used after a restart; text stays blacked out until `pnpm setup:llm` is told it runs here), `keep` records that DeepSeek is wanted. `409` when nothing is asked; refused on a hosted bridge |
| `GET /enablebanking/banks?country=DE`                                                                                        | `{ banks: [{ name, country, psuTypes, maxConsentDays, beta }] }`: the banks Enable Banking offers there, cached an hour. 503 `EB_NOT_SET_UP` until `pnpm setup:enablebanking`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `POST /enablebanking/link` `{ bank, country, psuType? }`                                                                     | `{ url, state, validUntil }`: the bank's page; the bridge keeps `state` for 30 minutes. Consent for the bank's maximum, at most 180 days; `psuType` defaults to `business` where offered                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `POST /enablebanking/finish` `{ code, state }`                                                                               | `{ link }`: the bank's answer becomes a session, sealed with the key. 409 `EB_STATE` for a state this bridge did not start, used already or older than 30 minutes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `GET /enablebanking/accounts`                                                                                                | `{ accounts: [{ uid, linkId, bank, ibanLast4, name, currency, validUntil, allowed, ibanKey }] }`: every linked account; `ibanKey` (the app's key for an IBAN) only for one whose IBAN ends in `enablebanking.ibanSuffixes`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `GET /enablebanking/transactions?account=<uid>&since=YYYY-MM-DD`                                                             | `{ since, transactions, pending, complete }`: an allowed account's booked transactions in the app's shape, all pages (up to 50); pending ones counted, not sent. 404 for an account not linked or not allowed, alike                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `GET /enablebanking/links`                                                                                                   | `{ links: [{ id, bank, country, psuType, validUntil, linkedAt, accounts: [{ uid, ibanLast4, name, currency }] }] }`; the full IBAN stays in the sealed file                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `DELETE /enablebanking/links/<id>`                                                                                           | closes the session at Enable Banking and forgets it; one already closed there is forgotten too                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `GET /kraken/balances`                                                                                                       | `{ balances: [{ asset, wallet: 'spot' \| 'earn', amount, decimals }] }`: every non-zero balance, Kraken's asset codes normalised (`XXBT` → BTC, `DOT.S` → DOT/earn). 503 until `pnpm setup:kraken`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `GET /kraken/ledgers?since=YYYY-MM-DD`                                                                                       | `{ since, entries: [{ id, refid, time, date, type, subtype, asset, wallet, amount, fee, decimals }] }`, oldest first; all pages (`ofs`), with a pause between pages and retries on Kraken's rate limit. The log gets counts, never amounts                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `GET /paperless/documents[?since=<ISO>]`                                                                                     | `{ documents: [{ id, title, created, added, correspondent, documentType, tags, originalFileName, mimeType, content }] }`: what Paperless-ngx added after `since`, oldest first, all pages; `content` is Paperless' OCR text (at most 30 000 characters). The log gets a count, never a title or text. 503 until `pnpm setup:paperless`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `GET /paperless/search?query=<text>`                                                                                         | `{ documents: [{ id, title, created, added, correspondent, documentType, tags, originalFileName, mimeType }] }`: Paperless' full-text search, at most 25, best first, without the OCR text – for "Beleg finden" on a payment. 400 for an empty query or one over 200 characters. The log gets a count, never the words                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `GET /paperless/document?id=<n>`                                                                                             | The document's bytes: the original when it is a PDF or an image (so a mail attachment and its Paperless copy have the same hash), else Paperless' archive PDF; 422 when it has neither, 413 over 15 MB. No redirect is followed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `GET /rates?asset=BTC&date=YYYY-MM-DD[&prefer=kraken][&at=ISO-time]`                                                                       | `{ asset, date, currency: 'EUR', rate, usdRate, source, at }`: EUR per whole unit at 00:00 UTC of the day, from CoinGecko, else Kraken (daily candle open); USD from the ECB reference rate. With `at` (the booking's moment) the price of that minute where Kraken (hourly candle, trade) or CoinGecko has one near it, else the day's rate; the answer then says `precision: 'time'` or `'day'`, and the rate log counts both. Rates are decimal strings. A token not in the list goes by `contract` and `chain`; where no market has a rate, its Uniswap pool counts: with `decimals` and `block` at that block, with `decimals` and `at` alone at the last block at or before `at` (the answer's `pool` says how). 400 for an unknown asset or a future day, 502 when no source answers. See [docs/crypto.md](../docs/crypto.md)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `GET /rates/range?asset=BTC&from=YYYY-MM-DD&to=YYYY-MM-DD` | `{ asset, from, to, currency: 'EUR', rates: [{ asset, date, currency, rate, usdRate, source, at }] }`: what `GET /rates` answers for each day of the period, asked for together – for a chart; CoinGecko's daily points of the period in two calls (EUR, USD), else Kraken's daily candles. Only the days with a rate, oldest first: a day without one is left out, nothing is carried. Listed assets only (no `contract`, no `prefer`); at most 100 days, both ends included. 400 for an unknown asset, a period turned round or too long, a future day |
| `GET /chains`                                                                                                                | the chains an own wallet can be on: `{ chains: [{ id, kind (cosmos \| evm), name, shortName, caip2, assets, nativeSymbol, bech32Prefix?, endpoints, alternatives, explorer { name, tx, address }, alchemySupported?, alchemyInternal? }], alchemy }`; `alchemy`: whether an Alchemy key is set up – never the key                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `GET /lan-relay`                                                                                                             | `{ configured, running, addr, reservations?, connections? }`: the relay for own devices in the own network (`pnpm setup:relay`), its WebRTC-Direct address with certhash and peer id; counts only, never who                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `POST /node/scopes` `{ peerId, scopes }`                                                                                     | `{ peerId, scopes }`: what one device of the books may call over the stream (`device.scopes`, #579); a subset of the scopes the node offers, an unknown name `400`, `503` while the node is off                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `GET /backup/status`                                                                                                         | `{ aleph: { configured, address?, credits?, ingestUrl? } }`: whether `pnpm setup:aleph` has made the backup key, the Aleph account it pays from, its credits (`null` when Aleph does not answer) where the app uploads a backup itself (Aleph's IPFS host), and `gateways`: where it fetches one back (the gateway on the same host)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `GET /backup/aleph/list`                                                                                                     | `{ backups: [{ cid, at, itemHash }] }`: the backups the Aleph backup account had kept, newest first, from Aleph's public messages API (the STORE messages on `BELEGE-BACKUP` this account pays for, by `owners=`: its own, and those a key it allows sent; others' are left out). How an empty browser finds a backup to restore. 503 `ALEPH_BACKUP_NOT_SET_UP`; 502 `ALEPH_BACKUP_LIST` when Aleph does not answer                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `POST /backup/aleph/pin` `{ cid }`                                                                                           | has Aleph keep what the app uploaded to its IPFS host itself (where the bridge cannot be given the bytes: another device's bridge over the stream, or a backup above 256 MiB), with a STORE message signed by the backup key and paid in credits: `{ cid, address, itemHash, status }`. A `pending` answer is followed until Aleph has decided. 402 `ALEPH_BACKUP_REJECTED` when Aleph refuses it, with `reason: { itemHash, errorCode?, credits?, required?, message? }` – the refused STORE, Aleph's error code, the two amounts when the account has too little for a day, Aleph's own words shortened to 200 characters; in the answer only, never in the log; 400 `ALEPH_BACKUP_CID` for anything but a CID; 503 and 502 as below                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `POST /backup/aleph?name=<file name>` (the sealed bytes, up to 256 MiB)                                                      | what the app uses when the bridge signs and runs on this computer (`aleph.putRef` in `/backup/status` says it takes `?ref=<full backup's CID>` for an increment): uploads them to Aleph's API node together with a STORE message signed by the backup key, which keeps them in the same request: `{ cid, size, address, itemHash, status }`; `status` is Aleph's – `processed` is kept, `pending` not yet. 400 for an empty body or a name other than letters, digits, `.`, `-`, `_`; 503 `ALEPH_BACKUP_NOT_SET_UP` / `ALEPH_BACKUP_KEY` (run `pnpm setup:aleph`); 502 `ALEPH_BACKUP_UNSUPPORTED` when Aleph refuses the upload; 402 `ALEPH_BACKUP_REJECTED` when it refuses to keep it, with `reason` as for `pin` plus `cid` (the app did not upload the file and learns here which backup was refused). The log gets the size, never the CID or the address                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `POST /<chain>/wallet` `{ address, endpoints?, accountKey? }`                                                                             | an own wallet's whole history and balance, read from a public node, from Alchemy for an EVM chain when a key is set up and the wallet names no `api` endpoint of its own, or from the https `endpoints` given: `{ chain, endpoints, source (evm: alchemy \| blockscout), entries [{ id, hash, height, time, date, type (sent \| received \| fee), kind, asset, amount, decimals, counterparty, counterpartyLabel, memo, success, explorerUrl }], balances [{ asset, amount, decimals }], transactions, unknownAssets, history { earliestHeight, earliestTime, pruned }, addressUrl }`. Bitcoin takes the wallet's own account key as `accountKey: { key, type?, lookAhead? }` (`type` required for an xpub: `p2wpkh` or `p2pkh`) instead of the keychain's; `address` is its fingerprint, and the answer says which was read (`keyFrom`: `request` or `keychain`). The key is used for that read only: never stored, logged or answered. 400 `WALLET_KEY_INVALID` (no usable public key; the message never repeats it), 409 `WALLET_KEY_MISMATCH` (not the key of this fingerprint), `WALLET_KEY_CHANGED` (the keychain's is not). 400 `WALLET_ADDRESS` (bech32 prefix or EIP-55 checksum wrong; no node is asked), `WALLET_ENDPOINT`, `WALLET_WRONG_CHAIN` (the node or the Blockscout API serves another chain); 502 `WALLET_CHAIN_UNVERIFIED` (a Blockscout API that does not say its chain id); 502/504 `WALLET_UNREACHABLE`, `WALLET_NODE`, `WALLET_TIMEOUT`, 429 `WALLET_RATE_LIMIT`; with Alchemy 502 `WALLET_ALCHEMY_AUTH` (key refused: run `pnpm setup:alchemy`), `WALLET_ALCHEMY_DENIED` (network not enabled for the Alchemy app, capacity used up), `WALLET_ALCHEMY` (a call refused), 429 `WALLET_ALCHEMY_RATE_LIMIT`, 429 `WALLET_ALCHEMY_QUOTA` (the app's monthly compute units used up; not retried); from any node 502 `WALLET_NOT_JSON` (HTTP 200 without JSON; `bodyKind` html, empty, text or broken, never the body), `WALLET_TOO_LARGE` (more than the bridge reads of one answer), 429 `WALLET_QUOTA` (a plan's volume used up). The log gets counts, never an address. See [docs/crypto.md](../docs/crypto.md#own-wallets) |
| `POST /filecoinpay/statement` `{ address, month, source?, endpoints? }` | a payer's balance in Filecoin Pay (the payment contract of Filecoin Onchain Cloud) in one UTC month, read only: `{ address, filecoinAddress, month, from, until, asset: 'USDFC', opening, closing, deposits, withdrawals, usage [{ time, railId, payee, service, oneTime, amount, toPayee, commission, networkFee, paidUntil, txHash, eurPerUnit, eurCents }], rails, railCount, totals { deposits, withdrawals, usage, eurCents }, now { funds, lockedUp, at }, source (index \| logs), indexFailed, movementsFrom (events \| transfers), rateSource, blockscoutKey: bool }`. `address` is `0x…` or `f410f…` (`FILPAY_ADDRESS` otherwise), `month` is `YYYY-MM` and not in the future (`FILPAY_MONTH`). Asked of the makers' index (a subgraph at `api.goldsky.com`) and of Blockscout for what was paid in and taken out (`filecoin.blockscout.com`; with a key from `pnpm setup:blockscout`, `api.blockscout.com` with the key in the `authorization` header); of Blockscout alone when the index does not answer (or `source: 'logs'`), of Filfox for the transfers when Blockscout does not. `endpoints` (`index`, `filfox`, `blockscout`) must be https (`FILPAY_ENDPOINT`); a Blockscout the request names gets no key. Only USDFC; what the payer itself earns over rails is not read; a settlement lags behind the usage it pays. The log names counts and the source, never the address or the key |
| `POST /extract` `{ text, hints: { subject, from, fileName, receivedAt }, source: { mailId }, confirmedByUser, redactTerms }` | `{ extraction, model, usage { prompt, completion, reasoning }, ms, attempts [{ model, ok, reason, ms, usage }], fallback { used, reason }, redactions { terms, iban, email, street, postcode, link, phone, id, total }, sentText }`; 403 `SENDER_UNVERIFIED` for a mail whose sender did not pass, 502 `EXTRACT_FAILED` with the attempts when no model gave a usable answer                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `GET /portals`                                                                                                               | every portal the bridge knows: `id, name, recipeVersion, state, lastLoginAt, lastRun { at, ok, count, code, step }, running, recordable, recorded, review, credentials, hasCredentials, source, pending, host`, with `source` `bundled` or `local` (a portal of your own), `pending` for a new one not saved yet, and `state` one of `logged-in`, `needs-login`, `never`; starts no browser                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `POST /portals/:id/login`                                                                                                    | opens the visible window and answers once logged in: `{ state: 'logged-in' }`; 408 `PORTAL_LOGIN_TIMEOUT` after 10 minutes, 409 `PORTAL_CANCELLED` when the window was closed or the login cancelled                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `POST /portals/:id/cancel`                                                                                                   | ends a waiting login                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `POST /portals/:id/fetch?since=YYYY-MM` `{ known: [invoice ids] }`                                                           | lists the invoices from that month on and downloads those not in `known`: `{ listed, skipped, invoices [{ id, date, period, amountCents, invoiceNumber, fileName, size, sha256 }], errors [{ id, code }] }`; 409 `PORTAL_NEEDS_LOGIN` (with `reason`: `never`, `expired`, `otp`, `captcha`, …) when nobody is logged in                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `GET /portals/:id/invoice?ref=<invoice id>`                                                                                  | the PDF's bytes, from the last fetch (kept in memory only)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `POST /portals/:id/logout`                                                                                                   | logs out on the portal when it can, deletes the profile: `{ state: 'never' }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `POST /portals/:id/record/start`                                                                                             | "Portal aufzeichnen": opens the visible window on the portal's start page and answers `{ recording: true }` once it is open                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `POST /portals/:id/record/stop`                                                                                              | ends the recording (or returns the stopped one): `{ at, download, pausedOnLogin, steps [{ kind: 'click', role, label, download, usable, host? } \| { kind: 'page', path, host? }], hosts, invoice }` – `hosts`: the other hosts the way passed through, `invoice`: the downloaded PDF was kept; 409 `PORTAL_NOT_RECORDED`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `POST /portals/:id/record/save` `{ hosts }`                                                                                  | the recording becomes the portal's recipe override; `hosts` are the other hosts the user confirmed: `{ saved, recipeVersion, route, allowedHosts, invoices }` (`invoices`: the one downloaded while recording, fetched with `GET …/invoice` like any other); 422 `PORTAL_HOSTS_UNCONFIRMED` (with `step`: the first host not confirmed), `PORTAL_RECORDING_NO_DOWNLOAD`, `PORTAL_RECORDING_UNUSABLE`, or `PORTAL_RECIPE_REJECTED` with `step` (a JSON path) and `reason` (`email`, `iban`, `digits`, `shape`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `POST /portals/:id/record/discard`                                                                                           | ends and drops a recording: `{ discarded }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `GET /portals/:id/recipe/export`                                                                                             | the saved override as JSON, for sharing; 404 `PORTAL_NO_RECORDED_RECIPE`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `POST /portals/new` `{ name, startUrl }`                                                                                     | "Neues Portal aufzeichnen": a portal of your own (`local-<slug>`), its recording started: `{ id, recording: true }`; 400 `PORTAL_NEW_INVALID` with `reason` `name` or `url`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `POST /portals/:id/remove`                                                                                                   | "Portal entfernen": a portal of your own – its recipe file, profile and credentials: `{ removed: true }`; 409 `PORTAL_NOT_LOCAL` for a bundled one                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `POST /portals/:id/credentials` `{ username }`                                                                               | "Zugangsdaten speichern": asks for the password in a native macOS dialog on the bridge's Mac, stores it in the keychain and the user name in `bridge.json`: `{ hasCredentials: true }`; 409 `PORTAL_CREDENTIALS_CANCELLED`, 422 `PORTAL_CREDENTIALS_EMPTY` (nothing stored either way), 400 `PORTAL_CREDENTIALS_INVALID`, 501 `PORTAL_CREDENTIALS_UNSUPPORTED` off macOS (use `pnpm setup:portal <id>`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `DELETE /portals/:id/credentials`                                                                                            | "Zugangsdaten löschen": the keychain entry and the user name: `{ hasCredentials: false }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |

All portal calls answer 409 `PORTAL_BUSY` while another run of the same portal is going on, and 502
`PORTAL_STEP_FAILED` with `step` when the portal did not look as the recipe expects.

### Mail

- What the app is handed, and what it may move: mails to the accounting address – and, of the rest
  of the mailbox, only what the targeted search found. A mail's id says where it lies and nothing
  more; for a mail outside the accounting scope the search adds a seal to the id that only this
  bridge can make (from the mailbox's password, so it holds across restarts). `/mail/attachment`
  and `/mail/trash` take a mail to the accounting address, or an id with its seal; `/mail/raw`
  takes a mail to the accounting address only. Anything else is `403 MAIL_SCOPE`.
- Every folder is opened read-only (EXAMINE) – with one exception: `POST /mail/trash` opens the one mail's folder to move that mail into the Trash (SPECIAL-USE `\Trash`, else a folder named Trash, Papierkorb or Deleted), only on a person's confirmed click in the app, one mail at a time. Not a delete: the mail can be taken back from the Trash in the mail program. The listing skips Trash, Junk and Drafts (by
  SPECIAL-USE, else by the usual names) and keeps Sent. `X-Original-To` and `Delivered-To` are empty
  on this server, so the server is asked for `To:` or `Received: … for <alias>`, and every hit is
  checked again against its parsed `To:`/`Cc:`/`Received:` headers before it leaves.
- Of a mail, only headers, the MIME structure, the first KB of each attachment that may be a
  receipt (to tell a PDF by `%PDF-`, since about half arrive as `application/octet-stream` or
  `.PDF`) and the first 16 KB of its text part (for a 2 KB excerpt, HTML stripped) are fetched.
  Inline images (logos) are not receipts; images count only as attachments.
- The sender verdict comes from `Authentication-Results`: only the topmost header counts (our
  server's; a sender can add its own further down), or only headers of `mail.authServId` when
  that is set in `bridge.json`. `pass` needs DKIM or SPF passing for the From: domain (or a
  subdomain) or DMARC passing; a pass for another domain only is `none`; an explicit fail is
  `fail`. Mails in Sent are marked `outgoing`.
- A window that reaches into the future leaves its end open (imapflow turns SINCE/BEFORE into
  YOUNGER/OLDER, and Dovecot rejects `OLDER 0`).
- `/mail/search` is for one missing receipt (step 4 uses it): vendor text and every spelling of
  an amount (`52,59`, `52.59`, `1.190,00`, `1,190.00`) within ± days; only the hits are read.
  A trip's gap uses it too (#693 c): the place as text and a few words of a booking or a ticket
  as terms, ± 30 days.

### LLM

Which language model reads, and where it runs:

| Where the bridge runs | Model | What is checked |
| --- | --- | --- |
| On your computer | by default Ollama on this computer (`setup:llm` 1, `qwen3:4b-instruct-2507-q4_K_M`); LibertAI confidential (`setup:llm` 2); or, only on purpose, a provider on the internet such as DeepSeek – China, or another local server (`setup:llm` 3) | Ollama: that it answers and has the model, at the start and on the KI page (`src/llm/ollama.js`), never a model elsewhere instead; LibertAI confidential: the enclave's attestation before every connection (`src/llm/confidential.js`); a provider: nothing, it sees the redacted text |
| Hosted, on Aleph or on Phala through NEAR | only LibertAI confidential, pinned (#754) | the same attestation, from inside the VM; any other model is dropped at the start |

LibertAI confidential: the bridge looks the enclave up in LibertAI's signed manifest, checks AMD's
signature chain, that the report binds the TLS key it talks to and that the measurement is the
pinned one. It proves which image runs, not what it does (for that, rebuild
`Libertai/confidential-inference`, VERIFYING.md); LibertAI still sees the caller's IP address,
sizes and times. LibertAI's other models (without an enclave) work through `setup:llm` 3 like any
OpenAI-compatible URL; the node's operator could read their text. More in
[`docs/ai.md`](../docs/ai.md).

- Ollama missing: when nothing answers on `127.0.0.1:11434`, or the model is not pulled, the
  bridge says so at the start with the steps (install, `ollama pull <model>`, start), and the
  app's KI page shows them; a receipt then fails with "cannot be reached". No provider on the
  internet is used instead.
- Provider and country: `src/llm/providers.js` names the provider of a base URL and its country
  (DeepSeek – China, OpenAI – United States, Mistral AI – France); `setup:llm`, the log and
  `/llm/status` show it.
- The bridge redacts, not the browser: every `/extract` goes through `src/llm/redact.js` (the
  phase-0 rules: the terms from `bridge.json`, IBANs with the last four characters kept, SEPA
  creditor ids kept, e-mail addresses of our own domains – from the IMAP user and the accounting
  address –, postcode + town, street + number, and suffix-less streets by position above a
  postcode line; since #226 also names after a label or salutation, phone numbers, dates of
  birth, tax ids and numbers, card numbers, e-mail addresses of others down to their domain, and
  the terms a call brings as `redactTerms` – the app's company names, as `[FIRMA]`). The hints
  (subject, sender, file name) are redacted too. It limits what leaves and makes nothing
  anonymous; `test/redact-scorecard.test.js` holds what is hidden, what stays and the known gaps.
- The prompt and schema are the spike's. `max_tokens` 6000 (both models reason first), JSON mode,
  and anything but `finish_reason: stop` is a failure. An answer must check out – gross present,
  ISO currency, dates that are dates, net + VAT = gross within one cent when both are there –
  or the retry model is asked. A 401 is not retried.
- Before a mail's text goes out, the bridge looks up that mail's sender verdict itself (from the
  last listing, else from its headers); unless it passed or the mail is our own (Sent), the
  request must carry `confirmedByUser: true`.
- Neither the text nor the answer is logged; the log says which model answered, how long it
  took and how many places were blacked out.
- `/extract` answers with what it did, so the app can show it: the model that answered, whether
  the retry model was needed and why (the first attempt's reason), the duration, the tokens of
  every attempt (a failed attempt is billed too), the blacked-out places by kind, and `sentText`,
  the redacted user message exactly as it went to the provider. The app keeps it inside the
  sealed receipt record ("An die KI gesendet"). The system prompt is the fixed `SYSTEM` in
  `src/llm/extract.js`.
- The API key stays in the keychain. It is read for each `/extract` and by `/llm/status` to say
  whether it is there; no response carries it (`test/extract.test.js` checks every one). It is
  changed with `pnpm setup:llm`, not from the browser: a key typed into the page would be readable
  by any script that ever runs there.

## Kundenportale

Invoices that only exist in a customer portal (first: **Vodafone MeinKabel**, i.e. MeinVodafone
for cable customers) are fetched by a browser the bridge starts on this Mac: Playwright's own
Chromium, **not** your everyday Chrome, with one persistent profile per portal. No cloud browser,
no LLM in the login, no screenshots anywhere.

### Setup and the first login

1. Install the browser once: `pnpm --filter @belege/bridge exec playwright install chromium`.
2. Optional: store your user name and password, either in the app (Integrationen → Kundenportale →
   **Zugangsdaten speichern**, see below) or with `pnpm setup:portal vodafone` (user name in
   `bridge.json`, password from a hidden prompt into the keychain account `portal:vodafone`; restart
   the bridge afterwards). Without them you type both in the window at every login.
3. In the app: Integrationen → Kundenportale → **Anmelden**. A browser window opens on the portal's
   login page. With a stored password the bridge fills the form and ticks "Angemeldet bleiben";
   the cookie banner gets "Nur notwendige". A one-time code (SMS, e-mail) or a bot check is always
   yours: type it in the window. The bridge waits up to 10 minutes until it sees you logged in,
   then closes the window. Closing the window yourself, or "Abbrechen" in the app, cancels.
4. **Rechnungen holen** (from a month on): headless on the saved session. The app sends the ids it
   already has, the bridge lists the invoices, downloads only the new ones, checks every file is a
   PDF by its bytes (≤ 15 MB) and hands them to the app, which seals them as receipts of source
   "Vodafone MeinKabel" (`sourceRef` `vodafone:<invoice id>`, no duplicates by that or by SHA-256),
   reads them with the LLM when one is set up, and matches them to bookings.
5. When the session has expired, the bridge logs in again headless with the stored password if
   that works without you; otherwise the app shows "Anmeldung abgelaufen" and you press
   **Anmelden** again.
6. **Abmelden** logs out on the portal when it can and deletes the profile.

### Zugangsdaten speichern (from the app)

Each portal card has a user name field and **Zugangsdaten speichern**. The app sends the user name
only (`POST /portals/:id/credentials`). The bridge then asks for the password in a **native macOS
dialog** on its own Mac (`osascript`, `display dialog … with hidden answer`, title "Le Space
Belege", naming the portal and its host) and stores it in the keychain (service `belege-bridge`,
account `portal:<id>`), the user name in `bridge.json` – the same places `pnpm setup:portal` uses,
effective at once, no restart. The password never passes through the web app and is in no log line
and no response; `GET /portals` says `hasCredentials: true|false`, nothing more.

- The portal's name and host reach the AppleScript as `argv` (`on run argv`, after `--`), never
  interpolated into the script, so a portal name cannot change what runs.
- **Abbrechen** in the dialog (or 5 minutes without an answer) → 409 `PORTAL_CREDENTIALS_CANCELLED`;
  an empty password → 422 `PORTAL_CREDENTIALS_EMPTY`. Nothing is stored in either case.
- Not macOS → 501 `PORTAL_CREDENTIALS_UNSUPPORTED`: use `pnpm setup:portal <id>` there.
- **Zugangsdaten löschen** (`DELETE /portals/:id/credentials`) removes the keychain entry and the
  user name.
- The dialog is a function `startBridge` is handed (`portalPasswordDialog`); the tests hand in a
  fake, and `--test-mode` answers `$BELEGE_BRIDGE_TEST_PORTAL_DIALOG` (or cancels) without a window.

### The recipe, the first real run, and when the portal changes

A recipe is **data**: `src/portals/recipes/vodafone-meinkabel.json` holds the paths, the selectors
(German labels first: `Anmelden`, `Rechnungen`, `Rechnung herunterladen`, `PDF`, `Angemeldet
bleiben`, each with fallbacks), the login steps (`click`, `fill`, `check`, `stopIf`, `outcome`;
the password step is `{ "value": "$password", "secret": true }`) and the extraction rules. The
engine (`src/portals/recipe.js`) has nothing portal-specific in it and refuses a recipe it cannot
run, saying where. Invoices are listed by the first strategy that works:

1. **api**: the JSON endpoints the portal's own web client calls after login (for MeinVodafone,
   per public open-source downloaders: `api.vodafone.de/meinvodafone/v2/user/userInfo` → cable
   contracts → `…/customer/urn:vf-de:cable:can:<contract>/invoice` → `…/invoiceDocument/<id>` as
   base64). The bridge does not log in to the API itself: it reuses the `Authorization` and
   `x-api-key` headers the logged-in page sent to that host during the same browser run (in
   memory only, never logged or stored), and only for the paths in the recipe.
2. **dom**: the download controls on the documents page
   (`/meinvodafone/services/notifizierung/dokumente`), and the date, month, amount and invoice
   number read from the text around each one; plain links are fetched with the browser's cookies,
   anything else is clicked and the download taken.

The recipe was written **without visiting the live portal** (`"verified": false`, shown in
`GET /portals` as "unverified"). The tests run it against a fake portal built from the same
assumptions, so they prove the machinery, not the paths and selectors. Expect the first real run
to need an edit:

- When something does not fit, the app says which **step** failed (e.g. `login.username`,
  `invoices.open`, `invoices.download`) and the bridge logs `portal vodafone: step … failed
(TimeoutError)` and which strategy it used (`strategy api: 12 invoice(s)` or `strategy api
unavailable (401)`) – never page content, a user name, a password or a token. Report the step
  and what you saw in the window; if you edit the JSON yourself, bump `version`.
- Portals often end sessions after some days or when the browser closes; if you are asked to log
  in every time, "Angemeldet bleiben" may be named differently (the `remember` selectors).
- Portals may treat a headless browser as a bot. If fetching fails where the window works, set
  `"headless": false` under `portals.vodafone` in `bridge.json`: fetches then run in a visible
  window too.

### Portal aufzeichnen

When the bundled recipe does not find the invoices, record the way once (Integrationen →
Kundenportale → **Portal aufzeichnen**, after a login). The bridge opens its window on the portal's
start page (`baseUrl`); you click to your invoices and download one. **Aufzeichnung beenden**
shows the steps (e.g. `Link ‚Rechnungen‘`, `Button ‚herunterladen‘ (Download)`); **Als Rezept
speichern** keeps them, **Verwerfen** drops them. From then on every fetch replays the clicks,
without an LLM (`src/portals/recorder.js`, engine in `src/portals/recipe.js`):

- **What is recorded**: only real (trusted) clicks on `a`, `button` and `[role=button|tab|link|menuitem]`
  in the top frame. Each becomes one selector: `{ role, name }` by the accessible name, digits
  turned into `\d+` and anchored (`Rechnung vom 01.07.2026` → `^Rechnung vom \d+\.\d+\.\d+$`),
  else a stable attribute (`[automation-id]`, `[data-testid]`, …, an `#id` without digits). A
  control with neither (or whose name holds an e-mail address or an IBAN) is shown as not usable
  and left out. Pages appear as masked paths in the review only; the replay never opens a recorded
  URL.
- **What never is**: input values, keystrokes, anything in or at an input, textarea, select or
  contenteditable, and anything while a password field is on the page (login pages are only
  counted).
- **The downloaded invoice** is kept in memory when it is a PDF by its bytes (≤ 15 MB) and handed
  to the app when the recording is saved (`invoices` in the answer, then `GET …/invoice`), so the
  recording already yields a receipt; Playwright's download folder is temporary.
- **Other hosts**: clicks and pages on hosts other than the portal's site are recorded with their
  `host` (an invoice page on `invoice.stripe.com`, a PDF from `pay.stripe.com`). The review lists
  them and each one must be ticked before the recording can be saved; they become the recipe's
  `allowedHosts`. The replay follows a click that opens a new window, clicks a step with a `host`
  in the window on that host, aborts every other top-level navigation (`context.route`, only for
  recipes with `allowedHosts`) and refuses a download from any other host.
- **The result** is an override in `~/.config/belege/recipes/<portal>.json` (0600): `route` (the
  clicks before the download), `dom.downloadControls` (the control that downloaded, put before the
  bundled ones), `recorded { at, steps }`, `verified: false`, version `<bundled>+rec.<day>`. It is
  merged over the bundled recipe whenever the recipes are built (bridge start, and right after
  saving); one that does not pass is ignored and logged.
- **The replay**: with a `route`, `listInvoices` opens the start page (`paths.start`, else `baseUrl`) and clicks each target (failures are
  steps `route.open`, `route.1`, …), then lists by the recipe's strategies as before; the `dom`
  strategy also finds the recorded `{ role, name }` control. The API strategy, when it works,
  still comes first.
- **Sharing**: **Rezept exportieren** (`GET /portals/:id/recipe/export`) downloads the override as
  JSON, meant for a future open `@le-space/portal-recipes` package. Before it is saved (and when it
  is read) it is refused if any value holds an e-mail address, an IBAN or a run of five digits.

### Neues Portal aufzeichnen (a portal of your own)

For a vendor the bridge ships no recipe for (e.g. **Anthropic**, `https://claude.ai`): Integrationen
→ Kundenportale → **Neues Portal aufzeichnen** (name + start page), or from a payment's detail
("Beim Anbieter holen", prefilled with the counterparty) or from a receipt that came by mail and
links to the vendor ("Portal für <host> aufzeichnen", the link's **origin only** – a link may carry
a token). `POST /portals/new` (`src/portals/local.js`):

- **The id** is `local-` + a slug of the name (`Müller & Söhne` → `local-muller-sohne`), `-2`, `-3`
  when taken; bundled ids have no prefix, so they never collide. The name is one line of at most 60
  characters without an e-mail address, an IBAN or five digits; the start page must be `https://`,
  without user, password or port; its query and fragment are dropped, a path with five digits is
  refused.
- **The recipe** is a generic definition (baseUrl = the start page's origin, the start path is login
  and invoice page) with the recording merged over it. The window opens on the start page and you
  **log in by hand** – magic links, "Mit Google anmelden", one-time codes and bot checks are always
  yours; the bridge never automates or bypasses them. For a new portal a page also counts as a login
  page by its address (`…/login`, `…/signin`, `…/auth`, `accounts.…`, …) or a user-name or
  one-time-code field; nothing there is recorded, and every login page starts the route afresh (the
  replay begins logged in, so what came before the login is not part of it). Then click to one
  invoice (on another host, if that is where it is) and download it.
- **Saved**, it is `~/.config/belege/recipes/local-<slug>.json` (0600) with a `local` block
  (`name`, `baseUrl`, `start`), `allowedHosts`, `route`, `dom.downloadControls`, `recorded`. It is
  listed with `source: 'local'` (the app shows „eigenes Rezept, lokal“) and has Anmelden,
  Rechnungen holen, Portal aufzeichnen, Zugangsdaten, Rezept exportieren and **Portal entfernen**
  (`POST /portals/:id/remove`: recipe file, profile and credentials). A new portal discarded before
  it was ever saved is gone with its profile. `pnpm setup:portal local-<slug>` works too.
- **Logged in** means: the first recorded control (else the download control) shows on the start
  page. With stored credentials and a **password field** on screen, the bridge fills the first text
  or e-mail field before it and the password field and submits; without a password field (a magic
  link, SSO, a two-step form) the login stays yours ("Anmelden", `409 PORTAL_NEEDS_LOGIN` on fetch).
- **Invoices**: the route leads to one invoice (for a list of "Rechnung ansehen" links: the first,
  i.e. usually the newest), the recorded control downloads it; date, amount and number are read from
  the text around the control in German and English formats (`03.09.2026`, `September 3, 2026`,
  `1.039,99 €`, `$20.00`).
- In tests only (`portalLoopback`, `--test-mode`) the start page may be `http://127.0.0.1:<port>`;
  a local recipe with a loopback origin is ignored otherwise.

### What is stored, and the risks

- The **profile holds a live session**: anyone who can use your macOS account (or read
  `~/.config/belege/portals/`) can use your portal account without the password until the
  session ends. Keep FileVault on; **Abmelden** deletes the profile. The directories are 0700.
- The optional password is in the keychain and is only ever typed into the portal's login form by
  Playwright; it is not logged, not in any response and not sent anywhere else.
- Downloads are kept in the bridge's memory until the app has taken them; Playwright's own
  download folder is temporary. `state.json` holds times and counts only.
- **Terms of service**: a portal's terms may restrict automated access, even to your own account.
  The connector only does what you would do by hand (log in, open the invoice list, download
  PDFs), at your click, at human pace – but check the terms of your provider.

## Threat model

- **Other machines**: the bridge binds `127.0.0.1` only and refuses to start on anything else;
  Jameica should listen on loopback too (step 2).
- **Other websites in your browser**: CORS lets only the configured app origins read answers, the
  `Host` header must be `127.0.0.1`/`localhost` (no DNS rebinding), and without a token nothing
  answers but `/health`, `/pair` (which needs the code from the terminal) and a read share's own
  link, which is refused to any website.
- **A fake Jameica**: the certificate is pinned; every call checks it on its own connection before
  the keychain is asked, so a mismatch never sends the password.
- **Private accounts in the same Hibiscus**: filtered by IBAN suffix straight after `konto.find`;
  other accounts and their transactions are never requested or returned.
- **What leaves this machine**:
  - to the mail server: the IMAP login (from the keychain) and read-only commands over TLS, plus a MOVE of one mail to the Trash when a person asks for it
    (`tls: none` is refused for anything but a server on this machine);
  - with Ollama (the default) nothing: the text goes to 127.0.0.1. To a provider on the internet
    chosen on purpose (for example DeepSeek: servers in China): per "Auslesen", the redacted text layer of
    one PDF (up to 30 000 characters; a longer one as its start and its end, the middle left out, #975) or a mail's text excerpt, with the redacted subject, sender
    address and file name, and the API key. Never the file itself, never a mail that was not
    asked for. Redaction is pattern-based: a name not in the terms list, or an address in an
    unusual layout, can get through. The provider sees the vendor, amounts, invoice numbers.
- **Look-alike phishing and malicious PDFs**: mails whose sender did not pass DKIM/SPF are neither
  sent to the LLM (the bridge refuses) nor previewed in the app (pdf.js, with eval off) until you
  confirm them. Of an attachment the bridge hands out only PDFs, images and e-invoices (XML), by
  their bytes; a whole mail only when it was sent to the accounting address.
- **A node or API address the app names** (an own wallet's endpoints, an Aleph API, the Filecoin
  Pay sources): `https` on the public internet only. An address or a name that means this machine,
  a private or link-local network is refused as it is written, and a name is resolved right before
  the request and refused when any of its addresses is such a one; no redirect is followed,
  and an answer is read up to 32 MiB.
- **Customer portals**: the browser talks to the portal's own site only (a base URL in
  `bridge.json` is honoured for loopback test servers alone); a download is accepted only as a PDF
  by its bytes. The browser profile with the live session is the new asset here, see
  [Kundenportale](#kundenportale).
- **The bridge as a peer** (its node, #573): a peer that proves the bridge's key and is on the
  books' device list reaches the bridge over a stream; everybody else is told identify and the
  relay protocols only. The bridge holds a key of its own for that (keychain, `bridge-auth`), not
  the books' device key: a stolen bridge can pass as this bridge toward the books' devices, which
  then call it and get its answers, but it reaches none of their protocols and cannot pass as a
  device. "Kopplung lösen" moves the books to the next generation of the key, so a copy of the old
  one opens nothing. Pairing by invitation is as strong as the console the invitation is printed
  on, like the pairing code.
- **Not covered**: other processes running as your user can read the config and ask the keychain
  (macOS may prompt), and can use a portal session from its profile; a stolen app token works
  until you remove its hash from `bridge.json`.

## Development

```bash
pnpm test:bridge            # node:test: a fake HTTPS Hibiscus, a fake IMAP server (hoodiecrow)
                            # with a synthetic mailbox, a fake OpenAI-compatible API, and a fake
                            # Kundenportal driven by a real headless Chromium
pnpm --filter @belege/bridge exec playwright install chromium   # once, for the portal tests
pnpm --filter @belege/bridge lint
```

`--test-mode` (used by the app's E2E suite) takes the secrets from these variables instead of the
keychain, never opens a portal window (headless only), and refuses the real config file:

- `BELEGE_BRIDGE_TEST_PASSWORD`: the Jameica master password for Hibiscus.
- `BELEGE_BRIDGE_TEST_IMAP_PASSWORD`: the mailbox's password.
- `BELEGE_BRIDGE_TEST_LLM_KEY`: the language model's API key.
- `BELEGE_BRIDGE_TEST_PORTAL_PASSWORD`: a customer portal's password.
- `BELEGE_BRIDGE_TEST_PORTAL_DIALOG`: what the portal password dialog answers; without it the
  dialog is cancelled.
- `BELEGE_BRIDGE_TEST_KRAKEN_KEY`: the Kraken key, as the keychain's JSON.
- `BELEGE_BRIDGE_TEST_PAPERLESS_TOKEN`: the Paperless API token.
- `BELEGE_BRIDGE_TEST_ENABLEBANKING_KEY`: the key to the sealed Enable Banking file.
- `BELEGE_BRIDGE_TEST_COINGECKO_KEY`: the CoinGecko key.
- `BELEGE_BRIDGE_TEST_BITCOIN_KEY`: the Bitcoin wallet's extended public key, as the keychain's
  JSON.
- `BELEGE_BRIDGE_TEST_ALCHEMY_KEY`: the Alchemy key; refused without
  `BELEGE_BRIDGE_TEST_ALCHEMY_URL`.
- `BELEGE_BRIDGE_TEST_ALCHEMY_URL`: the fake Alchemy (`http://127.0.0.1:<port>`), the only place
  the Alchemy key is sent.
- `BELEGE_BRIDGE_TEST_BLOCKSCOUT_KEY`: the Blockscout key; refused without
  `BELEGE_BRIDGE_TEST_FILECOINPAY_URL`.
- `BELEGE_BRIDGE_TEST_FILECOINPAY_URL`: the fake Blockscout for the Filecoin Pay statement
  (`http://127.0.0.1:<port>`), the only place the Blockscout key is sent.
- `BELEGE_BRIDGE_TEST_ALEPH_BACKUP_KEY`: the bridge's Aleph backup key.
- `BELEGE_BRIDGE_TEST_ALEPH_URL`: the fake Aleph the backup is uploaded to
  (`http://127.0.0.1:<port>`).
- `BELEGE_BRIDGE_TEST_FIXED_RATES`: exchange rates as JSON (EUR per unit by symbol, or
  `{ rate, source, at }`) instead of asking a rate source.
- `BELEGE_BRIDGE_TEST_LEGACY_ROUTES=1`: the bridge's own tests may still call over HTTP the
  commands that go over the bridge's node now; only together with `--test-mode`.

No test talks to a real mail server, Hibiscus, LLM, portal, chain node or Alchemy
(`test/support/fake-alchemy.js` is as strict as Alchemy about methods, parameter types and error
shapes).
