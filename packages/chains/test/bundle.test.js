// SPDX-License-Identifier: AGPL-3.0-or-later
// What a browser app ships when it imports one module: Aleph's statement
// needs an EVM address's checksum, not the EVM reader, Alchemy or every
// chain's data. Not shaken: the modules it pulls in, whole, as a dev server
// or a bundler that cannot drop unused code loads them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bundleForBrowser } from '@le-space/browser-test';

test('@le-space/chains/aleph bundles for a browser without Alchemy or the registry', async () => {
	const code = await bundleForBrowser([import.meta.resolve('@le-space/chains/aleph')], {
		treeshake: false
	});
	assert.match(code, /credit_history/);
	assert.doesNotMatch(code, /alchemy\.com/i);
	assert.doesNotMatch(code, /blockscout/i);
});

test('@le-space/chains/evm-address is keccak and bytes only', async () => {
	const code = await bundleForBrowser([import.meta.resolve('@le-space/chains/evm-address')], {
		treeshake: false
	});
	assert.match(code, /function toChecksumAddress/);
	assert.doesNotMatch(code, /alchemy\.com|blockscout|filfox/i);
});

test('@le-space/chains/filecoin-chain carries Filecoin only', async () => {
	const code = await bundleForBrowser([import.meta.resolve('@le-space/chains/filecoin-chain')], {
		treeshake: false
	});
	assert.match(code, /filfox\.info/);
	assert.doesNotMatch(code, /blockscout|mempool\.space|xmrchain/i);
});

// The readers take their chain as an argument; only registry.js (every
// chain, Monero's explorer among them) and wallets.js need the whole table.
for (const reader of ['evm', 'bitcoin', 'filecoin', 'cosmos', 'near', 'evm-contracts']) {
	test(`@le-space/chains/${reader} does not bundle the registry`, async () => {
		const code = await bundleForBrowser([import.meta.resolve(`@le-space/chains/${reader}`)], {
			treeshake: false
		});
		assert.doesNotMatch(code, /xmrchain/);
	});
}

test('@le-space/chains/doichain bundles for a browser without the registry or a price feed', async () => {
	const code = await bundleForBrowser([import.meta.resolve('@le-space/chains/doichain')], {
		treeshake: false
	});
	assert.match(code, /blockchain\.scripthash\.get_history/);
	assert.match(code, /doi\.works/);
	assert.doesNotMatch(code, /alchemy\.com|blockscout|filfox|xmrchain|coingecko|coinpaprika/i);
});

test('@le-space/chains/bitcoin-address bundles for a browser without the registry, Doichain or a price feed', async () => {
	const code = await bundleForBrowser([import.meta.resolve('@le-space/chains/bitcoin-address')], {
		treeshake: false
	});
	assert.match(code, /mempool\.space\/api/);
	assert.doesNotMatch(
		code,
		/doi\.works|alchemy\.com|blockscout|filfox|xmrchain|coingecko|coinpaprika/i
	);
});

test('@le-space/chains/hedera bundles for a browser without the registry or a price feed', async () => {
	const code = await bundleForBrowser([import.meta.resolve('@le-space/chains/hedera')], {
		treeshake: false
	});
	assert.match(code, /mirrornode\.hedera\.com/);
	assert.match(code, /hashscan\.io/);
	assert.doesNotMatch(code, /alchemy\.com|blockscout|filfox|xmrchain|coingecko|mempool\.space/i);
});

test('@le-space/chains/solana bundles for a browser without the registry or a price feed', async () => {
	const code = await bundleForBrowser([import.meta.resolve('@le-space/chains/solana')], {
		treeshake: false
	});
	assert.match(code, /api\.mainnet-beta\.solana\.com/);
	assert.match(code, /explorer\.solana\.com/);
	assert.doesNotMatch(
		code,
		/alchemy\.com|blockscout|filfox|xmrchain|coingecko|mempool\.space|mirrornode/i
	);
});

test('@le-space/chains/nyx bundles for a browser without the registry or a price feed', async () => {
	const code = await bundleForBrowser([import.meta.resolve('@le-space/chains/nyx')], {
		treeshake: false
	});
	assert.match(code, /rpc\.nymtech\.net/);
	assert.match(code, /rpc\.nyx\.nodes\.guru/);
	assert.doesNotMatch(
		code,
		/alchemy\.com|blockscout|filfox|xmrchain|coingecko|mempool\.space|mirrornode/i
	);
});
