// node --test e2e-remote/reached.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { reached } from "./reached.mjs";

const A = "12D3KooWA" + "a".repeat(43);
const B = "12D3KooWB" + "b".repeat(43);
const up = { lights: [{ kind: "public", state: "up" }] };

/** @param {string} self @param {{ peerId: string, state: string }[]} devices @param {number} got */
const page = (self, devices, got = 0, network = up) => ({
  network,
  devices: {
    self,
    devices: devices.map((d) => ({ ...d, last: "" })),
    syncLog: {
      in: got,
      out: 7,
      collections: {
        in: got ? { Zahlungen: got } : {},
        out: { Einstellungen: 7 },
      },
    },
  },
});

test("connected through the relay only, the other side lists nobody", () => {
  const r = reached({
    owner: page(A, [{ peerId: B, state: "verbunden · über den Relay" }]),
    bookkeeping: page(B, []),
  });
  assert.equal(r.reached, "relay only");
  assert.match(
    r.lines[1],
    /owner sees bookkeeping relay only; bookkeeping sees owner not listed/,
  );
  assert.match(r.lines[2], /owner received 0, wrote 7 \(Einstellungen 7\)/);
});

test("a direct connection that brought nothing", () => {
  const r = reached({
    owner: page(A, [{ peerId: B, state: "verbunden · direkt" }]),
    bookkeeping: page(B, [{ peerId: A, state: "verbunden · direkt" }]),
  });
  assert.equal(r.reached, "direct, nothing exchanged");
});

test("entries came, by collection", () => {
  const r = reached({
    owner: page(A, [{ peerId: B, state: "verbunden · direkt" }], 3),
    bookkeeping: page(B, [{ peerId: A, state: "verbunden · direkt" }]),
  });
  assert.equal(r.reached, "entries exchanged");
  assert.match(r.lines[2], /owner received 3 \(Zahlungen 3\)/);
});

test("no place at a relay, and nobody connected", () => {
  const down = { lights: [{ kind: "public", state: "down" }] };
  assert.equal(
    reached({ owner: page(A, [], 0, down), bookkeeping: page(B, []) }).reached,
    "no relay",
  );
  assert.equal(
    reached({
      owner: page(A, [{ peerId: B, state: "nicht verbunden" }]),
      bookkeeping: page(B, []),
    }).reached,
    "no connection",
  );
});

test("pages that could not be read", () => {
  assert.equal(
    reached({ owner: "unavailable", bookkeeping: "unavailable" }).reached,
    "unknown",
  );
  assert.equal(reached(undefined).reached, "unknown");
});
