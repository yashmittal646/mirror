import test from "node:test";
import assert from "node:assert/strict";
import { keepFuller, ownDays, phonePackets, phoneWindow, toPacket, trackPhone, validatePacket, dayStart, dayKey, type DevicePacket } from "../src/index.ts";

const at = (h: number, m = 0) => new Date(2026, 10, 24, h, m).getTime();
test("late Instagram counts as doom; YouTube does not", () => {
  const spans = [{ pkg: "com.instagram.android", start: at(23), end: at(23, 40) }, { pkg: "com.google.android.youtube", start: at(23, 40), end: at(23, 59) }];
  const [p] = phonePackets(trackPhone(spans, at(20), at(24)), at(24));
  assert.ok(validatePacket(p).ok);
  assert.equal(p!.device, "phone");
  assert.equal(p!.screenMin, 59);
  assert.ok(p!.hourlyDoom[23]! > 20 && p!.hourlyDoom[23]! <= 40);
});
test("overlapping and sub-minute spans never exceed real time", () => {
  const spans = Array.from({ length: 60 }, (_, i) => ({ pkg: i % 2 ? "a" : "com.reddit.frontpage", start: at(10) + i * 10000, end: at(10) + i * 10000 + 10000 }));
  const [p] = phonePackets(trackPhone(spans, at(9), at(12)), at(12));
  assert.equal(p!.screenMin, 10);
  assert.equal(p!.switches, 60);
});
test("window starts at 04:00 and old days never shrink", () => {
  assert.equal(new Date(phoneWindow(at(2), 3)).getHours(), 4);
  assert.equal(dayKey(dayStart(at(2))), dayKey(at(2)));
  const [full] = phonePackets(trackPhone([{ pkg: "a", start: at(10), end: at(12) }], at(9), at(13)), at(13));
  const thin = { ...full!, screenMin: 5 };
  assert.equal(keepFuller([full!], [thin], at(34))[0]!.screenMin, full!.screenMin);
});

test("phone apps: study, time-wasters, and YouTube only by the playing title", async () => {
  const { phoneActivity, kindMinutes } = await import("@mirror/shared");
  const k = (pkg: string, title: string | null = null) => { const a = phoneActivity(pkg, title); return `${a.kind}/${a.label}`; };
  assert.equal(k("com.google.android.apps.docs"), "study/Studying: Google Drive");
  assert.equal(k("com.instagram.android"), "waste/Instagram");
  assert.equal(k("com.netflix.mediaclient"), "waste/Netflix");
  assert.equal(k("com.google.android.youtube"), "other/YouTube");
  assert.equal(k("com.google.android.youtube", "Thermodynamics Lecture 3 | JEE"), "study/Learning on YouTube");
  assert.equal(k("com.google.android.youtube", "Best fails 2026"), "waste/YouTube: entertainment");
  assert.equal(k("com.android.chrome"), "other/");
  const m = 60000;
  assert.deepEqual(kindMinutes([{ pkg: "com.adobe.reader", start: 0, end: 30 * m }, { pkg: "com.snapchat.android", start: 30 * m, end: 45 * m }, { pkg: "x", start: 45 * m, end: 50 * m }], 0, 40 * m), { study: 30, waste: 10 });
});

test("your corrections win on the phone", async () => {
  const { phoneActivity } = await import("@mirror/shared");
  assert.equal(phoneActivity("com.instagram.android", null, { "com.instagram.android": "study" }).kind, "study");
  assert.equal(phoneActivity("com.example.notes", null, { "com.example.notes": "waste" }).kind, "waste");
  assert.equal(phoneActivity("com.instagram.android").kind, "waste");
});

test("tagged spans: games, YouTube and apps that depend on how you use them", async () => {
  const { kindMinutes, phoneActivity, trackPhone } = await import("@mirror/shared");
  const yt = "com.google.android.youtube", m = (a: number, b: number, pkg: string) => ({ pkg, start: a * 60000, end: b * 60000 });
  const spans = [m(0, 13, "com.ea.gp.fifamobile#game"), m(13, 20, yt + "#study"), m(20, 25, yt + "#waste"), m(25, 40, "com.whatsapp#waste"), m(40, 42, "com.whatsapp")];
  assert.deepEqual(kindMinutes(spans, 0, 42 * 60000, { "com.whatsapp": "auto" }), { study: 7, waste: 33 });
  assert.equal(phoneActivity("com.chess#game", null, { "com.chess": "study" }).kind, "study", "your rule wins");
  assert.equal(phoneActivity(yt).kind, "other");
  const day = Object.values(trackPhone(spans, 0, 42 * 60000, { "com.whatsapp": "auto" }).days)[0]!;
  assert.deepEqual([day.wasteMin, day.studyMin, day.switches], [33, 7, 3], "a lecture ending isn't an app switch");
});

test("a visit you said was study counts as study, whatever the app usually is", async () => {
  const { kindMinutes } = await import("@mirror/shared");
  const ig = "com.instagram.android", m = (a: number, b: number, pkg: string) => ({ pkg, start: a * 60000, end: b * 60000 });
  assert.deepEqual(kindMinutes([m(0, 10, ig + "#visit"), m(30, 90, ig)], 0, 90 * 60000, { [ig]: "waste" }), { study: 10, waste: 60 });
});

test("the day in ten-minute pieces: study, wasted, break and other use, from 04:00", async () => {
  const { dayPieces } = await import("../src/index.ts");
  const from = at(4), p = dayPieces([
    { pkg: "com.adobe.reader", start: at(8, 55), end: at(9, 15) }, // crosses two edges
    { pkg: "com.instagram.android", start: at(9, 15), end: at(9, 18) },
    { pkg: "com.instagram.android#break", start: at(9, 18), end: at(9, 20) },
    { pkg: "com.whatsapp", start: at(13), end: at(13, 4) },
    { pkg: "com.google.android.youtube#study", start: at(3, 50), end: at(4, 5) }, // began before the day did
  ], from, at(13, 2));
  assert.equal(p.length, 144);
  assert.deepEqual(p[29], { study: 5, waste: 0, rest: 0, other: 0 }); // 08:50
  assert.deepEqual(p[30], { study: 10, waste: 0, rest: 0, other: 0 }); // 09:00
  assert.deepEqual(p[31], { study: 5, waste: 3, rest: 2, other: 0 }); // 09:10
  assert.deepEqual(p[54], { study: 0, waste: 0, rest: 0, other: 2 }); // 13:00, only up to now
  assert.deepEqual(p[0], { study: 5, waste: 0, rest: 0, other: 0 });
  assert.equal(p.reduce((a, x) => a + x.study + x.waste + x.rest + x.other, 0), 5 + 20 + 3 + 2 + 2);
  // Your own rule wins, and a day with a clock change can't run past the end.
  assert.equal(dayPieces([{ pkg: "com.whatsapp", start: at(5), end: at(5, 10) }], from, at(6), { "com.whatsapp": "waste" })[6]!.waste, 10);
  assert.equal(dayPieces([{ pkg: "com.whatsapp", start: from + 24 * 3600000 - 60000, end: from + 25 * 3600000 }], from, from + 25 * 3600000)[143]!.other, 1);
});

test("the laptop keeps hours, not minutes: each hour's study first, then its wasted time", async () => {
  const { hourPieces } = await import("../src/index.ts");
  const study = new Array<number>(24).fill(0), waste = new Array<number>(24).fill(0);
  study[9] = 25; waste[9] = 12; waste[1] = 60; study[4] = 70; // 70: a rounding slip can't overflow the hour
  const p = hourPieces(study, waste), sum = (h: number, k: "study" | "waste") => p.slice(((h + 20) % 24) * 6, ((h + 20) % 24) * 6 + 6).reduce((a, x) => a + x[k], 0);
  assert.equal(p.length, 144);
  assert.deepEqual([sum(9, "study"), sum(9, "waste")], [25, 12]);
  assert.deepEqual(p.slice(30, 34).map((x) => [x.study, x.waste]), [[10, 0], [10, 0], [5, 5], [0, 7]]);
  assert.equal(sum(1, "waste"), 60);
  assert.equal(sum(4, "study"), 60);
  assert.ok(p.every((x) => x.study + x.waste <= 10));
});

test("each day's hours are kept after Android forgets them, and a thinner recount never replaces them", async () => {
  const { keepHours } = await import("@mirror/shared");
  const day = (spans: { pkg: string; start: number; end: number }[], from: number, to: number) => trackPhone(spans, from, to);
  const ig = { pkg: "com.instagram.android", start: at(21), end: at(21, 40) }, pdf = { pkg: "com.adobe.reader", start: at(10), end: at(10, 30) };
  const first = keepHours({}, day([pdf, ig], at(9), at(23)), at(23)), key = dayKey(at(12));
  assert.equal(first[key]!.study[10], 30);
  assert.equal(first[key]!.waste[21], 40);
  // The next evening only the last hour of it is left in the log.
  assert.deepEqual(keepHours(first, day([ig], at(21), at(23)), at(40))[key], first[key]);
  // The same time, sorted differently since: the new sorting counts.
  assert.equal(keepHours(first, trackPhone([pdf, ig], at(9), at(23), { "com.instagram.android": "other" }), at(40))[key]!.waste[21], 0);
  const many = Object.fromEntries(Array.from({ length: 50 }, (_, i) => [dayKey(at(12) - (i + 1) * 86400000), first[key]!]));
  assert.equal(Object.keys(keepHours(many, day([ig], at(21), at(23)), at(23))).length, 35);
});

test("this phone's own count replaces its uploaded copy, and nothing is counted twice", () => {
  const day = (device: "phone" | "laptop", date: string, generatedAt: number, wasteMin: number, demo = false): DevicePacket => ({ ...toPacket(date, { screenMin: 0, doomMin: 0, lateNightMin: 0, lateDoomMin: 0, hourlyDoom: new Array<number>(24).fill(0), switches: 0, nudges: 0 }, demo, generatedAt, device), wasteMin });
  const cloud = [day("laptop", "2026-12-28", 5, 20), day("phone", "2026-12-28", 5, 30), day("phone", "2026-12-27", 5, 11), day("phone", "2026-12-26", 9, 12), day("phone", "2026-12-20", 1, 13), day("phone", "2026-12-19", 1, 99, true)];
  const mine = [day("phone", "2026-12-28", 8, 45), day("phone", "2026-12-27", 5, 14), day("phone", "2026-12-26", 4, 1), day("phone", "2026-12-29", 8, 3)];
  const got = (xs: DevicePacket[]) => xs.map((p) => `${p.date.slice(8)} ${p.device} ${p.wasteMin}`).sort();
  // Newer or as new here: ours. Newer there (Mirror was reinstalled): theirs. Demo days never.
  assert.deepEqual(got(ownDays(cloud, mine)), ["20 phone 13", "26 phone 12", "27 phone 14", "28 laptop 20", "28 phone 45", "29 phone 3"]);
  // Two phones: nothing says which copy is this one's, so both stay as downloaded.
  assert.deepEqual(got(ownDays([...cloud, day("phone", "2026-12-28", 6, 7)], [mine[0]!])).filter((x) => x.startsWith("28")), ["28 laptop 20", "28 phone 30", "28 phone 7"]);
  assert.deepEqual(got(ownDays([], mine)).length, 4);
});
