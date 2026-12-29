import test from "node:test";
import assert from "node:assert/strict";
import { finishedNight, lastNight, sleepByDay } from "@mirror/shared";
const mins = (r: Record<string, { min: number }>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.min]));
const t = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m).getTime();

test("sleep belongs to the evening before, even when it starts after 04:00", () => {
  assert.deepEqual(mins(sleepByDay([{ start: t(24, 23), end: t(25, 6) }, { start: t(26, 4, 30), end: t(26, 9) }])), { "2026-11-24": 420, "2026-11-25": 270 });
});
test("\"last night\" is the night you woke up from, also in the evening and after midnight", () => {
  for (const h of [4, 9, 17, 18, 23]) assert.equal(finishedNight(t(25, h)), "2026-11-24", `at ${h}:00`);
  // Still up at 1 am on the 26th: that night isn't over, so last night is still the one before.
  for (const h of [0, 1, 3]) assert.equal(finishedNight(t(26, h, 30)), "2026-11-24", `at ${h}:30`);
  assert.equal(finishedNight(t(26, 7)), "2026-11-25");
});
test("overlapping sources count once; naps and bad spans are ignored", () => {
  assert.deepEqual(mins(sleepByDay([{ start: t(24, 23), end: t(25, 3) }, { start: t(25, 1), end: t(25, 5) }, { start: t(25, 14), end: t(25, 15) }, { start: t(25, 2), end: t(25, 1) }])), { "2026-11-24": 360 });
});
test("last night: yesterday's date all morning", () => {
  for (const h of [1, 9, 17]) assert.equal(lastNight(t(25, h)), "2026-11-24");
});
test("a late sleeper keeps the stage after noon", () => {
  assert.deepEqual(mins(sleepByDay([{ start: t(25, 5), end: t(25, 12), session: t(25, 5) }, { start: t(25, 12), end: t(25, 13), session: t(25, 5) }])), { "2026-11-24": 480 });
});

test("one app per night: the watch's staged record wins over a rough estimate", () => {
  const r = sleepByDay([
    { start: t(24, 22), end: t(25, 8), source: "Phone estimate" },
    { start: t(24, 23, 30), end: t(25, 3), source: "Samsung Health", staged: true, session: t(24, 23, 30) },
    { start: t(25, 3, 20), end: t(25, 6, 40), source: "Samsung Health", staged: true, session: t(24, 23, 30) },
  ]);
  assert.deepEqual(r["2026-11-24"], { min: 410, source: "Samsung Health" });
});

test("nights Android has forgotten stay; the ones it still knows are worked out afresh; yours always win", async () => {
  const { keepNights } = await import("@mirror/shared");
  const saved = { "2026-10-30": { min: 400, from: "phone" }, "2026-11-01": { min: 380, from: "health" }, "2026-11-20": { min: 100, from: "phone" }, "2026-11-22": { min: 450, from: "you" }, "2026-08-01": { min: 420, from: "phone" } } as const;
  const fresh = { "2026-11-21": { min: 410, from: "phone" }, "2026-11-22": { min: 300, from: "phone" } } as const;
  // The log begins on the 20th, and finds no night there: the old estimate for it was wrong, so it goes.
  assert.deepEqual(keepNights(saved, fresh, t(20, 9), true, t(24, 12)), { "2026-10-30": saved["2026-10-30"], "2026-11-01": saved["2026-11-01"], "2026-11-21": fresh["2026-11-21"], "2026-11-22": saved["2026-11-22"] });
  // Without a watch, its nights go too. With no log at all, nothing is lost.
  assert.deepEqual(Object.keys(keepNights(saved, fresh, t(20, 9), false, t(24, 12))), ["2026-10-30", "2026-11-21", "2026-11-22"]);
  assert.deepEqual(Object.keys(keepNights(saved, {}, null, true, t(24, 12))), ["2026-10-30", "2026-11-01", "2026-11-20", "2026-11-22"]);
});

test("nights outlive Android's log, at whatever hour that begins", async () => {
  const { estimateSleep, keepNights } = await import("@mirror/shared");
  // The log always reaches back about ten days. Mirror is opened every evening for forty days.
  const day = (n: number, h: number, m = 0) => new Date(2026, 9, 1 + n, h, m).getTime();
  const screen = Array.from({ length: 42 }, (_, n) => [[8, 0], [13, 0], [22, 50]].map(([h, m]) => ({ start: day(n, h!, m), end: day(n, h!, m! + 10) }))).flat();
  for (const hour of [3, 9, 17, 18, 21]) {
    let saved = {};
    for (let n = 11; n < 41; n++) {
      const from = day(n - 10, hour, 1), now = day(n, 21, 5), seen = screen.filter((s) => s.end > from && s.start < now);
      saved = keepNights(saved, Object.fromEntries(Object.entries(estimateSleep(seen, from, now)).map(([d, s]) => [d, { from: "phone" as const, ...s }])), from, false, now);
    }
    assert.ok(Object.keys(saved).length >= 37, `a log beginning at ${hour}:01 keeps ${Object.keys(saved).length} nights`);
  }
});
