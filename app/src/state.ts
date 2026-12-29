import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AppState } from "react-native";
import Storage from "expo-sqlite/kv-store";
import Constants from "expo-constants";
import {
  buildReport, CloudError, dayKey, dayRows, deleteAccount, getVault, goalStreak, ownDays, finishedNight, latestPhoneUpdate, setUpVault, signIn, signOut, signUp, unlock, wasted, weeklyText,
  type DevicePacket, type Hours, type PhoneUpdate, type Piece, type Session, type Sleep, type Vault,
} from "@mirror/shared";
import {
  askSleep, clearAccount, CONFIG, deviceId, fetchCloudDays, freshAccount, loadAccount, loadCloudDays, loadDays, loadSitting, loadSleep, measure, offDays, offNow, phoneFree, saveAccount, saveRule, setRoad, setUseWatch,
  loadHours, sync, takeRemoved, typeSleep, unsorted, watchTimers, useWatch, visitsToday, watch, weekPieces, wipe, type Account, type CloudDays, type Kinds, type Sitting, type Visit,
} from "./data";
import { Native } from "./native";
import { makeReport, openBot, REPORTS_READY } from "./weekreport";

export type M = ReturnType<typeof useMirror>;
export const LIMITS = { min: 15, max: 300, step: 15 };
/** In the list of where today's time went: the laptop's share, and the small ones together. */
export const LAPTOP_SHARE = "On your laptop", OTHER_APPS = "Other apps";
const NO_DAYS: CloudDays = { at: 0, packets: [] }, NONE: never[] = [], AGAIN_MS = 15 * 60000;
/** Today as last counted, so the eye opens on what is known instead of on zero while Mirror counts again. No app names. */
const lastCount = (): { kinds: Kinds; pieces: Piece[] } | null => {
  try { const c = JSON.parse(Storage.getItemSync("lastCount") ?? "null"); return c?.day === dayKey(Date.now()) ? c : null; } catch { return null; }
};

/** Without internet, what's here stays, and there's nothing to say. */
const offline = (e: unknown): void => { if (!(e instanceof CloudError && e.status === 0)) throw e; };

/**
 * Everything the new look knows and can do, in one place: the screens only draw it.
 * The classic look (Main.tsx) keeps its own copy of this logic, so it stays exactly as it was; a fix to how the app
 * behaves goes in both until one look is dropped.
 */
export function useMirror() {
  const [ready, setReady] = useState(false), [inside, setInside] = useState(false), [setupDone, setSetupDone] = useState(true), [touring, setTouring] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [measured, setMeasured] = useState(false);
  // Account
  const [account, setAccount] = useState<Account | null>(null), [session, setSession] = useState<Session | null>(null), [vault, setVault] = useState<Vault | null>(null), [made, setMade] = useState<{ phrase: string; key: string } | null>(null);
  const [cloud, setCloud] = useState(NO_DAYS), [synced, setSynced] = useState(0), cloudAt = useRef(0);
  cloudAt.current = cloud.at;
  // What this phone measured
  const [access, setAccess] = useState(false), [days, setDays] = useState<DevicePacket[]>([]), [sleep, setSleep] = useState<Record<string, Sleep>>({}), [sitting, setSitting] = useState<Sitting>({ base: null, log: [] });
  // `day`: which day the next three are of.
  const [before] = useState(lastCount), [day, setDay] = useState(before ? dayKey(Date.now()) : ""), [lastKinds, setKinds] = useState<Kinds | null>(before?.kinds ?? null), [lastPieces, setPieces] = useState<Piece[]>(before?.pieces ?? NONE), [lastVisits, setVisits] = useState<Visit[]>(NONE);
  const [shapes, setShapes] = useState<{ date: string; pieces: Piece[] | null }[]>([]), [hours, setHours] = useState<Hours>({});
  const [ask, setAsk] = useState<Awaited<ReturnType<typeof unsorted>>>(null);
  const [rest, setRest] = useState(() => ({ until: Native.breakUntil(), left: Native.breakLeft() })), [off, setOff] = useState<ReturnType<typeof offNow>>(null), [offToday, setOffToday] = useState(0), [free, setFree] = useState<{ from: number; to: number }[]>([]);
  // Settings
  const [live, setLive] = useState(false), [evening, setEveningOn] = useState(true), [weekly, setWeeklyOn] = useState(true), [watchSleep, setWatchSleepOn] = useState(false), [limit, setLimitMin] = useState(60);
  const [can, setCan] = useState({ overlay: false, media: false, alerts: true, lock: true, road: false, voice: "plain" });
  const [update, setUpdate] = useState<PhoneUpdate | null>(null);

  // One job at a time: refresh tokens are single-use. `wait`: something you pressed, so it waits its turn instead of being dropped.
  // `quiet`: nothing you pressed, so what the last thing you pressed had to say stays on the screen.
  const running = useRef<Promise<void> | null>(null);
  const attempt = useCallback(async (fn: () => Promise<void>, wait = false, quiet = false) => {
    while (running.current) { if (!wait) return; await running.current; }
    const job = (async () => {
      setBusy(true);
      if (!quiet) setError("");
      try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); }
      running.current = null;
      setBusy(false);
    })();
    running.current = job;
    await job;
  }, []);

  const remeasure = useCallback(async () => {
    setAccess(Native.hasUsageAccess());
    setLive(Native.watchOn());
    const of = dayKey(Date.now()), m = await measure();
    setDay(of); setDays(m.days); setSleep(m.sleep); setKinds(m.kinds); setPieces(m.pieces ?? NONE);
    if (m.kinds) void Storage.setItemAsync("lastCount", JSON.stringify({ day: of, kinds: m.kinds, pieces: m.pieces ?? NONE }));
    setWatchSleepOn(await useWatch());
    setOff(offNow()); setOffToday(offDays()[dayKey(Date.now())] ?? 0); setEveningOn(Native.eveningAsk()); setWeeklyOn(Native.reportOn());
    // In the evening, with little study today: the stretches the phone sat unused, unless already answered today.
    const hour = new Date().getHours(), answered = (await Storage.getItemAsync("offReviewed")) === dayKey(Date.now());
    setFree(Native.eveningAsk() && (hour >= 20 || hour < 4) && !answered && (m.kinds?.study ?? 0) < 60 ? await phoneFree().catch(() => []) : []);
    // App names come from Android and stay on this screen.
    setVisits(m.kinds ? await visitsToday().catch(() => []) : []);
    setAsk(m.kinds ? await unsorted() : null);
    setRest({ until: Native.breakUntil(), left: Native.breakLeft() });
    setCan({ overlay: Native.canOverlay(), media: Native.canSeeMedia(), alerts: Native.alertsOn(), lock: Native.lockOn(), road: Native.roadOn(), voice: Native.voice() });
    setSitting(await loadSitting());
    setMeasured(true);
    if (m.problem) setError(m.problem);
    return m.days;
  }, []);

  /** Removed on the website: signed out here, and says why, once. A sync in the background may have found out. */
  const removed = useCallback(async () => {
    const why = await takeRemoved();
    if (why) { setAccount(null); setCloud(NO_DAYS); setSynced(0); setError(why); }
  }, []);
  // What the last sync that failed had to say: the next one that works takes it back.
  const failed = useRef("");
  const syncing = useCallback(async <T,>(fn: () => Promise<T>): Promise<T> => {
    try { const got = await fn(); setError((e) => (e === failed.current ? "" : e)); return got; }
    catch (e) { failed.current = e instanceof Error ? e.message : ""; await removed(); throw e; }
  }, [removed]);
  const syncNow = useCallback(async (a: Account) => {
    const own = await remeasure();
    const got = await syncing(async () => { const next = await sync(a, own); setAccount(next); return fetchCloudDays(next); });
    setCloud(got);
    setSynced(got.at);
    if (got.unreadable) setError(failed.current = got.unreadable === 1 ? "1 synced day couldn't be read, so it's left out." : `${got.unreadable} synced days couldn't be read, so they're left out.`);
  }, [remeasure, syncing]);

  useEffect(() => {
    void attempt(async () => {
      const a = await loadAccount();
      setAccount(a);
      await removed();
      setInside(!!a || (await Storage.getItemAsync("entered")) === "1");
      // People who used Mirror before the guided setup existed (usage access already on) skip it.
      setSetupDone((await Storage.getItemAsync("setupDone")) === "1" || Native.hasUsageAccess());
      setLimitMin(Number(await Storage.getItemAsync("goal")) || 60);
      // What was known last time shows at once, also without internet; the count and the sync below bring it up to date.
      setDays(await loadDays()); setSleep(await loadSleep());
      if (a) { const c = await loadCloudDays(); setCloud(c); setSynced(c.at); }
      setReady(true);
      if (Native.watchOn() && Native.hasUsageAccess() && !(await watch())) await Native.stopWatch(false);
      if (a) await syncNow(a); else await remeasure();
      // A background sync may be newer than any in this session.
      const auto = Number(await Storage.getItemAsync("lastAutoSync"));
      if (a && auto > Date.now() - 86400000) setSynced((l) => Math.max(l, auto));
    });
    const sub = AppState.addEventListener("change", (st) => {
      if (st === "active") void attempt(async () => {
        if (Native.watchOn() && Native.cameraPaused()) await watch();
        await removed();
        // What your other devices sent since, at most every 15 minutes.
        const a = Date.now() - cloudAt.current > AGAIN_MS ? await loadAccount() : null;
        if (a) await syncNow(a).catch(offline); else await remeasure();
      }, true, true); // waits for the upload from when you left, if that's still running
      // Leaving the app: send today's numbers now, so the laptop and website are current.
      if (st === "background") void attempt(async () => { const a = await loadAccount(); if (a) await syncing(async () => setAccount(await sync(a, await loadDays()))).catch(offline); }, false, true);
    });
    return () => sub.remove();
  }, [attempt, remeasure, removed, syncing, syncNow]);

  useEffect(() => watchTimers(() => void attempt(async () => { await remeasure(); }, true, true)), [attempt, remeasure]);

  // "Update available": the latest GitHub release, checked at most every 12 hours; "Not now" hides that version.
  useEffect(() => {
    const check = async () => {
      const at = Number(await Storage.getItemAsync("updateAt")), skip = await Storage.getItemAsync("updateSkip");
      let u = JSON.parse((await Storage.getItemAsync("update")) ?? "null") as PhoneUpdate | null;
      if (!(at > Date.now() - 12 * 3600000)) { u = await latestPhoneUpdate(Constants.expoConfig?.version ?? "0.0.0"); await Storage.setItemAsync("updateAt", String(Date.now())); await Storage.setItemAsync("update", JSON.stringify(u)); }
      setUpdate(u && u.version !== skip ? u : null);
    };
    void check().catch(() => {});
    const sub = AppState.addEventListener("change", (st) => { if (st === "active") void check().catch(() => {}); });
    return () => sub.remove();
  }, []);

  // ---- Worked out from the above -----------------------------------------------------------------------
  const now = Date.now(), todayKey = dayKey(now), today = days.find((d) => d.date === todayKey);
  // With Mirror left open past 4 am, what was counted before is yesterday's: today starts empty and is counted again.
  const isToday = day === todayKey, kinds = isToday ? lastKinds : null, pieces = isToday ? lastPieces : NONE, visits = isToday ? lastVisits : NONE;
  useEffect(() => { if (day && !isToday && !running.current) void refresh(); }, [isToday]);
  // This phone's own totals show at once, even before they sync.
  const packets = ownDays(cloud.packets, days);
  const rows = dayRows(packets), report = buildReport(packets, false);
  const night = sleep[finishedNight(now)];
  const nudged = rows.find((r) => r.date === todayKey)?.all;
  const patternNights = report.nights.filter((n) => n.sleepMin !== null && n.laptopLateMin !== null && n.phoneLateMin !== null).length;

  // Where today's wasted time went: this phone's apps, then what the other devices reported, so it adds up to the total.
  const stays = new Map<string, { name: string; min: number }>();
  for (const v of visits) if (v.kind === "waste") stays.set(v.pkg, { name: v.name, min: (stays.get(v.pkg)?.min ?? 0) + (v.end - v.start) / 60000 });
  const apps = [...stays].map(([pkg, a]) => ({ pkg, name: a.name, min: Math.round(a.min) })).filter((a) => a.min > 0).sort((a, b) => b.min - a.min), shown = apps.slice(0, 4);
  const away = Math.round(kinds?.away?.waste ?? 0), others = apps.slice(4).reduce((a, x) => a + x.min, 0);
  // `pkg` only for this phone's apps: those can be corrected here.
  const top: { pkg?: string; name: string; min: number }[] = [...shown, ...(others ? [{ name: OTHER_APPS, min: others }] : []), ...(away ? [{ name: LAPTOP_SHARE, min: away }] : [])];

  // What the phone's nudges may mention: your limit, today's wasted time on all devices, last night's sleep.
  const usedToday = wasted(nudged), lastSleep = night?.min ?? 0, streak = goalStreak(rows.filter((r) => r.date < todayKey), limit).streak;
  useEffect(() => {
    Native.setNudgeFacts(JSON.stringify({ day: todayKey, goal: limit, ...(usedToday !== null ? { used: usedToday } : {}), sleepMin: lastSleep, streak, weekly: weeklyText(rows, todayKey) }));
  }, [todayKey, usedToday, lastSleep, limit, streak, packets.length]);

  // The weekly report on WhatsApp (paused): built here, sent through the bot. The Sunday card asks for it by opening the app.
  const getReport = () => attempt(async () => { const r = await makeReport(account, packets, sleep, limit); if ("error" in r) throw new Error(r.error); await openBot(r.code); });
  const reportNow = useRef(getReport);
  reportNow.current = getReport;
  useEffect(() => {
    if (!ready || !REPORTS_READY) return;
    const check = () => { if (Native.takeReportAsk()) void reportNow.current(); };
    check();
    const sub = AppState.addEventListener("change", (st) => { if (st === "active") check(); });
    return () => sub.remove();
  }, [ready]);

  // ---- What the screens can ask for ----------------------------------------------------------------------
  /** After something you pressed; `refresh` is for the rest, and leaves what the app said standing. */
  const recount = () => attempt(async () => { await remeasure(); }, true);
  const refresh = () => attempt(async () => { await remeasure(); }, true, true);
  const rested = () => setRest({ until: Native.breakUntil(), left: Native.breakLeft() });
  const link = async (key: string) => {
    const a: Account = { session: session!, key, deviceId: await deviceId() };
    await saveAccount(a);
    setAccount(a);
    setSession(null); setVault(null); setMade(null);
    await syncNow(a);
  };
  const leave = async (all: boolean) => {
    if (all) { await wipe(); setDays([]); setSleep({}); setSitting({ base: null, log: [] }); setLive(false); setDay(""); setPieces(NONE); setVisits(NONE); setShapes([]); setHours({}); setKinds(null); setMeasured(false); setLimitMin(60); } else await clearAccount();
    setAccount(null); setCloud(NO_DAYS); setSynced(0);
    if (all) setInside(false);
  };
  const confirm = (title: string, text: string, yes: string, fn: () => Promise<void>) =>
    Alert.alert(title, text, [{ text: "Cancel", style: "cancel" }, { text: yes, style: "destructive", onPress: () => void attempt(fn, true) }]);
  const set = (k: Partial<typeof can>) => setCan((c) => ({ ...c, ...k }));

  return {
    ready, inside, setupDone, touring, busy, error, measured: measured && isToday, update,
    account, session, vault, made, synced, cloudAt: cloud.at,
    access, days, today, sleep, night, sitting, setSitting,
    kinds, pieces, visits, shapes, hours, top, ask, rest, off, offToday: isToday ? offToday : 0, free: isToday ? free : NONE, packets, rows, report, nudged, patternNights, streak,
    live, evening, weekly, watchSleep, limit, can,
    clearError: () => setError(""), say: setError, attempt, refresh,
    enter: () => { setInside(true); void Storage.setItemAsync("entered", "1"); if (!measured) void recount(); },
    finishSetup: () => { setSetupDone(true); setLive(Native.watchOn()); void Storage.setItemAsync("setupDone", "1"); void Storage.getItemAsync("tourDone").then((v) => setTouring(v !== "1")); void recount(); },
    runSetup: () => setSetupDone(false),
    startTour: () => setTouring(true),
    endTour: () => { setTouring(false); void Storage.setItemAsync("tourDone", "1"); },
    skipUpdate: () => { if (update) void Storage.setItemAsync("updateSkip", update.version); setUpdate(null); },
    /** The past week's shapes are a bigger read, so only the Week screen asks. */
    loadShapes: useCallback(() => { void weekPieces().then(setShapes).catch(() => {}); void loadHours().then(setHours).catch(() => {}); }, []),

    // Account
    signIn: (email: string, password: string, create: boolean) => attempt(async () => {
      const n = await (create ? signUp : signIn)(CONFIG, email.trim(), password), v = await getVault(CONFIG, n);
      if (!v) setMade(await setUpVault(CONFIG, n));
      setSession(n); setVault(v);
    }),
    wordsSaved: () => attempt(() => link(made!.key)),
    unlock: (words: string) => attempt(async () => link(await unlock(session!, vault!, words))),
    otherAccount: () => { setSession(null); setVault(null); },
    syncNow: () => attempt(() => syncNow(account!)),
    signOut: () => attempt(async () => { const s = account!.session; await leave(false); await signOut(CONFIG, s).catch(() => {}); await remeasure(); }),
    wipe: () => confirm("Wipe this phone?", "Deletes Mirror's data here and signs out. Cloud records stay. If usage access stays on, the last few days can be counted again.", "Wipe", () => leave(true)),
    deleteAccount: () => confirm("Delete your account?", "Deletes every record on the server. This cannot be undone.", "Delete", async () => { await deleteAccount(CONFIG, (await freshAccount(account!)).session); await leave(false); await remeasure(); }),
    getReport, reportsReady: REPORTS_READY,

    // Today
    startBreak: (min: number) => { Native.startBreak(min); rested(); void recount(); },
    endBreak: () => { Native.endBreak(); rested(); void recount(); },
    startOff: () => { Native.offStart(); setOff(offNow()); void recount(); },
    stopOff: () => { Native.offStop(); setOff(offNow()); void recount(); },
    stillStudying: () => { Native.offOk(); setOff(offNow()); void recount(); },
    /** Adds off-screen study afterwards; returns what happened, in words. */
    addOff: (yesterday: boolean, min: number): string => {
      const day = yesterday ? "yesterday" : "today", used = (yesterday ? days.find((d) => d.date === dayKey(Date.now() - 86400000)) : today)?.screenMin ?? 0, added = Native.offAdd(yesterday, min, used);
      void recount();
      return added === min ? `Added ${added} minutes to ${day}.` : added ? `Added ${added} minutes to ${day}. More doesn't fit: the most is 12 hours a day, and never more than your time off the phone.` : `Nothing added. ${yesterday ? "Yesterday" : "Today"} is full: the most is 12 hours a day, and never more than your time off the phone.`;
    },
    /** The evening question: count the ticked stretches (or none of them). */
    answerFree: (picked: number[]): string => {
      const min = free.filter((f) => picked.includes(f.from)).reduce((a, f) => a + Math.round((f.to - f.from) / 60000), 0), added = min ? Native.offAdd(false, min, today?.screenMin ?? 0) : 0;
      // Answered: noted and gone at once, so it can't be counted twice.
      Storage.setItemSync("offReviewed", dayKey(Date.now()));
      setFree(NONE);
      void recount();
      return min ? `Counted ${added} minutes of off-screen study today.` : "";
    },
    sortApp: (pkg: string, kind: "study" | "waste" | "other" | "auto") => attempt(async () => { await saveRule(pkg, kind); await remeasure(); }, true),
    keepSleep: (min: number | null) => attempt(async () => { await typeSleep(min); await remeasure(); }, true),

    // Settings
    setLimit: (min: number) => { const v = Math.max(LIMITS.min, Math.min(LIMITS.max, min)); setLimitMin(v); void Storage.setItemAsync("goal", String(v)); },
    setLive: (on: boolean) => attempt(async () => { if (on) { const ok = await watch(); setLive(ok); if (!ok) throw new Error("Allow notifications for Mirror in Android settings."); } else { await Native.stopWatch(false); setLive(false); } }),
    setVoice: (voice: string) => { Native.setVoice(voice); set({ voice }); },
    setEvening: (on: boolean) => { Native.setEveningAsk(on); setEveningOn(on); },
    setWeekly: (on: boolean) => { Native.setReportOn(on); setWeeklyOn(on); },
    setAlerts: (on: boolean) => { Native.setAlerts(on); set({ alerts: on }); },
    setLock: (on: boolean) => { Native.setLockOn(on); set({ lock: on }); },
    setRoad: (on: boolean) => attempt(async () => { if (!(await setRoad(on))) throw new Error("Allow Physical activity and precise Location for Mirror in Android settings."); set({ road: on }); }),
    setWatchSleep: (on: boolean) => attempt(async () => { if (on && !Native.sleepAllowed() && (await askSleep()) !== "granted") throw new Error("Allow Mirror in Android's Health Connect settings."); await setUseWatch(on); setWatchSleepOn(on); await remeasure(); }),
  };
}
