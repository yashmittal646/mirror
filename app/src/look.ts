import { useSyncExternalStore } from "react";
import Storage from "expo-sqlite/kv-store";
import { Native } from "./native";

/** The two looks the app can wear. Both are complete; the classic one is kept so you can always go back (You > Look). */
export type Look = "new" | "classic";
const subs = new Set<() => void>();
const read = (): Look => (Storage.getItemSync("look") === "classic" ? "classic" : "new");
let look: Look | undefined;

export function setLook(l: Look): void {
  look = l;
  void Storage.setItemAsync("look", l);
  // The nudge cards over other apps wear the same look (Card.kt).
  Native.setLook(l);
  for (const f of subs) f();
}
export const useLook = (): Look => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => (look ??= read()));
