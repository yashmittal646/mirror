import test from "node:test";
import assert from "node:assert/strict";
import { noteRuns, stay, type Runs } from "../src/runs.ts";

const M = 60000, waste = (label: string) => ({ kind: "waste", label }), study = (label: string) => ({ kind: "study", label });
/** What Mirror notes while you're on something from minute `from` to minute `to`: once a minute. */
const on = (r: Runs, act: { kind: string; label: string }, from: number, to: number): Runs => { for (let m = from; m <= to; m++) r = noteRuns(r, act, m * M); return r; };

test("minutes in a row on the time-waster in front", () => {
  const r = on({}, waste("Instagram"), 0, 25);
  assert.equal(stay(r, 25 * M, "Instagram"), 25);
  assert.equal(stay(undefined, 25 * M, "Instagram"), 0);
});
test("time away from Chrome isn't time on the page that stayed open", () => {
  // 5 minutes on Reddit, two hours in Word, back to Chrome.
  const r = on({}, waste("Reddit"), 0, 5);
  assert.equal(stay(r, 125 * M, "Reddit"), 0);
  assert.equal(stay(on(r, waste("Reddit"), 125, 128), 128 * M, "Reddit"), 3);
});
test("a minute without a sign of you doesn't start it again", () => {
  assert.equal(stay(on(on({}, waste("Reddit"), 0, 10), waste("Reddit"), 12, 20), 20 * M, "Reddit"), 20);
});
test("the time-waster before this one isn't counted in", () => {
  const r = on(on({}, waste("Instagram"), 0, 40), waste("Reddit"), 40, 42);
  assert.equal(stay(r, 42 * M, "Reddit"), 2);
  assert.equal(stay(r, 42 * M, "Instagram"), 0);
  // The same place under two descriptions, neither of them a name.
  assert.equal(stay(on(on({}, waste("Browsing YouTube"), 0, 3), waste("YouTube: entertainment"), 3, 10), 10 * M, "YouTube: entertainment"), 10);
  assert.equal(stay(on({}, waste("This site (your rule)"), 0, 10), 10 * M, "This site (your rule)"), 10);
});
test("study ends it, and is still known afterwards", () => {
  const r = on(on(on({}, waste("Instagram"), 0, 20), study("DSA"), 20, 60), waste("Instagram"), 60, 62);
  assert.equal(stay(r, 62 * M, "Instagram"), 2);
  assert.deepEqual(r.study, { label: "DSA", start: 20 * M, last: 60 * M });
  assert.equal(on(r, { kind: "other", label: "Email" }, 63, 63).waste, undefined);
  // More than three minutes away starts a new study run.
  assert.equal(on(r, study("DSA"), 70, 71).study!.start, 70 * M);
});
