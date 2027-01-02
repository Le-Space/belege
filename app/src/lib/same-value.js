// Whether two values are the same, whatever the order of their keys.
//
// The store hands a record back with its keys in the codec's order (dag-cbor
// sorts them), not in the order they were written. So a value read from the
// books and the same value built anew differ as plain `JSON.stringify` text –
// and code that writes "only what changed" then writes on every run. With two
// devices that is a loop: each one's write makes the other run again.

/** @param {unknown} value its JSON with every object's keys sorted */
export function canonicalJson(value) {
	return JSON.stringify(value, (_key, v) =>
		v && typeof v === 'object' && !Array.isArray(v)
			? Object.fromEntries(
					Object.keys(v)
						.sort()
						.map((k) => [k, v[k]])
				)
			: v
	);
}

/**
 * The same value, whatever the order of the keys; a missing one equals null.
 *
 * @param {unknown} a
 * @param {unknown} b
 */
export const sameValue = (a, b) => canonicalJson(a ?? null) === canonicalJson(b ?? null);
