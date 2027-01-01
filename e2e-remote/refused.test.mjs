// node --test e2e-remote/refused.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { RefusedPartError, isRefusedPart, pastRefusals } from "./refused.mjs";

const refused = () => new RefusedPartError("refused");

/** @param {(() => Promise<string>)[]} answers what each try gives */
function run(answers) {
  /** @type {string[]} */
  const did = [];
  let at = 0;
  const take = (/** @type {string} */ name) => () => {
    did.push(name);
    return answers[at++]();
  };
  return {
    did,
    done: pastRefusals(take("step"), {
      again: take("again"),
      waits: [1, 2],
      sleep: async (ms) => did.push(`wait ${ms}`),
    }),
  };
}

test("a refused part: waits, then goes on from a reload", async () => {
  const r = run([
    () => Promise.reject(refused()),
    () => Promise.reject(refused()),
    async () => "in",
  ]);
  assert.equal(await r.done, "in");
  assert.deepEqual(r.did, ["step", "wait 1", "again", "wait 2", "again"]);
});

test("gives up after the last wait, and says why", async () => {
  const r = run(Array(3).fill(() => Promise.reject(refused())));
  await assert.rejects(r.done, RefusedPartError);
  assert.equal(r.did.filter((d) => d === "again").length, 2);
});

test("any other failure is passed on at once", async () => {
  const r = run([() => Promise.reject(new Error("no payment"))]);
  await assert.rejects(r.done, /no payment/);
  assert.deepEqual(r.did, ["step"]);
});

test("knows the app's own words, in both languages", async () => {
  for (const language of ["de", "en"]) {
    const catalogue = await readFile(
      new URL(`../app/src/lib/i18n/${language}.js`, import.meta.url),
      "utf8",
    );
    const words = /\n\tchunk: \{\s*offline:\s*(['"])(.*?)\1,?\n/s.exec(catalogue);
    assert.ok(words, `chunk.offline in ${language}.js`);
    assert.equal(isRefusedPart(words[2]), true, words[2]);
  }
  assert.equal(isRefusedPart("Der Passkey wurde abgelehnt."), false);
});
