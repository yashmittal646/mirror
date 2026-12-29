import test from "node:test";
import assert from "node:assert/strict";
import { addFace, newTrack, reclaim, samplePackets, step, toPacket, validatePacket, type FaceState } from "@mirror/shared";

const base = () => samplePackets(Date.UTC(2026, 10, 20, 12), 1)[0]!;

test("older records without the new fields still validate", () => {
  assert.equal(validatePacket(base()).ok, true);
});
test("new fields are checked", () => {
  const ok = { ...base(), studyMin: 30, wasteMin: 40, wasteKinds: { shortVideo: 10, social: 20, video: 5, browse: 5, news: 0 }, pickups: 80, firstUse: 200, lastUse: 1200, nudges: 4, nudgeBack: 2, face: { checks: 10, drowsy: 2, restless: 1, focus: 70, smiling: 3, frowning: null } };
  assert.equal(validatePacket(ok).ok, true);
  // A wrong extra costs that extra, never the day's totals.
  const drops = (k: string, x: unknown) => { const v = validatePacket({ ...ok, [k]: x }); assert.ok(v.ok, k); assert.deepEqual(v.packet, { ...ok, [k]: null }, k); };
  drops("nudgeBack", 5); // more successes than nudges
  drops("wasteKinds", { shortVideo: 1 });
  drops("face", { ...ok.face, drowsy: 11 });
  drops("lastUse", 2000);
  drops("blinkPerMin", 150);
  const newer = validatePacket({ ...ok, somethingElse: 1 });
  assert.ok(newer.ok && !("somethingElse" in newer.packet), "a newer Mirror's extra fields are dropped, not refused");
});
test("a day records study and waste minutes by kind, nudges, and face results", () => {
  const t0 = new Date(2026, 10, 20, 10, 0).getTime();
  let track = newTrack();
  for (let i = 0; i < 3; i++) track = step(track, { now: t0 + i * 60000, active: true, category: "neutral", switches: 0, slouching: null, kind: "study" }).track;
  for (let i = 3; i < 5; i++) track = step(track, { now: t0 + i * 60000, active: true, category: "shortVideo", switches: 0, slouching: null, kind: "waste" }).track;
  track = step(track, { now: t0 + 5 * 60000, active: true, category: "browse", switches: 0, slouching: null, kind: "waste" }).track;
  const f: FaceState = { drowsy: true, focus: 0.5, restless: false, tooClose: false, expression: "smiling" } as FaceState;
  track = addFace(track, t0, f);
  const [date, day] = Object.entries(track.days)[0]!;
  const p = toPacket(date, day, false, t0);
  assert.equal(p.studyMin, 3);
  assert.equal(p.wasteMin, 3);
  assert.deepEqual(p.wasteKinds, { shortVideo: 2, social: 0, video: 0, browse: 1, news: 0 });
  assert.deepEqual(p.face, { checks: 1, drowsy: 1, restless: 0, focus: 50, smiling: 1, frowning: 0 });
  assert.equal(validatePacket(p).ok, true);
});
test("'This is study' after midnight also takes the minutes from before midnight, so the day still adds up", () => {
  const t0 = new Date(2026, 10, 20, 23, 40).getTime();
  let track = newTrack();
  for (let i = 0; i < 40; i++) track = step(track, { now: t0 + i * 60000, active: true, category: "shortVideo", switches: 0, slouching: null, kind: "waste" }).track;
  const [date, day] = Object.entries(track.days)[0]!, fixed = reclaim(day, 35, "shortVideo", 0), p = toPacket(date, fixed, false, t0);
  assert.equal(p.doomMin, 5);
  assert.equal(p.hourlyDoom.reduce((a, b) => a + b, 0), 5);
  assert.equal(p.lateDoomMin, 5);
  assert.equal(fixed.hourlyWaste!.reduce((a, b) => a + b, 0), 5);
  assert.equal(validatePacket(p).ok, true);
  // A day an older Mirror already saved that way is repaired when read, not lost.
  const old = validatePacket({ ...p, hourlyDoom: day.hourlyDoom, lateDoomMin: day.lateDoomMin });
  assert.ok(old.ok); assert.equal(old.packet.hourlyDoom[23], 5); assert.equal(old.packet.hourlyDoom[0], 0); assert.equal(old.packet.lateDoomMin, 5);
});
