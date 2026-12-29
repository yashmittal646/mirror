import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buttonName, dayAngle, dayPieces, headline, irisPaths, lockedText, lockText, moodFor, NUDGE_LINES, nudgeText, pieceAt, pieceTime, pattern, plainly, said, skinFor, timeUpText, tuft, type Mood, type Piece } from "../src/index.ts";

const none = (): Piece[] => Array.from({ length: 144 }, () => ({ study: 0, waste: 0, rest: 0, other: 0 }));
const numbers = (d: string) => (d.match(/-?[\d.]+/g) ?? []).map(Number);
/** The end points of every hair (the control points of its curves lie further out, so they are left out). */
const ends = (d: string) => [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)|Q-?[\d.]+ -?[\d.]+ (-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1] ?? m[3]), Number(m[2] ?? m[4])] as const);
const far = (d: string) => Math.max(...ends(d).map(([x, y]) => Math.hypot(x, y)));
const hairs = (d: string) => d.split("M").length - 1;
const angle = (d: string) => { const [x, y] = ends(d)[1]!; return (Math.atan2(x, -y) * 180) / Math.PI; };
const all = (k: { tones: string[] }) => k.tones.join("");

test("the dial: noon up, midnight down, 6 am left, 6 pm right", () => {
  const at = (h: number) => { const a = dayAngle(h); return [Math.round(Math.sin(a)) + 0, Math.round(-Math.cos(a)) + 0]; };
  assert.deepEqual([at(12), at(24), at(6), at(18)], [[0, -1], [0, 1], [-1, 0], [1, 0]]);
  // Pieces start at 04:00, and a finger on the dial finds the piece under it.
  assert.equal(pieceTime(0), "4:00 am");
  assert.equal(pieceTime(48), "12:00 pm");
  assert.equal(pieceTime(143), "3:50 am");
  for (const i of [0, 12, 47, 48, 90, 120, 143]) { const a = dayAngle(4 + (i + 0.5) / 6); assert.equal(pieceAt(Math.sin(a) * 80, -Math.cos(a) * 80), i); }
});

test("a tuft of threads is ten minutes: its colour what for, its length how much of it, its place when", () => {
  const p = none();
  p[48] = { study: 10, waste: 0, rest: 0, other: 0 }; // noon
  p[84] = { study: 0, waste: 5, rest: 0, other: 0 }; // 6 pm
  const s = irisPaths({ pieces: p, upto: 144, inner: 40, outer: 100 });
  assert.ok(far(all(s.study)) > 88 && far(all(s.study)) <= 100.5, `a full ten minutes reaches the rim: ${far(all(s.study))}`);
  assert.ok(far(all(s.waste)) > 60 && far(all(s.waste)) < 80, `half of it goes half-way: ${far(all(s.waste))}`);
  assert.equal(hairs(all(s.study)), 7);
  assert.ok(Math.abs(angle(all(s.study)) - 1.25) < 3, "just after noon, at the top");
  assert.ok(Math.abs(angle(all(s.waste)) - 91.25) < 3, "just after 6 pm, on the right");
  assert.equal(all(s.rest) + all(s.other) + s.rest.under, "");
});
test("time-wasters end in a round tip, one a tuft, so colour isn't the only sign", () => {
  const p = none();
  p[48] = { study: 10, waste: 0, rest: 0, other: 0 };
  p[60] = { study: 0, waste: 10, rest: 0, other: 0 };
  p[84] = { study: 5, waste: 5, rest: 0, other: 0 };
  const s = irisPaths({ pieces: p, upto: 144, inner: 40, outer: 100 });
  assert.equal(hairs(s.tips), 2, "none on study, one on each tuft with time-wasters");
  assert.ok(far(s.tips) <= 100, `inside the eye: ${far(s.tips)}`);
  assert.equal(irisPaths({ pieces: none(), upto: 144, inner: 40, outer: 100 }).tips, "");
});
test("ten minutes that went to two things show both, in their shares", () => {
  const p = none(); p[60] = { study: 3, waste: 7, rest: 0, other: 0 };
  const s = irisPaths({ pieces: p, upto: 144, inner: 40, outer: 100 });
  assert.deepEqual([hairs(all(s.study)), hairs(all(s.waste))], [2, 5]);
  // Even one minute among ten gets a hair.
  p[60] = { study: 0.4, waste: 9.6, rest: 0, other: 0 };
  assert.equal(hairs(all(irisPaths({ pieces: p, upto: 144, inner: 40, outer: 100 }).study)), 1);
});
test("the rest of the day isn't drawn yet, and unused minutes are only faint threads", () => {
  const s = irisPaths({ pieces: none(), upto: 90, inner: 40, outer: 100 });
  assert.equal(hairs(s.idle), 90 * 3);
  assert.equal(all(s.study) + all(s.waste) + all(s.rest) + all(s.other), "");
  assert.equal(irisPaths({ pieces: none(), upto: 0, inner: 40, outer: 100 }).idle, "");
  assert.ok(hairs(s.ring) > 90, "the ring round the pupil is always there");
});
test("a small eye groups its pieces, and loses no minutes", () => {
  const p = none();
  p[48] = { study: 10, waste: 0, rest: 0, other: 0 };
  p[50] = { study: 0, waste: 10, rest: 0, other: 0 };
  const s = irisPaths({ pieces: p, upto: 144, inner: 10, outer: 40, every: 3, hairs: 4 });
  assert.deepEqual([hairs(all(s.study)), hairs(all(s.waste))], [2, 2]);
  assert.ok(Math.abs(far(all(s.waste)) - 30) < 4, "two thirds of the half hour was used");
  assert.equal(hairs(irisPaths({ pieces: none(), upto: 91, inner: 10, outer: 40, every: 3 }).idle), 31, "the half hour under way is drawn");
});
test("the same day always draws the same eye, with real numbers only, twisted or not", () => {
  const p = none().map((x, i) => (i % 3 ? x : { study: i % 2 ? 9 : 0, waste: i % 2 ? 0 : 3, rest: 0, other: 1 }));
  for (const twist of [0, 80]) {
    const o = { pieces: p, upto: 130, inner: 60, outer: 170, twist }, a = irisPaths(o);
    assert.deepEqual(a, irisPaths(o));
    const text = JSON.stringify(a);
    assert.ok(!/NaN|Infinity|undefined/.test(text));
    assert.ok(numbers(all(a.study)).every((v) => Math.abs(v) < 200));
    assert.ok(text.length < 130_000, `light enough for a phone: ${text.length}`);
  }
  // Pulled in, the tips are dragged round the eye while the roots stay put.
  const one = none(); one[48] = { study: 10, waste: 0, rest: 0, other: 0 };
  const turned = irisPaths({ pieces: one, upto: 144, inner: 40, outer: 100, twist: 60 }), tip = ends(all(turned.study)).reduce((m, e) => (Math.hypot(...e) > Math.hypot(...m) ? e : m));
  assert.ok((Math.atan2(tip[0], -tip[1]) * 180) / Math.PI > 40);
});
test("the legend's tuft is the same hand", () => {
  const t = tuft(30, 40);
  assert.equal(hairs(t.hairs), 9);
  assert.equal(hairs(t.tip), 1);
  assert.ok(numbers(t.hairs + t.tip).every((v) => v >= -2 && v <= 42));
});
test("the headline never says close while a third of the limit is left", () => {
  assert.equal(headline(45, 60, 75, 15), "Most of your limit used");
  assert.equal(headline(64, 60, 75, 15), "Close to your limit");
  assert.equal(headline(75, 60, 75, 15), "Past your limit");
  assert.equal(headline(113, 60, 75, 15), "Far past your limit");
  assert.equal(headline(10, 0, 75, 15), "Doing fine");
  assert.equal(headline(0, 0, 75, 9), "Good morning");
  assert.equal(headline(0, 0, 75, 2), "Nothing wasted yet");
});
test("sentences shared with the Windows app read plainly on the phone and in Chrome", () => {
  const now = new Date(2026, 11, 28, 14, 5).getTime();
  assert.equal(plainly(lockText("Instagram", now).text), "Your break ran out with Instagram open, so it's shut until 2:05\u00a0pm. You can turn this off in Mirror, under Reminders.");
  assert.equal(plainly(lockedText("Instagram", now).text), "Your break ran out while Instagram was open, so it stays shut until 2:05\u00a0pm. You can turn this off in Mirror, under Reminders.");
  assert.match(plainly(timeUpText({ app: "BGMI", start: now - 30 * 60000, until: now, extended: false }, now).text), /or take 5 more minutes to finish up\. Either way, games then stay shut for an hour\.$/);
  assert.equal(buttonName("This is study"), "I'm studying"); assert.equal(buttonName("Close it"), "Close it");
  assert.equal(plainly("Each extra 30 min of doom-scrolling was associated with about 18 min less sleep (22 nights)."), "Each extra 30 minutes of long scrolling was linked with about 18 minutes less sleep (22 nights).");
  // A pattern: an hour or more isn't written in minutes, and a share of desk time is minutes in an hour.
  assert.equal(pattern("Each extra 30 min of late-night laptop use was associated with about 83 min less sleep (20 nights)."), "Each extra 30 minutes of late-night laptop use was linked with about 1h 23m less sleep (20 nights).");
  assert.equal(pattern("On days with 30 min more doom-scrolling on the laptop, the share of your desk time spent slouching was about 9 percentage points higher (21 days)."), "On days with 30 minutes more long scrolling on the laptop, you slouched about 5 minutes more in every hour at the desk (21 days).");
  assert.equal(pattern("On days with 30 min more doom-scrolling on the laptop, the share of your desk time spent slouching was about 1 percentage points lower (21 days)."), "On days with 30 minutes more long scrolling on the laptop, you slouched about 1 minute less in every hour at the desk (21 days).");
  // Every nudge line, filled in: no "25 minutes minutes", no blanks, no Windows-only words.
  const facts = { app: "Instagram", hour: 23, minute: 5, minutesHere: 25, wasteToday: 83, studyLabel: "your lecture on YouTube", studyMin: 18, studyAgoMin: 6, limit: 75, sleepMin: 397, elsewhere: "Your laptop was on a lecture 2 minutes ago.", eye: true };
  for (const l of NUDGE_LINES.lines as unknown as { id: string; tone?: string }[]) {
    const only = { [l.id]: [1, 40] as [number, number] }, voice = l.tone === "friend" ? "friend" as const : "blunt" as const;
    for (const usedToday of [70, 83]) {
      const t = nudgeText({ ...facts, usedToday, voice, stats: only }), s = `${plainly(t.title)} ${plainly(t.text)}`;
      assert.doesNotMatch(s, /minutes? minute|m minute|-minute|\{|undefined|null|  |\bnudge/i, s);
    }
  }
});

test("Android's own copy (Iris.kt: the nudges and the widget) is held to the same examples", () => {
  const v = JSON.parse(readFileSync(new URL("../iris-vectors.json", import.meta.url), "utf8"));
  const full = (m: Record<string, number[]>): Piece[] => none().map((_, i) => { const [study = 0, waste = 0, rest = 0, other = 0] = m[i] ?? []; return { study, waste, rest, other }; });
  for (const d of v.days) assert.deepEqual(dayPieces(d.spans, d.from, d.to, d.rules), full(d.pieces));
  for (const e of v.eyes) {
    const p = irisPaths({ ...e, pieces: full(e.pieces) }), text = (["study", "waste", "rest", "other"] as const).flatMap((k) => [p[k].under, ...p[k].tones]).concat(p.tips, p.idle, p.ring).join("|");
    let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
    assert.deepEqual([text.length, h | 0, text.slice(0, 160)], [e.length, e.hash, e.start]);
  }
  for (const [mood, s] of Object.entries(v.skins) as [Mood, { day: unknown; night: unknown }][]) assert.deepEqual([skinFor(mood, false), skinFor(mood, true)], [s.day, s.night]);
  for (const [waste, limit, mood] of v.moods) assert.equal(moodFor(waste, limit), mood);
  for (const [text, words] of v.said) assert.equal(said(text), words);
  for (const [label, words] of v.buttons) assert.equal(buttonName(label), words);
  for (const [text, words] of v.plainly) assert.equal(plainly(text), words);
  for (const [waste, study, limit, hour, words] of v.headlines) assert.equal(headline(waste, study, limit, hour), words);
});
