import * as SecureStore from "expo-secure-store";
import Storage from "expo-sqlite/kv-store";
import { AppState, PermissionsAndroid, Platform } from "react-native";
import { dayPieces, hourPieces, keepHours, keepNights, type Hours, type Piece, offAsk, offWords, freeStretches, type OffState, type OffNote, baseApp, allToday, validLive, type Live, NUDGE_LINES, phoneActivity, type AppRules, addFace, dayKey, newTrack, toPacket, type FaceState, type Span, type Track, CloudError, touchDevice, toB64, estimateSleep, APPS, PHONE, kindMinutes, dayStart, session, typical, unsteady, usable, type Pose, finishedNight, sleepByDay, spec, fresh, keepFuller, phonePackets, phoneWindow, trackPhone, download, upload, type CloudConfig, type DevicePacket, type Sleep, type Unlocked } from "@mirror/shared";
import { Native } from "./native";
import config from "./config.gen.json";

export const CONFIG: CloudConfig = config;
export interface Account extends Unlocked { deviceId: string }

// Login tokens and the data key sit behind the Android Keystore. Daily totals are in SQLite.
export async function loadAccount(): Promise<Account | null> {
  let a: Account | null = null;
  try { a = JSON.parse((await SecureStore.getItemAsync("account")) ?? "null") as Account | null; } catch { return null; }
  // The background may have refreshed the sign-in while the app was closed. Refresh tokens work once, so take the newer one.
  const bg = a && (JSON.parse(Native.cloudSession() ?? "null") as Account["session"] | null);
  if (a && bg && bg.expiresAt > a.session.expiresAt && bg.userId === a.session.userId) a = { ...a, session: bg };
  // Saving also hands the sign-in to the background, including on phones linked before it needed one.
  if (a) await saveAccount(a);
  return a;
}
/** This phone's id, made once and kept through sign-outs, so re-uploaded days replace themselves instead of counting twice. */
export async function deviceId(): Promise<string> {
  const id = await Storage.getItemAsync("deviceId");
  if (id) return id;
  // Signed in before ids were kept: that id becomes the permanent one.
  let old: string | undefined;
  try { old = (JSON.parse((await SecureStore.getItemAsync("account")) ?? "null") as Account | null)?.deviceId; } catch { /* none */ }
  const made = old ?? toB64(crypto.getRandomValues(new Uint8Array(12)));
  await Storage.setItemAsync("deviceId", made);
  return made;
}
/** Also hands the sign-in to the background service, which keeps the key under the Android Keystore. */
export async function saveAccount(a: Account): Promise<void> {
  await SecureStore.setItemAsync("account", JSON.stringify(a));
  Native.setCloud(JSON.stringify({ url: CONFIG.url, apikey: CONFIG.key, key: a.key, session: a.session }));
}
export async function clearAccount(): Promise<void> {
  Native.clearCloud();
  await SecureStore.deleteItemAsync("account");
  await Storage.removeItem("cloudDays");
  // The next account has none of this phone's days yet. Sending them twice to the same one does no harm.
  await Storage.removeItem("sent");
}
/** Why this phone was signed out without you, once: a background sync may have found it removed from your account. */
export async function takeRemoved(): Promise<string> {
  const why = await Storage.getItemAsync("removed");
  if (why) await Storage.removeItem("removed");
  return why ?? "";
}

async function read<T>(key: string, empty: T): Promise<T> {
  try { return JSON.parse((await Storage.getItemAsync(key)) ?? "") as T; } catch { return empty; }
}
export const loadDays = () => read<DevicePacket[]>("days", []);

/** The account's days as last downloaded, and when: kept so your laptop is there at once, also without internet. */
export interface CloudDays { at: number; packets: DevicePacket[] }
export const loadCloudDays = () => read<CloudDays>("cloudDays", { at: 0, packets: [] });
export async function fetchCloudDays(a: Account): Promise<CloudDays & { unreadable: number }> {
  const { packets, unreadable, left } = await download(CONFIG, a), at = Date.now(), since = dayKey(at - 60 * 86400000);
  // The reason goes to the phone's own log (no dates, no numbers). You're told once, not at every sync.
  const told = Number(await Storage.getItemAsync("leftOut")) || 0;
  if (left.length) console.warn("Synced days left out:", left.join("; "));
  if (unreadable !== told) await Storage.setItemAsync("leftOut", String(unreadable));
  await Storage.setItemAsync("cloudDays", JSON.stringify({ at, packets: packets.filter((p) => p.date >= since) }));
  return { at, packets, unreadable: unreadable > told ? unreadable : 0 };
}

export const loadSleep = () => read<Record<string, Sleep>>("sleep", {});
/** Your own number for last night, also when you type it in the evening or after midnight. Null clears it. */
export async function typeSleep(min: number | null): Promise<void> {
  const s = await loadSleep(), key = finishedNight(Date.now());
  if (min === null) delete s[key]; else s[key] = { min, from: "you" };
  await Storage.setItemAsync("sleep", JSON.stringify(s));
}
/** Whether to use a watch's sleep from Health Connect instead of Mirror's own estimate. Off unless you turn it on. */
export const useWatch = async () => (await Storage.getItemAsync("useWatch")) === "1";
export const setUseWatch = (on: boolean) => Storage.setItemAsync("useWatch", on ? "1" : "0");

async function readSleep(now: number): Promise<{ sleep: Record<string, Sleep>; problem: string }> {
  const saved = await loadSleep(), fresh: Record<string, Sleep> = {}, watch = (await useWatch()) && Native.sleepAllowed();
  let problem = "", logFrom: number | null = null;
  // Mirror's own estimate, from the last ten days of screen-on and screen-off events.
  if (Native.hasUsageAccess()) try {
    const screen = await Native.screen(now - 10 * 86400000, now);
    // Android keeps about a week of screen events. Start where the record really starts, so nights
    // before it aren't mistaken for nights with the screen off.
    if (screen.length) for (const [date, n] of Object.entries(estimateSleep(screen, (logFrom = screen[0]!.start), now))) fresh[date] = { from: "phone", ...n };
  } catch { problem = "Couldn't read when the screen was on."; }
  // A watch, if you chose to use one.
  if (watch) try {
    for (const [date, n] of Object.entries(sleepByDay(await Native.sleep(now - 30 * 86400000, now)))) fresh[date] = { min: n.min, from: "health", source: n.source };
  } catch { problem = "Health Connect couldn't be read just now."; }
  // Your own corrections win, and nights Android has forgotten since stay.
  const sleep = keepNights(saved, fresh, logFrom, watch, now);
  await Storage.setItemAsync("sleep", JSON.stringify(sleep));
  return { sleep, problem };
}
export const askSleep = () => PermissionsAndroid.request("android.permission.health.READ_SLEEP" as Parameters<typeof PermissionsAndroid.request>[0]);

/** Kept on this phone only. */
/** more: extra good postures (up to 4); checks use whichever fits best. */
export interface Sitting { base: Pose | null; more?: Pose[]; log: { at: number; slouch: number; lean: number }[] }
export const loadSitting = () => read<Sitting>("sitting", { base: null, log: [] });
/** "I'm sitting fine": the pose from a nudged check joins your good postures (up to 5). */
export async function saveMorePose(p: Pose): Promise<void> {
  const s = await loadSitting();
  if (!s.base || !usable(p)) return;
  s.more = [...(s.more ?? []), p].slice(-4);
  await Storage.setItemAsync("sitting", JSON.stringify(s));
}
/** Saves a good-posture baseline, or a check against it. */
export async function saveSitting(kind: "base" | "add" | "check", poses: (Pose | null)[]): Promise<Sitting> {
  const s = await loadSitting(), ok = poses.flatMap((p) => (p ? [p] : [])), unclear = new Error("Mirror couldn't see both ears clearly. Face the phone, with more light.");
  if (kind !== "check") {
    const problem = unsteady(ok); if (problem) throw new Error(problem.replace("the screen", "the phone"));
    if (kind === "add" && s.base) s.more = [...(s.more ?? []), typical(ok)!].slice(-4); else { s.base = typical(ok); s.more = []; }
    await Storage.removeItem("coach");
  }
  else {
    const r = s.base && usable(s.base) ? session(poses, [s.base, ...(s.more ?? [])]) : null;
    if (!r) throw unclear;
    s.log = [...s.log, { at: Date.now(), ...r }].slice(-30);
  }
  await Storage.setItemAsync("sitting", JSON.stringify(s));
  return s;
}

/**
 * Eyes-and-face results per day on this phone (counts only), joined into the day's record when it syncs.
 * `blinks` is blinks a minute when the check measured them.
 */
export async function recordFace(state: FaceState, blinks: number | null, now = Date.now()): Promise<void> {
  let t = await read<Track>("faceTrack", newTrack());
  t = addFace(t, now, state);
  if (blinks !== null) { const d = t.days[dayKey(now)]!; d.blinkSum = (d.blinkSum ?? 0) + blinks; d.blinkChecks = (d.blinkChecks ?? 0) + 1; }
  for (const old of Object.keys(t.days).sort().slice(0, -60)) delete t.days[old];
  await Storage.setItemAsync("faceTrack", JSON.stringify({ ...t, days: t.days }));
}

/** Adds what the usage log alone can't give: pickups, first and last use, nudge results and face checks. */
async function enrich(days: DevicePacket[], spans: Span[], from: number, now: number): Promise<DevicePacket[]> {
  // Pickups are unlocks. Phones without a lock screen have none, so then screen-ons a minute or more apart count.
  const unlocks = await Native.unlocks(from, now).catch(() => [] as number[]);
  const screens = unlocks.length ? [] : (await Native.screen(from, now).catch(() => [])).filter((s, i, all) => i === 0 || s.start - all[i - 1]!.end >= 60000);
  let nudges: Record<string, [number, number]> = {};
  try { nudges = JSON.parse(Native.nudgeLog()) as Record<string, [number, number]>; } catch { /* none yet */ }
  const face = (await read<Track>("faceTrack", newTrack())).days, off = offDays();
  return days.map((p) => {
    const start = dayStart(new Date(`${p.date}T12:00:00`).getTime()), end = start + 86400000;
    const inDay = spans.filter((s) => s.end > start && s.start < end && s.end - s.start >= 5000);
    if (start < from) return p; // the log no longer reaches back this far: keep what was stored
    const mins = (t: number) => Math.max(0, Math.min(1439, Math.floor((t - start) / 60000)));
    const f = face[p.date], n = nudges[p.date];
    const fromFace = f ? toPacket(p.date, { ...f, screenMin: 0, doomMin: 0, lateNightMin: 0, lateDoomMin: 0, hourlyDoom: new Array<number>(24).fill(0), switches: 0, nudges: 0 }, false, now, "phone") : null;
    return {
      ...p,
      pickups: unlocks.length ? unlocks.filter((t) => t >= start && t < end).length : screens.filter((s) => s.start >= start && s.start < end).length,
      firstUse: inDay.length ? mins(Math.max(start, Math.min(...inDay.map((s) => s.start)))) : null,
      lastUse: inDay.length ? mins(Math.min(end - 1, Math.max(...inDay.map((s) => s.end)))) : null,
      nudges: n ? n[0] : 0, nudgeBack: n ? Math.min(n[1], n[0]) : 0,
      // Off-screen study credited on this phone counts as study (the split stays on the phone). The phone was measured all
      // day, so none is 0, not "not measured".
      studyMin: Math.min(1440, (p.studyMin ?? 0) + (off[p.date] ?? 0)), wasteMin: p.wasteMin ?? 0,
      face: fromFace?.face ?? null,
      blinkPerMin: fromFace?.blinkPerMin ?? p.blinkPerMin,
      // Posture from the camera checks on this phone, when there were any.
      postureNudges: fromFace?.postureNudges ?? null,
      slouchMin: fromFace?.slouchMin ?? p.slouchMin, presenceMin: fromFace?.presenceMin ?? p.presenceMin, breaks: fromFace?.breaks ?? p.breaks,
    };
  });
}

/** Recounts the last three days from Android's usage log. App names are dropped here. */
/** Study and time-waste minutes on this phone today, by clock hour. Kept on the phone (not in packets). */
export type DayBandData = { study: number[]; waste: number[] };
/** Today's minutes on all your devices. `away`: how much of it the others reported; `all`: whether they reported any. */
export interface Kinds { study: number; waste: number; all?: boolean; away?: { study: number; waste: number } }
export async function measure(): Promise<{ days: DevicePacket[]; sleep: Record<string, Sleep>; problem: string; kinds: Kinds | null; band?: DayBandData; pieces?: Piece[] }> {
  const now = Date.now(), asked = elsewhere(now), stored = await loadDays(), { sleep, problem } = await readSleep(now);
  const join = (days: DevicePacket[]) => days.map((d) => ({ ...d, sleepMin: sleep[d.date]?.min ?? null }));
  if (!Native.hasUsageAccess()) return { days: join(stored), sleep, problem, kinds: null };
  // With reminders off nobody hands these over, and then breaks would count against you, and games and YouTube as nothing.
  if (!Native.watchOn()) Native.setConfig(await watchConfig());
  const from = phoneWindow(now, 3);
  const rules = await loadRules();
  const spans = await Native.usage(from, now), track = trackPhone(spans, from, now, rules);
  // Before the study minutes below: a stop or pause on another device changes them.
  const others = await asked;
  const days = join(keepFuller(stored, await enrich(phonePackets(track, now), spans, from, now), now));
  await Storage.setItemAsync("days", JSON.stringify(days));
  await Storage.setItemAsync("hours", JSON.stringify(keepHours(await loadHours(), track, now)));
  const t = track.days[dayKey(now)], zero = () => new Array<number>(24).fill(0), mine = kindMinutes(spans, dayStart(now), now, rules);
  const kinds: Kinds = { study: Math.round(mine.study + (offDays()[dayKey(now)] ?? 0) + others.study), waste: Math.round(mine.waste + others.waste), all: others.study + others.waste > 0, away: others };
  return { days, sleep, problem, kinds, band: { study: t?.hourlyStudy ?? zero(), waste: t?.hourlyWaste ?? zero() }, pieces: dayPieces(spans, dayStart(now), now, rules) };
}

/** What this phone's days went to, by the hour, for the past five weeks. */
export const loadHours = () => read<Hours>("hours", {});

/** Off-screen study credited on this phone, minutes per day. */
export function offDays(): Record<string, number> {
  try { return JSON.parse(Native.offDays()) as Record<string, number>; } catch { return {}; }
}
/** The off-screen session to show (null: none, or ended over 30 minutes ago with nothing to answer), in words. */
export function offNow(now = Date.now()): { running: boolean; min: number; words: string; ask: boolean } | null {
  try {
    const raw = Native.offState(), st = raw ? (JSON.parse(raw) as OffState) : null, ask = !!st && offAsk(st, now) !== null;
    if (!st || (!st.running && !ask && now - (st.endAt ?? 0) >= 30 * 60000) || st.endAt === st.s.since) return null;
    return { running: st.running, min: st.min, words: offWords(st, JSON.parse(Native.offNotes()) as OffNote[]), ask };
  } catch { return null; }
}
/** Calls back when the study timer or a break changed while the app is open: answered on a card on top of it, or on another device. */
export function watchTimers(changed: () => void): () => void {
  const read = () => { const o = offNow(); return JSON.stringify([o?.running, o?.ask, o?.words, Native.breakUntil() > Date.now()]); };
  let last = read();
  const t = setInterval(() => { const next = AppState.currentState === "active" ? read() : last; if (next !== last) { last = next; changed(); } }, 5000);
  return () => clearInterval(t);
}
/** For the evening question: today's stretches of 45+ minutes with the phone unused (08:00-22:00), without the times the study timer ran. */
export async function phoneFree(now = Date.now()): Promise<{ from: number; to: number }[]> {
  const timed = (JSON.parse(Native.offRounds()) as [number, number][]).map(([start, end]): Span => ({ pkg: "", start, end }));
  return freeStretches([...(await Native.usage(dayStart(now), now)), ...timed], now);
}

/** What your laptop and computer counted today: their live notes, or what they said last when those can't be read (no internet). */
async function elsewhere(now: number): Promise<{ study: number; waste: number }> {
  const day = dayKey(now);
  try {
    const notes = (JSON.parse(await Native.liveNotes()) as unknown[]).map(validLive).filter((l): l is Live => !!l);
    return { study: allToday("phone", notes, 0, day, "studyToday"), waste: allToday("phone", notes, 0, day, "wasteToday") };
  } catch {
    const last = JSON.parse(Native.othersToday()) as { day?: string; study?: number; waste?: number };
    return last.day === day ? { study: last.study ?? 0, waste: last.waste ?? 0 } : { study: 0, waste: 0 };
  }
}

/**
 * The account with a session that works now. Refresh tokens work once, and the background service uses the same one,
 * so it alone refreshes; refreshing here as well would sign you out.
 */
export async function freshAccount(a: Account): Promise<Account> {
  let bg: string | null;
  try { bg = await Native.freshSession(); } catch (e) {
    throw /said 40\d/.test(String(e)) ? new Error("Your sign-in has expired. Sign out, then sign in again.") : new CloudError("Couldn't reach the sync server.", 0);
  }
  return { ...a, session: bg ? JSON.parse(bg) as Account["session"] : await fresh(CONFIG, a.session) };
}

/** Uploads changed days and returns the account with its current session. */
export async function sync(account: Account, days: DevicePacket[]): Promise<Account> {
  const a = await freshAccount(account);
  if (a.session.access !== account.session.access) await saveAccount(a);
  const sent = await read<Record<string, string>>("sent", {});
  const print = (p: DevicePacket) => `${a.deviceId}:${JSON.stringify({ ...p, generatedAt: 0 })}`;
  const todo = days.filter((p) => sent[p.date] !== print(p));
  // Listed on the website under "Your devices". Throws if this phone was removed there: asked first, so nothing is sent then.
  const model = (Platform.constants as { Model?: string }).Model ?? "Android phone";
  try { await touchDevice(CONFIG, a, { id: a.deviceId, kind: "phone", name: model }); }
  catch (e) {
    if (!(e instanceof CloudError && e.status === 410)) throw e;
    // The account keeps the old id as removed, with its days deleted. Signing in again makes a new one.
    await clearAccount();
    await Storage.removeItem("deviceId");
    await Storage.setItemAsync("removed", e.message);
    throw e;
  }
  await upload(CONFIG, a, a.deviceId, todo);
  for (const p of todo) sent[p.date] = print(p);
  await Storage.setItemAsync("sent", JSON.stringify(sent));
  return a;
}

/** Starts live nudges, or restarts them with current settings. Returns false if notifications are refused. */
/** Turns automatic camera checks on (every `min` minutes) or off (0), restarting the watcher so Android allows the camera. */
export async function setAutoCamera(min: number): Promise<boolean> {
  if (min > 0 && (await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA!)) !== "granted") return false;
  Native.setCameraEvery(min);
  return Native.watchOn() || min > 0 ? watch() : true;
}

/** Road safety (Road.kt): steps, then precise location; restarts the watcher so Android allows location. */
export async function setRoad(on: boolean): Promise<boolean> {
  const P = PermissionsAndroid.PERMISSIONS;
  if (on) {
    if (Number(Platform.Version) >= 29 && (await PermissionsAndroid.request(P.ACTIVITY_RECOGNITION!)) !== "granted") return false;
    if ((await PermissionsAndroid.requestMultiple([P.ACCESS_FINE_LOCATION!, P.ACCESS_COARSE_LOCATION!]))[P.ACCESS_FINE_LOCATION!] !== "granted") return false;
  }
  Native.setRoad(on);
  return watch();
}

/** Your corrections ("this app is study"), on this phone only. */
export const loadRules = () => read<AppRules>("appRules", {});
export async function saveRule(pkg: string, kind: AppRules[string] | null): Promise<void> {
  const r = await loadRules();
  if (kind) r[pkg] = kind; else delete r[pkg];
  await Storage.setItemAsync("appRules", JSON.stringify(r));
  // The watcher needs them too, for nudges.
  if (Native.watchOn()) await watch();
}
/** Apps used today, longest first, with how Mirror sorts each (names only in memory, for this screen). */
export async function appsToday(): Promise<{ pkg: string; name: string; min: number; kind: string; label: string; ruled: boolean }[]> {
  const now = Date.now(), rules = await loadRules(), mins = new Map<string, number>();
  // Time on a break, or one visit you said was study, says nothing about what an app usually is.
  for (const s of await Native.usage(dayStart(now), now)) if (!/#(break|visit)$/.test(s.pkg)) mins.set(s.pkg, (mins.get(s.pkg) ?? 0) + Math.min(s.end, now) - Math.max(s.start, dayStart(now)));
  // One line per app, sorted by what most of its time was.
  const by = new Map<string, { ms: number; main: string }>();
  for (const [pkg, ms] of [...mins].sort((a, b) => b[1] - a[1])) { const b = by.get(baseApp(pkg)); if (b) b.ms += ms; else by.set(baseApp(pkg), { ms, main: pkg }); }
  const top = [...by].filter(([, b]) => b.ms >= 60000).sort((a, b) => b[1].ms - a[1].ms).slice(0, 25);
  const names = JSON.parse(Native.appNames(JSON.stringify(top.map(([p]) => p)))) as Record<string, string>;
  return top.map(([pkg, { ms, main }]) => { const a = phoneActivity(main, null, rules); return { pkg, name: names[pkg] ?? pkg, min: Math.round(ms / 60000), kind: rules[pkg] === "auto" ? "auto" : a.kind, label: a.label, ruled: !!rules[pkg] }; });
}

/** One stay in an app today, for reading a moment off the drawing of your day. App names are in memory only, for this screen. */
export interface Visit { start: number; end: number; kind: "study" | "waste" | "rest" | "other"; name: string; pkg: string }
export async function visitsToday(now = Date.now()): Promise<Visit[]> {
  const rules = await loadRules(), out: Visit[] = [];
  for (const s of await Native.usage(dayStart(now), now)) {
    const k = phoneActivity(s.pkg, null, rules).kind, kind = k === "study" || k === "waste" ? k : s.pkg.endsWith("#break") ? "rest" : "other", last = out.at(-1), pkg = baseApp(s.pkg);
    // Back within a minute: the same stay.
    if (last && last.pkg === pkg && last.kind === kind && s.start - last.end < 60000) last.end = s.end;
    else out.push({ start: s.start, end: s.end, kind, name: pkg, pkg });
  }
  const names = JSON.parse(Native.appNames(JSON.stringify([...new Set(out.map((v) => v.pkg))]))) as Record<string, string>;
  return out.map((v) => ({ ...v, name: names[v.pkg] ?? "An app" }));
}
/**
 * The last seven days in ten-minute pieces, oldest first, from Android's own log, which reaches back about a week.
 * Days the log no longer covers, and days before `shapesFrom` (until this version the phone forgot after 4 days which videos
 * were lectures and when you were on a break, so those would come out as wasted), are drawn from the hours kept for them;
 * null when there are none.
 */
export async function weekPieces(now = Date.now()): Promise<{ date: string; pieces: Piece[] | null }[]> {
  if (!Native.hasUsageAccess()) return [];
  const rules = await loadRules(), today = dayStart(now), from = dayStart(today - 6 * 86400000 + 12 * 3600000), spans = await Native.usage(from, now);
  const since = Number(await Storage.getItemAsync("shapesFrom")) || now - 4 * 86400000;
  await Storage.setItemAsync("shapesFrom", String(since));
  const hours = await loadHours();
  return Array.from({ length: 7 }, (_, i) => {
    const start = dayStart(today - (6 - i) * 86400000 + 12 * 3600000), end = Math.min(now, dayStart(start + 36 * 3600000));
    const any = start >= since && spans.some((s) => s.end > start && s.start < end);
    const date = dayKey(start), h = hours[date];
    return { date, pieces: any ? dayPieces(spans, start, end, rules) : h ? hourPieces(h.study, h.waste) : null };
  });
}

/** Parts of Android itself, not worth asking about. */
const SYSTEM = /launcher|settings|incallui|dialer|systemui|permissioncontroller|packageinstaller|clock|camera|contacts|^android$|^app\.mirror/;
/** The app Mirror should ask you about: 15 minutes or more today, and neither its lists nor you say what it is. */
export const unsorted = async () => (await appsToday()).find((a) => a.min >= 15 && !a.ruled && a.kind === "other" && !SYSTEM.test(a.pkg)) ?? null;

const watchConfig = async () => JSON.stringify({ spec, apps: APPS, phone: PHONE, lines: NUDGE_LINES, rules: await loadRules() });
export async function watch(): Promise<boolean> {
  const ok = Number(Platform.Version) < 33 || (await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS!)) === "granted";
  if (ok) await Native.startWatch(await watchConfig());
  return ok;
}

export async function wipe(): Promise<void> {
  await Native.stopWatch(true);
  await clearAccount();
  // The look you chose isn't data about you: it stays, or the classic look would turn into the new one. So does this phone's
  // random id: with a new one, the days counted again after signing in would stand next to the old ones and count twice.
  const kept = (["look", "dim", "deviceId"] as const).map((k) => [k, Storage.getItemSync(k)] as const);
  await Storage.clearAsync();
  for (const [k, v] of kept) if (v) { Storage.setItemSync(k, v); if (k === "look") Native.setLook(v); else if (k === "dim") Native.setDim(v); }
}
