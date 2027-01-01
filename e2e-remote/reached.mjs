// How far the two devices got, read from what each page showed when the run
// failed: a place at a relay, a connection (through the relay or direct), and
// which collections exchanged entries in which direction. So a red run says
// where it stopped, not only that a payment did not arrive.

/**
 * @typedef {{ peerId: string | null, state: string, last: string }} Seen
 * @typedef {{
 *   network?: { lights?: { kind: string | null, state: string | null }[] } | string,
 *   devices?: { self: string | null, devices: Seen[], syncLog: { in: number, out: number, collections?: { in: Record<string, number>, out: Record<string, number> } } } | string
 * }} Side what `BelegeAgent.diagnostics()` returns for one page
 */

/** @param {Side | string | undefined} side */
const place = (side) =>
  typeof side === "object" && typeof side.network === "object"
    ? (side.network.lights ?? []).some(
        (l) => l.kind === "public" && l.state === "up",
      )
    : null;

/** @param {Side | string | undefined} side @param {string | null} other the other device's peer id */
function link(side, other) {
  if (typeof side !== "object" || typeof side.devices !== "object")
    return "unknown";
  const seen = side.devices.devices.find((d) => d.peerId && d.peerId === other);
  if (!seen) return "not listed";
  // The page is German: "verbunden · direkt", "verbunden · über den Relay".
  if (!/^verbunden/.test(seen.state)) return "not connected";
  return /direkt/.test(seen.state) ? "direct" : "relay only";
}

/** @param {Record<string, number> | undefined} by */
const named = (by) =>
  Object.entries(by ?? {})
    .map(([name, n]) => `${name} ${n}`)
    .join(", ");

/** @param {Side | string | undefined} side */
function entries(side) {
  if (typeof side !== "object" || typeof side.devices !== "object")
    return "unknown";
  const log = side.devices.syncLog;
  const got = named(log.collections?.in);
  const sent = named(log.collections?.out);
  return `received ${log.in}${got ? ` (${got})` : ""}, wrote ${log.out}${sent ? ` (${sent})` : ""}`;
}

/** @param {Side | string | undefined} side */
const self = (side) =>
  typeof side === "object" && typeof side.devices === "object"
    ? side.devices.self
    : null;

/** @param {Side | string | undefined} side */
const received = (side) =>
  typeof side === "object" && typeof side.devices === "object"
    ? side.devices.syncLog.in
    : 0;

/**
 * @param {{ owner?: Side | string, bookkeeping?: Side | string } | undefined} diagnostics
 * @returns {{ reached: 'unknown' | 'no relay' | 'no connection' | 'relay only' | 'direct, nothing exchanged' | 'entries exchanged', lines: string[] }}
 */
export function reached(diagnostics) {
  const owner = diagnostics?.owner;
  const keeper = diagnostics?.bookkeeping;
  const places = [place(owner), place(keeper)];
  const links = [link(owner, self(keeper)), link(keeper, self(owner))];
  const yes = (/** @type {boolean | null} */ v) =>
    v === null ? "unknown" : v ? "yes" : "no";
  const lines = [
    `place at a public relay: owner ${yes(places[0])}, bookkeeping ${yes(places[1])}`,
    `connection: owner sees bookkeeping ${links[0]}; bookkeeping sees owner ${links[1]}`,
    `entries: owner ${entries(owner)}; bookkeeping ${entries(keeper)}`,
  ];
  /** @type {ReturnType<typeof reached>['reached']} */
  let stage = "unknown";
  if (received(owner) + received(keeper) > 0) stage = "entries exchanged";
  else if (links.includes("direct")) stage = "direct, nothing exchanged";
  else if (links.includes("relay only")) stage = "relay only";
  else if (places.includes(false)) stage = "no relay";
  else if (links.every((l) => l !== "unknown")) stage = "no connection";
  return { reached: stage, lines };
}

/** What each stage means for who reads the red run. */
export const MEANING = {
  unknown: "the pages could not be read",
  "no relay": "a device has no place at a public relay: nobody can reach it",
  "no connection":
    "both have a place at a relay, but neither is connected to the other",
  "relay only":
    "connected through the relay, never directly, and nothing arrived: entries should come through the relay too, only receipt files need the direct (WebRTC) connection",
  "direct, nothing exchanged":
    "connected directly, and still no entry arrived: the heads exchange did not run or was refused",
  "entries exchanged": "entries arrived, but not the one waited for",
};
