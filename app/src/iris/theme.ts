import { createContext, useContext, useSyncExternalStore } from "react";
import { AccessibilityInfo, Easing } from "react-native";
import Storage from "expo-sqlite/kv-store";
import { skinFor, type Skin } from "@mirror/shared";
import { Native } from "../native";

export { headline, moodFor, pattern, plainly, said, skinFor, type Mood, type Skin } from "@mirror/shared";

export const INK = "#17101f";
/** What the minutes went to. Drawn only on the dark of the iris, so a colour means one thing on every screen, day and night. */
export const MARK = { study: "#8f9aff", waste: "#ff6b4d", rest: "#7fe0a8", other: "#a08bb5", sleep: "#ffb0d0" };
export const FONT = { head: "AnybodyHead", num: "AnybodyNum", wide: "AnybodyWide", body: "SchibstedGrotesk_500Medium", bold: "SchibstedGrotesk_700Bold" };
export const OUT = Easing.bezier(0.16, 1, 0.3, 1);
export const GUTTER = 22;

// ---- Night colours: in the evening by themselves, or always, or never --------------------------------
export type Dim = "night" | "always" | "never";
const subs = new Set<() => void>();
let dim: Dim | undefined;
const readDim = (): Dim => { const v = Storage.getItemSync("dim"); return v === "always" || v === "never" ? v : "night"; };
export function setDim(d: Dim): void { dim = d; void Storage.setItemAsync("dim", d); Native.setDim(d); for (const f of subs) f(); }
export const useDim = (): Dim => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => (dim ??= readDim()));
const evening = () => { const h = new Date().getHours(); return h >= 20 || h < 6; };
export function useDark(): boolean {
  const d = useDim();
  return d === "always" || (d === "night" && evening());
}
export const SkinContext = createContext<Skin>(skinFor("plain", false));
export const useSkin = () => useContext(SkinContext);

// ---- Reduced motion ------------------------------------------------------------------------------------
export const motion = { still: false };
void AccessibilityInfo.isReduceMotionEnabled().then((r) => { motion.still = r; });
AccessibilityInfo.addEventListener("reduceMotionChanged", (r) => { motion.still = r; });

// ---- Words ---------------------------------------------------------------------------------------------
/** 45m, 1h 6m, or – when not measured. */
export const hm = (m: number | null | undefined): string => { if (m == null) return "–"; const r = Math.round(m); return r < 60 ? `${r}m` : r % 60 ? `${Math.floor(r / 60)}h\u00a0${r % 60}m` : `${r / 60}h`; };
/** The same for a screen reader. */
export const spoken = (m: number): string => { const all = Math.round(m), h = Math.floor(all / 60), r = all % 60; return [h ? `${h} hour${h === 1 ? "" : "s"}` : "", r || !h ? `${r} minute${r === 1 ? "" : "s"}` : ""].filter(Boolean).join(" "); };
export const clock = (t: number): string => { const d = new Date(t), h = d.getHours(); return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")}\u00a0${h < 12 ? "am" : "pm"}`; };
const some = (n: number, unit: string): string => { const r = Math.round(n); return `${r} ${unit}${r === 1 ? "" : "s"}`; };
export const ago = (t: number): string => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1410 ? `${some(m / 60, "hour")} ago` : `${some(m / 1440, "day")} ago`; };
export const dayName = (date: string, style: "short" | "long" | "weekday" = "short"): string => new Date(`${date}T12:00:00`).toLocaleDateString([], style === "long" ? { weekday: "long", day: "numeric", month: "long" } : { weekday: style === "weekday" ? "long" : "short" });
/** "22 Dec", in the phone's own order. */
export const dateName = (date: string): string => new Date(`${date}T12:00:00`).toLocaleDateString([], { day: "numeric", month: "short" });
/** "10 pm", "noon" and "midnight" for an hour of the clock. */
export const hourName = (h: number): string => (h % 24 === 0 ? "midnight" : h % 24 === 12 ? "noon" : `${h % 12 || 12}\u00a0${h % 24 < 12 ? "am" : "pm"}`);
/** "a", "a and b", "a, b and c". */
export const list = (all: string[]): string => (all.length < 2 ? all.join("") : `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`);

/** What "long scrolling" counts (the minutes above the threshold in shared/src/tracker.ts, not the whole stretch). */
export const LONG = "the time after the first 20 to 30 minutes in a row, sooner late at night";
