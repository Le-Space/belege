// SPDX-License-Identifier: AGPL-3.0-or-later
// For tests, here and in the tools that use this package: a chain and a Lightning node in memory. No
// network, no money; keys, addresses and amounts are made up.
export { fakeChain, fakeHeader, fakeKey } from './fake-electrum.js';
export { TEST_KEY, encodeInvoice, fakeReceiver, publicKeyOf } from './fake-receiver.js';
