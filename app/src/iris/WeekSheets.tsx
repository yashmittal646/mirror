import { useEffect, useState, type ReactNode } from "react";
import { ScrollView, Text, useWindowDimensions, View, type GestureResponderEvent } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";
import { clock as dayClock, dayKey, desk, deviceGap, faceSummary, hourAverages, phoneUse, sleepSummary, wasted, wasteKinds, week, worstBest, type DayRow, type PostureNudge, type sleepCost, type SleepNight } from "@mirror/shared";
import { postureLog } from "../autolook";
import { HOURS, HourRows, LAPTOP } from "./charts";
import { Body, Dot, Glass, Head, Note, Num, Pill, Row, Share, Sheet, useWide } from "./kit";
import { clock, dateName, dayName, FONT, hm, hourName, INK, LONG, MARK, said, skinFor, SkinContext, spoken, type Skin } from "./theme";
import { inTen, kindName, Nights } from "./Week";

interface P { open: boolean; onClose: () => void; skin: Skin }
const Dark = ({ children, style }: { children: ReactNode; style?: object }) => <SkinContext.Provider value={skinFor("plain", true)}><Glass style={style}>{children}</Glass></SkinContext.Provider>;
const Legend = ({ items, limit }: { items: [string, string][]; limit: number }) => <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 18, rowGap: 4 }}>{items.map(([color, name]) => <View key={name} style={{ flexDirection: "row", alignItems: "center", gap: 7 }}><Dot color={color} /><Note>{name}</Note></View>)}<View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}><View style={{ width: 20, height: 3, borderRadius: 2, backgroundColor: "#ffd447" }} /><Note>{`your limit, ${hm(limit)}`}</Note></View></View>;
/** Two numbers side by side, with what they are underneath. */
const Pair = ({ items }: { items: [value: string, name: string, say?: string][] }) => <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 18 }}>{items.map(([v, name, say]) => <View key={name} accessible accessibilityLabel={`${say ?? v} ${name}`} style={{ width: "50%", paddingRight: 14 }}><Num size={32}>{v}</Num><Note>{name}</Note></View>)}</View>;

/** A cell of a table: what it shows, and what a screen reader says. */
interface Cell { t: string; say: string }
const mins = (m: number | null | undefined): Cell => ({ t: hm(m), say: m == null ? "not measured" : spoken(m) });
const num = (n: number | null | undefined): Cell => ({ t: n == null ? "–" : String(n), say: n == null ? "not measured" : String(n) });
const share = (part: number | null | undefined, all: number | null | undefined): Cell => (all ? { t: `${Math.round((100 * (part ?? 0)) / all)}%`, say: `${Math.round((100 * (part ?? 0)) / all)} per cent` } : { t: "–", say: "not measured" });
const at = (m: number | null | undefined): Cell => { const t = m == null ? "–" : said(dayClock(m)); return { t, say: m == null ? "not measured" : t }; };
/** Rows of numbers; wide ones scroll sideways, and a screen reader hears each day as one sentence. */
function Table({ head, rows, first = "Day" }: { head: string[]; rows: { name: string; full?: string; cells: Cell[] }[]; first?: string }) {
  const s = skinFor("plain", true), wide = useWide(), word = (v: string, i: number, top = false) => <Text key={i} style={{ width: wide(i === 0 ? 92 : 84), fontFamily: top || i === 0 ? FONT.bold : FONT.body, fontSize: 14, lineHeight: 19, color: top ? s.dim : "#ffe1ec", paddingVertical: 9, paddingRight: 8 }}>{v}</Text>;
  return (
    <Dark style={{ paddingHorizontal: 0, paddingVertical: 8 }}><ScrollView horizontal showsHorizontalScrollIndicator persistentScrollbar contentContainerStyle={{ paddingHorizontal: 20 }}><View>
      <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ flexDirection: "row", alignItems: "flex-end", borderBottomWidth: 1.5, borderColor: s.line }}>{[first, ...head].map((h, i) => word(h, i, true))}</View>
      {rows.map((r, j) => <View key={r.name} accessible accessibilityLabel={`${r.full ?? r.name}. ${r.cells.map((c, i) => `${head[i]}: ${c.say}`).join(". ")}`} style={{ flexDirection: "row", borderBottomWidth: j === rows.length - 1 ? 0 : 1, borderColor: s.line }}>{[r.name, ...r.cells.map((c) => c.t)].map((v, i) => word(v, i))}</View>)}
    </View></ScrollView></Dark>
  );
}
const newest = (rows: DayRow[], cells: (r: DayRow) => Cell[]) => [...rows].reverse().map((r) => ({ name: `${dayName(r.date)} ${dateName(r.date)}`, full: dayName(r.date, "long"), cells: cells(r) }));

/** Every night: when, how long, and how it was worked out. */
export function NightsSheet({ nights, lateMin, use, cost, ...p }: P & { nights: SleepNight[]; lateMin: number | null; use: ReturnType<typeof phoneUse>; cost: ReturnType<typeof sleepCost> }) {
  const sl = sleepSummary(nights.slice(-7)), from: Record<string, string> = { phone: "Estimated from your phone", health: "From your watch", you: "Typed in by you" }, [all, setAll] = useState(false), listed = [...nights].reverse().slice(0, all ? undefined : 14);
  const late = cost && cost.worst !== null ? cost.hours.find((h) => h.hour === cost.worst)! : null;
  return (
    <Sheet {...p} title="Every night">
      {sl ? <>
        {sl.avgBed && sl.avgWake ? <Pair items={[[said(sl.avgBed), "asleep, on average"], [said(sl.avgWake), "awake, on average"]]} /> : null}
        {sl.bedtimeSpread !== null ? <Body>{sl.bedtimeSpread < 30 ? `Your bedtime is steady: it moves by about ${sl.bedtimeSpread} minutes.` : `Your bedtime moves by about ${spoken(sl.bedtimeSpread)} from night to night. Under 30 minutes is steady.`}</Body> : null}
        <Body>{`Shortest: ${hm(sl.shortest.min)}, ${dayName(sl.shortest.date, "long")}. Longest: ${hm(sl.longest.min)}, ${dayName(sl.longest.date, "long")}.`}</Body>
      </> : null}
      {lateMin !== null ? <Body>{`${hm(lateMin)} on screens after 11 pm in the last 7 days${use.days ? `, and the phone was used past midnight on ${use.pastMidnight} of ${use.days} nights` : ""}.`}</Body> : null}
      {late ? <Body>{`On your shorter nights you scrolled more between ${hourName(late.hour)} and ${hourName((late.hour + 1) % 24)}: ${late.short} minutes, against ${late.other} on the others. That's over ${cost!.nights.length} nights: linked, not proven.`}</Body> : null}
      <Dark><Nights nights={nights.slice(-14)} /></Dark>
      <View>{listed.map((n, i) => <Row key={n.date} last={i === listed.length - 1} title={dayName(n.date, "long")} note={`${n.start !== undefined && n.end !== undefined ? `${clock(n.start)} to ${clock(n.end)}. ` : ""}${from[n.from] ?? ""}`} value={hm(n.min)} spoken={spoken(n.min)} />)}</View>
      {nights.length > listed.length ? <Pill soft title={`Show all ${nights.length} nights`} onPress={() => setAll(true)} /> : null}
    </Sheet>
  );
}

/** Two weeks of days, the phone below and the laptop above. The columns are thin, so any touch picks the nearest one. */
export function FortnightSheet({ rows, limit, end, ...p }: P & { rows: DayRow[]; limit: number; end: string }) {
  const { width: W } = useWindowDimensions(), [pick, setPick] = useState<number | null>(null), days = rows.map((r) => ({ date: r.date, phone: wasted(r.phone) ?? 0, laptop: wasted(r.laptop) ?? 0, all: wasted(r.all) ?? 0, study: r.all.studyMin ?? null }));
  const width = W - 44 - 40, H = 150, n = Math.max(7, days.length), col = width / n, bar = Math.min(26, col - 5), top = Math.max(limit * 1.15, 30, ...days.map((d) => d.phone + d.laptop)), px = (m: number) => (m / top) * (H - 8), at = pick !== null && days[pick] ? pick : days.length - 1, d = days[at], two = deviceGap(rows), x0 = (width - col * days.length) / 2;
  const both = days.some((x) => x.laptop > 0), name = (date: string) => (date === end ? "Today so far" : dayName(date, "long")), touch = (e: GestureResponderEvent) => { const x = e.nativeEvent.locationX; if (Number.isFinite(x)) setPick(Math.max(0, Math.min(days.length - 1, Math.floor((x - x0) / col)))); };
  const step = (by: number) => setPick(Math.max(0, Math.min(days.length - 1, at + by)));
  return (
    <Sheet {...p} title="The last 14 days">
      {two ? <Body>{`${hm(two.perDay)} more long scrolling a day on your ${two.more} than on your ${two.more === "phone" ? "laptop" : "phone"}.`}</Body> : null}
      {d ? <Dark>
        <View accessibilityLiveRegion="polite" accessible><Head size={22} color="#ffffff">{name(d.date)}</Head><Note color="#d8c9e6">{`${hm(d.all)} on time-wasters${both ? `: phone ${hm(d.phone)}, laptop ${hm(d.laptop)}` : ""}${d.study !== null ? `. ${hm(d.study)} studied` : ""}.`}</Note></View>
        <View accessible accessibilityRole="adjustable" accessibilityLabel="Time on time-wasters, day by day" accessibilityValue={{ text: `${name(d.date)}: ${spoken(d.all)}, ${d.all > limit ? "over" : "within"} your limit` }} accessibilityActions={[{ name: "increment" }, { name: "decrement" }]} onAccessibilityAction={(e) => step(e.nativeEvent.actionName === "increment" ? 1 : -1)}
          onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderGrant={touch} onResponderMove={touch} style={{ height: H + 24 }}>
          <View pointerEvents="none"><Svg width={width} height={H}>
            <Rect x={x0 + col * at} y={0} width={col} height={H} rx={9} fill="#33264b" />
            {days.map((x, i) => { const left = x0 + col * i + (col - bar) / 2, a = Math.max(x.phone ? 3 : 0, px(x.phone)), b = Math.max(x.laptop ? 3 : 0, px(x.laptop)), r = Math.min(bar / 2, 7); return [
              a ? <Rect key={`p${x.date}`} x={left} y={H - a} width={bar} height={a} rx={Math.min(r, a / 2)} fill={MARK.waste} /> : null,
              b ? <Rect key={`l${x.date}`} x={left} y={H - a - b - (a ? 2 : 0)} width={bar} height={b} rx={Math.min(r, b / 2)} fill={LAPTOP} /> : null]; })}
            <Path d={`M0 ${H - px(limit)}H${width}`} stroke={INK} strokeWidth={6} /><Path d={`M0 ${H - px(limit)}H${width}`} stroke="#ffd447" strokeWidth={2.5} />
          </Svg>
          <View style={{ flexDirection: "row", paddingLeft: x0, marginTop: 5 }}>{days.map((x, i) => <Text key={x.date} maxFontSizeMultiplier={1.1} numberOfLines={1} style={{ width: col, textAlign: "center", fontFamily: i === at ? FONT.bold : FONT.body, fontSize: 12, lineHeight: 16, color: i === at ? "#ffffff" : "#b9a9c9" }}>{dayName(x.date).slice(0, 1)}</Text>)}</View></View>
        </View>
        <Legend limit={limit} items={both ? [[MARK.waste, "phone"], [LAPTOP, "laptop"]] : [[MARK.waste, "time-wasters"]]} />
      </Dark> : null}
      <Table head={["Time-wasters", "Phone", "Laptop", "Studied"]} rows={newest(rows, (r) => [mins(wasted(r.all)), mins(wasted(r.phone)), mins(wasted(r.laptop)), mins(r.all.studyMin)])} />
    </Sheet>
  );
}

export function StudyWeekSheet({ rows, w, ...p }: P & { rows: DayRow[]; w: ReturnType<typeof week> }) {
  const kinds = wasteKinds(rows), study = w.studyMin ?? 0, waste = w.doomMin ?? 0, all = Math.max(1, study + waste), listed = kinds ? Object.entries(kinds).filter(([, v]) => v >= 1).sort((a, z) => z[1] - a[1]) : [];
  return (
    <Sheet {...p} title={"Study and\ntime-wasters"}>
      <Dark>
        <View accessible accessibilityLabel={`${spoken(study)} studied, ${spoken(waste)} on time-wasters, in the last ${rows.length} days`} style={{ gap: 12 }}>
          <View style={{ flexDirection: "row", height: 30, gap: 3 }}><View style={{ flex: study / all, borderRadius: 4, backgroundColor: MARK.study }} /><View style={{ flex: waste / all, borderRadius: 15, backgroundColor: MARK.waste }} /></View>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}><View><Num size={26} color={MARK.study}>{hm(study)}</Num><Note>studied</Note></View><View style={{ alignItems: "flex-end" }}><Num size={26} color={MARK.waste}>{hm(waste)}</Num><Note>on time-wasters</Note></View></View>
        </View>
        <Note>{`In the last ${rows.length === 1 ? "full day" : `${rows.length} full days`}, all devices together.`}</Note>
      </Dark>
      {listed.length ? <View style={{ gap: 12 }}><Head size={22}>What kind of time-wasters</Head>{listed.map(([k, v]) => <View key={k} accessible accessibilityLabel={`${kindName[k] ?? k}: ${spoken(v)}`} style={{ gap: 7 }}><View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10 }}><Body bold style={{ flex: 1 }}>{kindName[k] ?? k}</Body><Num size={19}>{hm(v)}</Num></View><Share of={listed[0]![1]} value={v} /></View>)}</View> : null}
      <Table head={["Studied", "Time-wasters", "Laptop study", "Phone study"]} rows={newest(rows, (r) => [mins(r.all.studyMin), mins(wasted(r.all)), mins(r.laptop?.studyMin), mins(r.phone?.studyMin)])} />
      <Note>As Mirror sorted them. You can correct an app under You, Study or time-waster.</Note>
    </Sheet>
  );
}

export function UnlockSheet({ rows, use, nudges, ...p }: P & { rows: DayRow[]; use: ReturnType<typeof phoneUse>; nudges: { shown: number; worked: number } | null }) {
  const items: [string, string][] = [...(use.pickups !== null ? [[String(use.pickups), "unlocks a day"] as [string, string]] : []), [String(nudges?.shown ?? 0), "reminders in these days"], ...(use.first !== null ? [[said(dayClock(use.first)), "first use, on average"] as [string, string]] : []), ...(use.last !== null ? [[said(dayClock(use.last)), "last use, on average"] as [string, string]] : [])];
  return (
    <Sheet {...p} title="Unlocks and reminders">
      <Pair items={items} />
      <Body>{nudges?.shown ? `After ${nudges.worked} of ${nudges.shown} reminders, you were studying within 3 minutes.` : "No reminders in these days."}</Body>
      <Table head={["Unlocks", "First use", "Last use", "Reminders", "Back to study"]} rows={newest(rows, (r) => [num(r.phone?.pickups), at(r.phone?.firstUse), at(r.phone?.lastUse), num(r.all.nudges), num(r.all.nudgeBack)])} />
    </Sheet>
  );
}

export function PostureWeekSheet({ rows, ...p }: P & { rows: DayRow[] }) {
  const [log, setLog] = useState<PostureNudge[]>([]);
  useEffect(() => { if (p.open) void postureLog().then(setLog); }, [p.open]);
  const l = desk(rows, "laptop"), f = desk(rows, "phone"), sentences = [l?.slouchPct != null ? `At the laptop you sat well ${inTen(100 - l.slouchPct)}.` : "", f?.slouchPct != null ? `With the phone, ${inTen(100 - f.slouchPct)}.` : ""].filter(Boolean).join(" ");
  const items: [string, string, string?][] = [[String(rows.reduce((a, r) => a + (r.all.postureNudges ?? 0), 0)), "posture reminders"]];
  if (l?.breaks != null) items.push([String(l.breaks), "times you got up from the desk"]);
  if (l) items.push([hm(l.minutes), "seen at the laptop", spoken(l.minutes)]);
  if (l?.blinks != null || f?.blinks != null) items.push([String(l?.blinks ?? f?.blinks), "blinks a minute"]);
  return (
    <Sheet {...p} title="How you sat">
      {sentences ? <Body size={18} bold>{sentences}</Body> : null}
      <Pair items={items} />
      <Table head={["Reminders", "At the desk", "Slouching, laptop", "Slouching, phone", "Got up", "Blinks a minute"]} rows={newest(rows, (r) => [num(r.all.postureNudges), mins(r.laptop?.presenceMin), share(r.laptop?.slouchMin, r.laptop?.presenceMin), share(r.phone?.slouchMin, r.phone?.presenceMin), num(r.laptop?.breaks), num(r.all.blinkPerMin)])} />
      <Head size={22}>Posture reminders on this phone</Head>
      {log.length ? <View>{[...log].reverse().slice(0, 15).map((x, i, all) => <Row key={x.at} last={i === all.length - 1} title={cap(x.why.join(", ") || "slouching")} note={`${dayName(dayKey(x.at))} ${dateName(dayKey(x.at))}, ${clock(x.at)}. Seen ${x.checks} times in a row before Mirror spoke up (${x.sure}% sure).`} />)}</View>
        : <Note>None yet. Mirror checks three times in a row before it says anything.</Note>}
      <Note>These details stay on this phone. Only the number of reminders a day syncs.</Note>
    </Sheet>
  );
}
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function FaceWeekSheet({ rows, ...p }: P & { rows: DayRow[] }) {
  const f = faceSummary(rows), per = (n: number | null | undefined): Cell => (n == null ? { t: "–", say: "not measured" } : { t: `${n}%`, say: `${n} per cent` }), ten = (n: number) => `${Math.round(n / 10)} of 10`;
  const items: [string, string][] = f ? [[ten(f.focus), "facing the screen"], [ten(f.restlessPct), "moving about"], ...(f.smilingPct !== null ? [[ten(f.smilingPct), "smiling"] as [string, string]] : []), ...(f.frowningPct !== null ? [[ten(f.frowningPct), "frowning"] as [string, string]] : [])] : [];
  return (
    <Sheet {...p} title="Eyes and face">
      {f ? <Body size={18} bold>{`You looked awake in ${ten(100 - f.drowsyPct)} checks.`}</Body> : null}
      <Pair items={items} />
      <Table first="Device" head={["Checks", "Drowsy", "Moving about", "Facing screen", "Smiling", "Frowning"]} rows={(["phone", "laptop"] as const).map((d) => { const x = faceSummary(rows, d); return { name: d === "laptop" ? "Laptop" : "Phone", cells: [num(x?.checks), per(x?.drowsyPct), per(x?.restlessPct), per(x?.focus), per(x?.smilingPct), per(x?.frowningPct)] }; })} />
      <Note>{`${f?.checks ?? 0} checks, phone and laptop together. An expression is what the face showed, not how you felt. Not medical advice.`}</Note>
    </Sheet>
  );
}

/** When time-wasters happen, hour by hour on an average day. `phone`: this phone's minutes from 4 am, when Mirror has kept them. */
export function HoursSheet({ rows, phone, ...p }: P & { rows: DayRow[]; phone: number[] | null }) {
  const only = (d: "laptop" | "phone") => { const all = rows.flatMap((r) => (r[d] ? [{ ...r, all: r[d]! }] : [])); return all.length ? hourAverages(all) : null; }, inOrder = (h: number[] | null) => (h ? HOURS.map((x) => h[x]!) : null);
  const mine = phone ?? inOrder(only("phone")), laptop = inOrder(only("laptop")), calm = worstBest(hourAverages(rows));
  const block = (hours: number[], color: string) => { const top = Math.max(10, ...hours), seen = HOURS.map((h, i) => ({ h, min: hours[i]! })).filter((x) => x.min >= 0.5); return seen.length ? <Dark style={{ gap: 10 }}><HourRows rows={seen.map((x) => ({ h: x.h, label: spoken(x.min), of: top, bars: [{ color, min: x.min, round: true }], right: [{ text: `${Math.round(x.min)}m` }] }))} /></Dark> : <Note>Nothing in these days.</Note>; };
  return (
    <Sheet {...p} title="Every hour">
      <Body>{`An average day, from the last ${rows.length === 1 ? "full day" : `${rows.length} full days`}.${calm && calm.bestMin < 5 ? ` Calmest from ${hourName(calm.best)} to ${hourName((calm.best + 2) % 24)}.` : ""}`}</Body>
      {mine ? <><View><Head size={22}>{phone ? "Time-wasters on this phone" : "Long scrolling on this phone"}</Head></View>{block(mine, MARK.waste)}</> : null}
      {laptop ? <><View><Head size={22}>Long scrolling on the laptop</Head></View>{block(laptop, LAPTOP)}</> : null}
      {laptop || !phone ? <Note>{`Long scrolling is ${LONG}.`}</Note> : null}
    </Sheet>
  );
}

/** A share in words: easier than a per cent. */
const part = (x: number) => (x < 0.06 ? "hardly any" : x < 0.15 ? "about a tenth" : x < 0.23 ? "about a fifth" : x < 0.29 ? "about a quarter" : x < 0.37 ? "about a third" : x < 0.45 ? "about two fifths" : x < 0.55 ? "about half" : x < 0.63 ? "about three fifths" : x < 0.71 ? "about two thirds" : x < 0.8 ? "about three quarters" : "most");
export function EveryDaySheet({ rows, last, switches, ...p }: P & { rows: DayRow[]; last: DayRow[]; switches: { laptop: number | null; phone: number | null } }) {
  const w = week(last), n = last.length, screen = w.screenMin ?? 0, swap = [switches.laptop !== null ? `tabs or apps about ${switches.laptop} times an hour on the laptop` : "", switches.phone !== null ? `apps about ${switches.phone} times an hour on the phone` : ""].filter(Boolean).join(", and ");
  return (
    <Sheet {...p} title="Every day, every number">
      {n && screen ? <Body>{`${hm(screen / n)} a day on screens over the last ${n === 1 ? "full day" : `${n} full days`}. ${hm((w.doomMin ?? 0) / n)} of it on time-wasters: ${part((w.doomMin ?? 0) / screen)}.`}</Body> : null}
      {swap ? <Body>{`You switched ${swap}.`}</Body> : null}
      <Table head={["On screens", "Time-wasters", "Studied", "Slept", "After 11 pm", "Long scrolling", "Unlocks", "Reminders", "App switches"]} rows={newest(rows, (r) => [mins(r.all.screenMin), mins(wasted(r.all)), mins(r.all.studyMin), mins(r.all.sleepMin), mins(r.all.lateNightMin), mins(r.all.doomMin), num(r.phone?.pickups), num(r.all.nudges), num(r.all.switches)])} />
      <Note>{`All devices together. A dash means it wasn't measured that day. Long scrolling is ${LONG}. Days run from 4 am to 4 am.`}</Note>
    </Sheet>
  );
}
