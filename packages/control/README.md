# @le-space/control

Proof that someone controls a blockchain account, for Le Space's tools: the [Eigenbeleg](https://github.com/Le-Space/eigenbeleg-agent) API prints it on an account statement ([eigenbeleg-agent#145](https://github.com/Le-Space/eigenbeleg-agent/issues/145)), and the same check is planned before an invoice is fetched again ([eigenbeleg-agent#124](https://github.com/Le-Space/eigenbeleg-agent/issues/124)). Browser and Node; `fetch` and the endpoints handed in.

Chain data is public: anyone can name any account. A signature over a fresh challenge by the account's key shows that the signer controls that key at that moment. It shows no more: not who owns the account in law, and nothing about the time before or after.

## The challenge

`issueChallenge({ secret, domain, purpose, fields, now?, ttl? })` gives plain lines a wallet shows in its signing window:

```
api.example.com asks you to sign this message to show that you control the account below.
Signing costs nothing, moves no funds and authorises no payment.

Purpose: Kontoauszug (account statement)
Account: wolkenfabrik.near
Chain: near (mainnet)
Period: 2026-10-01 to 2026-12-31
Account holder: Wolkenfabrik Hosting GmbH
Issued at: 2026-12-22T10:00:00.000Z
Expires at: 2026-12-22T10:10:00.000Z
Nonce: 3f1c…(64 hex digits)
```

- **Bound to one request:** the fields are the request's facts; the issuer compares them with the request it gets. The challenge holds `CHALLENGE_TTL` (600 s) unless `ttl` says otherwise, at most an hour.
- **Nothing stored:** the nonce is 16 random bytes and 16 bytes of an HMAC-SHA256, under the issuer's `secret`, over them and every line above. `checkChallenge({ secret, domain, text, now? })` reads a challenge back and refuses one that was changed, issued under another secret or for another domain (`challenge-invalid`) or is past its expiry (`challenge-expired`). `newSecret()` gives 32 random bytes; kept in memory, a restart voids the open challenges.
- **Once, where it matters:** `createNonceGuard()` remembers used nonces until they expire, in memory, for a proof that must work once (a new retrieval key in #124). A statement's challenge can be signed again within its ten minutes for the same statement: that proves nothing new.
- **Plain ASCII:** wallets disagree on anything else. NEAR's JavaScript Borsh writes a character outside ASCII as one truncated byte where NEP-413 means UTF-8, and Hedera's prefix counts UTF-16 code units, not bytes. A name goes in through `toAscii` (_Müller & Söhne_ → _Mueller & Soehne_); compare a request's value through it too.
- `challengeHash(text)`: its SHA-256, the name a document gives it.

## The signature, per chain family

`verifyControl({ chain, network, account, message, signature, publicKey?, nonce?, recipient?, fetch?, endpoints? })` checks a signature of `message` (the challenge's text, as signed) by the key that controls `account`, and answers `{ method, account, publicKey }`. `CHAIN_FAMILIES` maps Le Space's chain ids to a family; each family's check is exported on its own as well.

| Family    | Chains         | Standard                                                           | What is checked                                                                                                                                                                                                                                                                |
| --------- | -------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `evm`     | ethereum, base | EIP-191 `personal_sign` (`verifyEip191`)                           | The address recovered from the 65-byte signature is the account. A contract account (smart-contract wallet, ERC-1271) is not checked.                                                                                                                                          |
| `near`    | near           | NEP-413 `signMessage` (`verifyNep413`)                             | The ed25519 signature over the NEP-413 payload (the challenge's nonce as its 32 bytes, `recipient` as the wallet was given it), and that the key is a **full-access** key of the account (`view_access_key` on the RPC; a function-call key shows no control).                 |
| `hedera`  | hedera         | Hedera signed message `hedera_signMessage` (`verifyHederaMessage`) | The account's key from the Mirror Node, a single ED25519 or ECDSA (secp256k1) key; the signature over `"\x19Hedera Signed Message:\n" + length + message` (ECDSA: over its keccak256), as 64 bytes or the wallet's `signatureMap`. A key list or threshold key is not checked. |
| `bitcoin` | bitcoin        | BIP-322 simple, BIP-137 (`verifyBitcoinMessage`)                   | BIP-322 for P2WPKH and Taproot key paths (with or without the `smp` prefix); BIP-137 (Bitcoin Core, Electrum, hardware wallets) for P2PKH, P2SH-P2WPKH and P2WPKH. Multisig and other scripts are not checked. An xpub has no single key: not checked.                         |

The RPC and the Mirror Node asked by default are the ones `@le-space/chains` reads from (`NEAR_RPC`, `HEDERA_MIRROR`), so a tool that reads those chains contacts no new host; `endpoints: { rpc, mirror }` instead.

Every refusal is a `ControlError` with a `code`: `challenge-invalid`, `challenge-expired`, `signature-invalid`, `key-not-of-account`, `key-unsupported`, `address-unsupported`, `lookup-failed` (the chain's public data could not be read: not a refusal of the proof, try again).

```js
import {
	checkChallenge,
	issueChallenge,
	newSecret,
	toAscii,
	verifyControl
} from '@le-space/control';

const secret = newSecret();
const c = issueChallenge({
	secret,
	domain: 'api.example.com',
	purpose: 'Kontoauszug (account statement)',
	fields: [
		['Account', account],
		['Account holder', toAscii(holder)]
	]
});
// … the holder signs c.text in their wallet …
const back = checkChallenge({ secret, domain: 'api.example.com', text });
if (back.fields.Account !== account) throw new Error('another account');
const shown = await verifyControl({
	chain: 'near',
	account,
	message: text,
	signature,
	publicKey,
	nonce: back.nonce,
	recipient: 'api.example.com',
	fetch
});
```

```bash
pnpm --filter @le-space/control test   # Node, and the same scenario in Chromium
```

The tests sign with made-up keys, check BIP-322's published test vectors, and fake the RPC and the Mirror Node; nothing goes to the network. The signatures were also checked once against ethers (EIP-191), `@near-js/signers` (NEP-413) and the Hiero SDK (Hedera, ED25519 and ECDSA).
