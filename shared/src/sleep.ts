import { dayKey } from "./time.ts";

/**
 * One stretch asleep from Health Connect. `session` is when the whole sleep began, for spans that are one
 * stage of it. `source` is the app that recorded it (Samsung Health, Fitbit...). `staged` means it came
 * with sleep stages, which only a watch or ring can measure.
 */
export interface Asleep { start: number; end: number; session?: number; source?: string; staged?: boolean }
/**
 * A night's sleep and where it came from: typed in by you (wins), a watch through Health Connect (if switched on),
 * or Mirror's own estimate from when the phone's screen was off.
 */
export interface Sleep { min: number; from: "health" | "you" | "phone"; source?: string; start?: number; end?: number; wakes?: number; uncertain?: boolean }

const at = (ms: number, days: number, hour: number) => { const d = new Date(ms); d.setDate(d.getDate() + days); d.setHours(hour, 0, 0, 0); return d.getTime(); };

/** Time asleep in a set of spans, counting overlaps once. */
function minutes(list: Asleep[]): number {
  let ms = 0, until = 0;
  for (const s of [...list].sort((a, b) => a.start - b.start)) { ms += Math.max(0, s.end - Math.max(s.start, until)); until = Math.max(until, s.end); }
  return Math.min(1440, Math.round(ms / 60000));
}

/**
 * Minutes asleep per night. A night is sleep starting from 18:00 that day to noon the next, so naps are left out.
 * When several apps recorded the same night, one is used rather than mixing them: the one with sleep stages
 * (a watch or ring) first, then the one that recorded the most.
 */
export function sleepByDay(spans: Asleep[]): Record<string, { min: number; source: string }> {
  const nights = new Map<string, Map<string, Asleep[]>>();
  for (const s of spans) {
    if (!(s.end > s.start)) continue;
    const from = s.session ?? s.start, h = new Date(from).getHours(), noon = at(from, 0, 12);
    if (h >= 12 && h < 18) continue;
    const key = dayKey(h >= 18 ? noon : at(from, -1, 12)), src = s.source ?? "";
    const bySource = nights.get(key) ?? new Map<string, Asleep[]>();
    bySource.set(src, [...(bySource.get(src) ?? []), s]);
    nights.set(key, bySource);
  }
  const out: Record<string, { min: number; source: string }> = {};
  for (const [key, bySource] of nights) {
    const best = [...bySource].map(([source, list]) => ({ source, min: minutes(list), staged: list.some((x) => x.staged) }))
      .sort((a, b) => Number(b.staged) - Number(a.staged) || b.min - a.min)[0]!;
    out[key] = { min: best.min, source: best.source };
  }
  return out;
}
/** Nights are kept this long: enough for patterns, which need 10 or more. */
const KEEP_NIGHTS = 90;
/**
 * The nights to keep after working them out afresh. Android's log goes back about a week: nights before it begins (`logFrom`;
 * null when it couldn't be read) keep what was found then, or patterns would never gather enough nights. Nights the log still
 * covers from 18:00 on, as estimateSleep needs, follow the new estimate. `watch`: whether a watch's nights are wanted. Your own corrections always win.
 */
export function keepNights(saved: Record<string, Sleep>, fresh: Record<string, Sleep>, logFrom: number | null, watch: boolean, now: number): Record<string, Sleep> {
  const out = { ...fresh }, begins = logFrom === null ? null : dayKey(logFrom + 10 * 3600000), oldest = dayKey(now - KEEP_NIGHTS * 86400000);
  for (const [date, n] of Object.entries(saved)) if (n.from === "you" || (date >= oldest && !out[date] && (begins === null || date < begins) && (watch || n.from !== "health"))) out[date] = n;
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)));
}
/** The night just gone: yesterday's date until 18:00 and today's after. */
export function lastNight(now: number): string {
  return dayKey(at(now, new Date(now).getHours() >= 18 ? 0 : -1, 12));
}
/** "Last night" as people mean it: the night you woke up from. In the evening and after midnight the next one isn't over yet. */
export function finishedNight(now: number): string {
  const h = new Date(now).getHours();
  return dayKey(at(now, h < 4 ? -2 : -1, 12));
}
