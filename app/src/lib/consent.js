import { writable } from 'svelte/store';

/**
 * Whether the consent screen has been read, and whether it is on screen.
 *
 * The screen opens by itself until somebody presses "Verstanden", and stays
 * reachable afterwards from the footer and from the header's "Nur dieses
 * Gerät". What is remembered is a flag with a version, nothing else: when what
 * the screen says changes in a way people must read again, bump
 * `CONSENT_VERSION` and it opens once more.
 *
 * The order follows Le-Space/simple-todo apps/escrow01: first what the app
 * does with your data, then the identity. There the passkey choice sits inside
 * the dialog; here onboarding stays its own screen behind it, because its
 * buttons call WebAuthn directly from their own click.
 */
export const CONSENT_STORAGE_KEY = 'belege.consent';
// 2: receipts from the mailbox, and DeepSeek reading them (phase 1, step 3).
// 3: customer portals (Vodafone) through a browser the bridge starts.
// 4: where AI is used.
// 5: own wallets: the bridge asks public blockchain nodes about their addresses.
// 6: Bitcoin: every derived address is asked of an Esplora API from one IP.
// 7: own EVM wallets may be read through Alchemy, with the person's own key.
// 8: the invoicing app over UCEP: a relay sees the IP, once paired.
// 9: own devices may sync the books over a relay, once switched on.
// 10: an Akash wallet's older history is read from the Akash Console indexer.
// 11: own Ethereum addresses may be asked at Aleph for credits (issue #113).
// 12: a desktop may serve its bridge to own devices over UCEP (issue #142).
// 13: the relays are looked up on Aleph, and only the Le-Space wallets count;
//     what a relay, Aleph and the STUN servers see, said in one place.
// 14: own devices prove the passkey before they get the books; everything a
//     paired invoicing app is sent for an Eigenbeleg, listed.
// 15: Belege reads the paired invoicing app's issued invoices and tells it
//     which were paid, when and how much (issue #8).
// 16: a token CoinGecko does not price may be priced by its Uniswap pool at
//     the booking's block, asked of Alchemy (issue #163).
// 17: what a relay sees, said in full; no longer the databases' addresses, the
//     browser's user agent or – since the two lists of quiet-identify.js – the
//     protocols the node speaks with own devices (#209). That later change told
//     a relay less, so the version stayed.
// 18: what is blacked out before text goes to the language model, and that it
//     limits what leaves rather than making a text anonymous (#226).
// 19: Enable Banking is no longer planned: once set up, the bridge links banks
//     through the own application (#224, step 2).
// 20: the backup on Aleph Cloud: the browser uploads the sealed file to Aleph's
//     IPFS host itself, the bridge signs the order to keep it (#77).
// 21: restoring fetches the sealed backup from Aleph's gateway (#77).
// 22: the browser signs the order to keep a backup itself, once the bridge's
//     account allows its own key, and asks Aleph's API for the account's
//     grants, credits and backups (#77).
// 23: the bridge fetches documents from the person's own Paperless-ngx, on this
//     machine or over https, with a token from the keychain (#318).
// 24: who offers Belege and on what terms – free, no warranty, liability for
//     intent and gross negligence only, the books are the user's to keep; the
//     imprint and privacy policy of Le Space UG linked.
// 25: the language model may be LibertAI's confidential inference: an attested
//     enclave on Aleph Cloud, what it proves and what LibertAI still sees (#416).
// 26: new files in the shared folder are read with the model too, but only
//     while "gleich auslesen" is on (#475).
// 27: text goes unredacted into LibertAI's attested enclave, unless setup:llm
//     is told to black it out (#416).
// 30: recovery words – losing every passkey loses the books only without
//     them; opening with them makes a new passkey, two prompts (#406).
// 31: Le Space relays are trusted by the Aleph account that runs them, checked
//     against the instance on Aleph, not only by a fixed wallet.
// 32: the bridge as a peer – paired by invitation, it connects to the books'
//     relays itself, with a key of its own; what the relay sees (#576).
// 33: members (#6): what a member gets and never gets, that they write under
//     their own name, that what they saw cannot be taken back; the member
//     vault in this browser and on Aleph.
// 34: taking a member out (#614): what it stops at once, and what only new
//     keys stop.
// 35: new keys for the books (#627): a new root, the books moved into new
//     databases, the new vault left in the old books for other devices.
// 36: a backup made before new keys restores into today's books (#628).
// 37: Le Space Credits (#593): a balance at credits.le-space.de, signed by the
//     books' Aleph key, topped up through Stripe on the service's own page.
// 38: a backup made before new keys counts only with the old books' signature,
//     and adds only what the books do not have (#628).
// 39: only known devices get in, in every mode; an unknown one is let in by
//     the person (audit of C1).
// 40: two roles for members (#641): one who writes along (backups, the
//     bridge only if ticked) and one who reads along (no write, no backup,
//     no bridge).
// 41: the reading names the countries of a trip's places and a flight's
//     airport codes (#693).
// 42: the hosted bridge (#585): Aleph's API and IPFS, AMD's key service, the
//     relay's /attest and the VM at 2n6.me, attested before it gets a secret.
// 43: the hosted bridge on Phala through NEAR (#696): a NEAR RPC and Le
//     Space's launcher, the secrets sealed to the VM the contract attested.
// 44: the hosted bridge started and stopped from the app (#587): Aleph's node
//     list, the INSTANCE, port forward and FORGET signed by the books' key,
//     and the node chosen.
// 45: what a hosted bridge starts with besides its pairing (#728): the
//     accounts and settings kept for it, sealed in the books, handed only
//     to the attested VM; taken over from the bridge on a computer.
// 46: "Reise prüfen" (#693 d): a trip unredacted to the model, only one on
//     this computer or in the attested enclave.
// 47: a hosted bridge may use a language model, only in LibertAI's attested
//     enclave (#754): its key and pin among the settings kept for it, and
//     LibertAI sees the VM's address instead of this Mac's.
// 48: a hosted bridge on Aleph may be paid by Le Space from the books' plan
//     (#587): its sub-account for these books pays, the books' key is its
//     delegate, and the browser asks credits.le-space.de for that.
// 49: the hosted bridge card lists the VMs the books' Aleph key started
//     (#587): Aleph's API is asked for that key's INSTANCEs.
// 50: the hosted bridge asks api.aleph.im when api2.aleph.im does not answer,
//     and keeps Aleph's public SEV-SNP runtime in this browser's cache (#587).
// 51: receipt files go to every own device in the background, not only when
//     one is opened: each device fetches the sealed blocks it lacks over
//     Bitswap from the own devices connected directly (never via a relay).
// 52: with device sync off, a node of its own reaches the bridge's node on this
//     computer over a WebSocket on 127.0.0.1 and pairs it by its invitation
//     (#580); the bridge reaches the devices' Bitswap for its big answers, on
//     a protocol of its own (#578), which the text now says.
// 53: the bridge's functions are no longer served over HTTP (#580); the node
//     on this computer pairs a bridge's node only if these books never paired
//     it, and dials nothing while the network is paused.
// 54: the hosted bridge may build the books' own image (#777): a V-PROGRAM for
//     an attested build service and its FORGET to Aleph's API, the image's
//     passphrase to that service through Le Space's relays after its
//     attestation, the sealed image back, and a STORE of it, paid by the
//     books' key.
// 55: what Le Space and Stripe keep is said instead of "nothing with us": the
//     Credits ledger under the books' Aleph address, Stripe's customer with
//     that address, the purchase notices, the hosted bridge's VM; the privacy
//     policy is the one at credits.le-space.de.
// 56: the language model is Ollama on this computer by default, no longer
//     DeepSeek; a provider on the internet (DeepSeek – China, …) only by
//     choice, and a bridge that still has the old default asks once.
// 57: an own NEAR account is read through NearBlocks (api.nearblocks.io) and
//     an archival RPC of FastNEAR (archival-rpc.mainnet.fastnear.com); both
//     see the account id and the IP address.
// 58: Filecoin Pay: a Filecoin wallet's balance in the payment contract is
//     read from the makers' index at Goldsky (api.goldsky.com) and from
//     Blockscout (filecoin.blockscout.com, or api.blockscout.com with the
//     person's own key); each sees the address and the IP address.
// 59: the corrections of the security audit (docs/security-audit.md, area 11;
//     #900), in one go: what localStorage and sessionStorage hold, and that
//     keys are never stored unsealed; the mailbox – the search over the whole
//     mailbox and the one move to the trash; a model on this computer is
//     redacted for until setup:llm is told it runs here; "Konto vorschlagen"
//     as a seventh use of the model; the hosts of a restore over IPFS
//     (cid.contact, delegated-ipfs.dev) and of "Wer hält es?" (ipwho.is), the
//     nodes the wallet cards suggest, AMD's revocation list; the readable copy
//     of the own network's relay address; what the invoicing link's node
//     tells a relay.
// 60: a device with a passkey of its own gets the books too, by QR, once a
//     device with the books allowed it – the one exchange before the device
//     proof; the vault's record syncs with the books (#962).
// 61: in "Ohne Relay, per QR" the node also has a WebSocket, which reaches only
//     the own bridge's node on this computer (127.0.0.1 or ::1), so the bridge
//     serves the own devices without the internet too (#961).
// 62: Le Space Credits also receives cancellations ("Verträge hier kündigen")
//     and withdrawals ("Vertrag widerrufen") from the app, and uses the e-mail
//     Stripe has to confirm them too, not only a purchase.
// 63: the books' vault on Aleph is offered with a single passkey too, asked
//     once after the first backup (#1049); the sealed pointer to the paying
//     account beside it at the root's address is named.
// 64: "Nutzung und Haftung" says that Belege is not a cloud app and Le Space
//     can restore nothing, that nobody but the person keeps passkeys and
//     recovery words, and that the DATEV export is still in development;
//     "Verstanden" needs "gelesen" ticked, and the acceptance is also kept in
//     the books' sealed settings (#1053).
// 65: an own Solana wallet is read through Solana's public RPC node
//     (api.mainnet-beta.solana.com) or, with a key in the bridge's keychain
//     (pnpm setup:helius), through Helius (mainnet.helius-rpc.com); both see
//     the address and the IP address, and the addresses of its token accounts.
// 66: the invoicing app at rechnung.le-space.de may use the passkeys of
//     belege.le-space.de (WebAuthn related origins, #1100), with keys of its
//     own; what it serves is then trusted with that passkey too.
// 67: an own Hedera account is read through the network's public Mirror Node
//     (mainnet.mirrornode.hedera.com), which sees the account id (or its EVM
//     address) and the IP address; the testnet's (testnet.mirrornode.hedera.com)
//     is not asked (#1088).
// 68: the invoicing app may be asked for an invoice afterwards (#1179): the
//     paying side's name as typed, the line text, amount, day and way of
//     payment, for crypto chain, quantity, rate and hash, and the booking's id.
// 69: a Bitcoin wallet's account key may be entered in the app (#1203): it is
//     kept in the owner's sealed settings and goes to the bridge with every
//     sync; several wallets are read from one IP address, so the operator of
//     the node may link them.
// 70: the Akash indexer also sees around which time the bridge looks for the
//     missing arrival of a swap from another chain, and the transactions it
//     asks for by hash; the same host as before.
export const CONSENT_VERSION = '70';

/** @typedef {Pick<Storage, 'getItem' | 'setItem'>} FlagStorage */

/** @returns {FlagStorage | null} */
function browserStorage() {
	try {
		return typeof localStorage === 'undefined' ? null : localStorage;
	} catch {
		return null;
	}
}

/**
 * @param {{ storage?: () => FlagStorage | null, key?: string, version?: string }} [options]
 */
export function createConsent({
	storage = browserStorage,
	key = CONSENT_STORAGE_KEY,
	version = CONSENT_VERSION
} = {}) {
	function read() {
		try {
			return storage()?.getItem(key) === version;
		} catch {
			// Unreadable storage: show it. Read twice beats never read.
			return false;
		}
	}

	const accepted = writable(read());
	const open = writable(!read());
	/** @type {import('svelte/store').Writable<'network' | null>} the section to unfold on opening */
	const section = writable(/** @type {'network' | null} */ (null));

	return {
		accepted: { subscribe: accepted.subscribe },
		open: { subscribe: open.subscribe },
		section: { subscribe: section.subscribe },
		/** "Verstanden": remember it, and close. */
		accept() {
			try {
				storage()?.setItem(key, version);
			} catch {
				// Blocked or full: accepted for this page load, asked again next time.
			}
			accepted.set(true);
			open.set(false);
		},
		/**
		 * From the footer or the header, after it was accepted. `network` unfolds
		 * that section, where own devices are switched on.
		 *
		 * @param {'network'} [at]
		 */
		reopen(at) {
			section.set(at ?? null);
			open.set(true);
		},
		/** Close without a decision; only once it has been accepted. */
		close() {
			if (read() || current(accepted)) open.set(false);
		}
	};
}

/**
 * @template T
 * @param {{ subscribe: (run: (value: T) => void) => () => void }} store
 * @returns {T}
 */
function current(store) {
	/** @type {T} */
	let value = /** @type {T} */ (undefined);
	store.subscribe((v) => (value = v))();
	return value;
}

export const consent = createConsent();
