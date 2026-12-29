// Which of its addresses a device tells the others.
//
// A device is reachable through its place at a relay, and libp2p builds one
// address of its own from every address the relay announces – and once more
// for WebRTC. A Le Space relay announces a dozen (its name, its IPv4 and IPv6
// address, each for TCP, WebSocket, QUIC and the names of its certificate),
// so a device with a place at two relays told every peer 48 addresses of
// itself. identify sends them twice (the list, and the signed record), and
// reads at most 8 KiB: the answer of such a device was thrown away by the
// device that asked. Neither learned where the other listens, no direct
// connection was dialled, and nothing synced – with a relay light that was
// green and a device shown as connected.
//
// A device needs to tell only what another device can dial: the relay's
// address the books are configured with (a secure WebSocket, the one this
// device dialled itself). The relay's other addresses lead to the same relay.

/** The address without its own `/p2p/<this device>` at the end. @param {string} addr */
const withoutSelf = (addr) => addr.replace(/(\/p2p-circuit(?:\/webrtc)?)\/p2p\/[^/]+$/, '$1');

/**
 * Of a device's addresses, the ones it announces: its place at each relay as
 * reached through the relay's configured address, and whatever is no place at
 * a relay. When a relay announces none of its addresses as configured, all of
 * its places stay – better many addresses than none.
 *
 * @template {{ toString(): string }} A
 * @param {A[]} addrs what libp2p would announce
 * @param {string[]} relays the relays' addresses, as the node was given them
 * @returns {A[]}
 */
export function announcedAddrs(addrs, relays) {
	const viaRelay = (/** @type {A} */ addr) => String(addr).includes('/p2p-circuit');
	const asConfigured = (/** @type {A} */ addr) => {
		const place = withoutSelf(String(addr));
		return relays.some(
			(relay) => place === `${relay}/p2p-circuit` || place === `${relay}/p2p-circuit/webrtc`
		);
	};
	/** The relay an address is a place at (its peer id). @param {A} addr */
	const relayOf = (addr) => /\/p2p\/([^/]+)\/p2p-circuit/.exec(String(addr))?.[1] ?? '';
	const kept = new Set(addrs.filter(asConfigured).map(relayOf));
	return addrs.filter((addr) => !viaRelay(addr) || asConfigured(addr) || !kept.has(relayOf(addr)));
}
