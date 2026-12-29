import { View, Text } from "react-native";
import { Note, useWide } from "./kit";
import { FONT, hourName, MARK } from "./theme";

/** The hours of a Mirror day, from 4 am. */
export const HOURS = Array.from({ length: 24 }, (_, i) => (i + 4) % 24);
export interface Hour { study?: number; waste?: number; rest?: number; other?: number }
export const LAPTOP = "#ffc4b3";
const AXIS = [[2, "6 am"], [8, "noon"], [14, "6 pm"], [20, "midnight"]] as const;

/**
 * A day as 24 columns from 4 am: how high a column is says how much of that hour was used. Time-wasters stand on the floor, so
 * they compare at a glance, and have round ends, as in the eye. `now`: hours since 4 am. `top`: the minutes a full column stands for.
 */
export function DayBars({ hours, now, height = 68, top = 60, label }: { hours: Hour[]; now?: number; height?: number; top?: number; label: string }) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label}>
      <View style={{ height: height + (now === undefined ? 0 : 20), justifyContent: "flex-end" }}>
        <View style={{ height, flexDirection: "row", gap: 2, alignItems: "flex-end" }}>
          {hours.map((h, i) => {
            const all = (h.study ?? 0) + (h.waste ?? 0) + (h.rest ?? 0) + (h.other ?? 0), px = (m: number | undefined) => Math.max(3, ((m ?? 0) / top) * height), later = now !== undefined && i > now;
            return <View key={i} style={{ flex: 1, justifyContent: "flex-end", gap: 1.5 }}>
              {(["other", "rest", "study", "waste"] as const).map((k) => ((h[k] ?? 0) >= 0.5 ? <View key={k} style={{ height: px(h[k]), borderRadius: k === "waste" ? 7 : 2, backgroundColor: MARK[k], opacity: k === "other" ? 0.6 : 1 }} /> : null))}
              {all < 0.5 && !later ? <View style={{ height: 3, borderRadius: 1.5, backgroundColor: "#4a3870" }} /> : null}
            </View>;
          })}
        </View>
        {now === undefined ? null : <View pointerEvents="none" style={{ position: "absolute", left: `${(100 * now) / 24}%`, top: 0, bottom: 0, width: 0, alignItems: "center" }}>
          <View style={{ width: 40, alignItems: "center" }}><Text maxFontSizeMultiplier={1.1} style={{ fontFamily: FONT.bold, fontSize: 12, lineHeight: 16, color: "#ffffff" }}>now</Text></View><View style={{ width: 2, flex: 1, marginTop: 2, borderRadius: 1, backgroundColor: "#ffffff" }} />
        </View>}
      </View>
      <View style={{ height: 1.5, backgroundColor: "#4a3870", marginTop: 3 }} />
      <View style={{ height: 22 }}>{AXIS.map(([i, t]) => <Text key={t} maxFontSizeMultiplier={1.1} style={{ position: "absolute", top: 4, left: `${(100 * i) / 24}%`, fontFamily: FONT.body, fontSize: 12, lineHeight: 16, color: "#b9a9c9" }}>{t}</Text>)}</View>
    </View>
  );
}

/** Hours one under another, a bar and its minutes each. For a screen reader every line is one sentence. */
export function HourRows({ rows }: { rows: { h: number; label: string; bars: { color: string; min: number; round?: boolean }[]; right: { text: string; color?: string }[]; of?: number }[] }) {
  const wide = useWide();
  return <>{rows.map((r) => (
    <View key={r.h} accessible accessibilityLabel={`${hourName(r.h)}: ${r.label}`} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <Note style={{ width: wide(62) }}>{hourName(r.h)}</Note>
      <View style={{ flex: 1, height: 18, flexDirection: "row", gap: 2 }}>{r.bars.map((b, i) => (b.min >= 0.5 ? <View key={i} style={{ width: `${Math.max(3, Math.min(100, (100 * b.min) / (r.of ?? 60)) - 1)}%`, borderRadius: b.round ? 9 : 3, backgroundColor: b.color }} /> : null))}</View>
      {r.right.map((t, i) => <Note key={i} style={{ width: wide(r.right.length > 1 ? 48 : 96), textAlign: "right" }} color={t.color}>{t.text}</Note>)}
    </View>
  ))}</>;
}
