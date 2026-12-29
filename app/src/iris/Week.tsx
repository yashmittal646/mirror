import { memo, useEffect, useMemo, useState, type ReactNode } from "react";
import { Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import Svg, { Circle, ClipPath, Defs, G, Path, Rect } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { dayKey, dayStart, desk, deviceGap, faceSummary, finishedNight, goalStreak, hourAverages, MIN_NIGHTS, nudgeStats, phoneUse, PIECE_MIN, restlessness, shiftDay, sleepCost, wasted, wasteKinds, week, window, type Piece, type SleepNight } from "@mirror/shared";
import { LIMITS, type M } from "../state";
import { DayBars, HOURS } from "./charts";
import { Iris } from "./Eye";
import { Body, Dot, Glass, Head, Icon, Note, Num, RoundButton, Row, Rule, Sheet, Tuft, useWide } from "./kit";
import { dateName, dayName, FONT, GUTTER, hm, hourName, INK, MARK, pattern, skinFor, SkinContext, spoken, useSkin, type Mood } from "./theme";
import { EveryDaySheet, FaceWeekSheet, FortnightSheet, HoursSheet, NightsSheet, PostureWeekSheet, StudyWeekSheet, UnlockSheet } from "./WeekSheets";

export const kindName: Record<string, string> = { shortVideo: "Short videos", social: "Social feeds", video: "Video and streaming", browse: "Shopping, scores, games", news: "News" };
type Open = "limit" | "patterns" | "nights" | "days" | "study" | "unlocks" | "posture" | "face" | "hours" | "all" | null;
const Dark = ({ children, style }: { children: ReactNode; style?: object }) => <SkinContext.Provider value={skinFor("plain", true)}><Glass style={style}>{children}</Glass></SkinContext.Provider>;
/** "about 7 minutes in every 10", for a share in per cent. */
export const inTen = (p: number) => `about ${Math.max(0, Math.min(10, Math.round(p / 10)))} minutes in every 10`;

/** One finished (or running) day of the chart. `mood`: within your limit or past it, nothing in between; null when nothing was measured. */
interface Day { date: string; name: string; waste: number | null; study: number | null; sleep: number | null; mood: Mood | null; today: boolean }

/**
 * Seven finished days and today, each a little eye on a stalk: the higher it sits, the more time went to time-wasters.
 * The yellow line is your limit, on the same scale. Lids and colours say the same again: sleepy and green within it, wide open and red past it.
 */
function Stalks({ days, limit, pick, onPick, width }: { days: Day[]; limit: number; pick: string | null; onPick: (d: string) => void; width: number }) {
  const H = 214, r = Math.min(16, width / days.length / 2 - 3), col = width / days.length, floor = H - r - 2, ceil = 36 + r, top = Math.max(limit * 1.15, 30, ...days.map((d) => d.waste ?? 0)), y = (m: number) => floor - (m / top) * (floor - ceil), line = y(limit);
  return (
    <View style={{ width }}>
      <View style={{ height: H }}>
        <Svg width={width} height={H} style={{ position: "absolute" }}>
          <Defs>{days.map((d, i) => <ClipPath key={d.date} id={`w${i}`}><Circle cx={col * (i + 0.5)} cy={y(d.waste ?? 0)} r={r} /></ClipPath>)}</Defs>
          {days.map((d, i) => (d.date === pick ? <Rect key={d.date} x={col * i + 1} y={0} width={col - 2} height={H} rx={14} fill="#33264b" /> : null))}
          {days.map((d, i) => (d.waste !== null ? <Path key={d.date} d={`M${col * (i + 0.5)} ${H}V${y(d.waste)}`} stroke={MARK.waste} strokeWidth={r * 0.75} strokeLinecap="round" opacity={d.today ? 0.55 : 1} /> : null))}
          <Path d={`M0 ${H - 0.75}H${width}`} stroke="#6b5a86" strokeWidth={1.5} />
          <Path d={`M0 ${line}H${width}`} stroke={INK} strokeWidth={6} /><Path d={`M0 ${line}H${width}`} stroke="#ffd447" strokeWidth={2.5} />
          {days.map((d, i) => { const x = col * (i + 0.5), cy = y(d.waste ?? 0), s = skinFor(d.mood ?? "plain", false), shut = d.mood === "calm" ? 0.86 : d.mood === "close" ? 0.5 : 0.18;
            if (!d.mood) return <Path key={d.date} d={`M${x - r * 0.7} ${H - r * 0.9}q${r * 0.7} ${r * 0.8} ${r * 1.4} 0`} fill="none" stroke="#b9a9c9" strokeWidth={2.4} strokeLinecap="round" />;
            return <G key={d.date}>
              <G clipPath={`url(#w${i})`}><Rect x={x - r} y={cy - r} width={2 * r} height={2 * r} fill="#ffffff" /><Circle cx={x} cy={cy} r={r * 0.6} fill="#2536e8" /><Circle cx={x} cy={cy} r={r * 0.32} fill="#0b0712" /><Circle cx={x + r * 0.22} cy={cy - r * 0.2} r={r * 0.15} fill="#ffffff" />
                <Path d={`M${x - r - 1} ${cy - r - 2}h${2 * r + 2}V${cy - r + r * shut}Q${x} ${cy - r + r * shut * 0.45} ${x - r - 1} ${cy - r + r * shut}Z`} fill={s.lid} /></G>
              <Circle cx={x} cy={cy} r={r} fill="none" stroke={s.lid} strokeWidth={2.5} />
            </G>; })}
        </Svg>
        {days.map((d, i) => (d.waste !== null ? <View key={d.date} pointerEvents="none" style={{ position: "absolute", left: col * i, width: col, bottom: H - y(d.waste) + r + 3, alignItems: "center" }}><Text accessible={false} maxFontSizeMultiplier={1.15} style={{ fontFamily: FONT.bold, fontSize: 12.5, lineHeight: 14, textAlign: "center", color: "#ffffff", backgroundColor: d.date === pick ? "#33264b" : "#17101f", paddingHorizontal: 2, borderRadius: 4 }}>{hm(d.waste).replace("\u00a0", "\n")}</Text></View> : null))}
        <View style={{ position: "absolute", top: 0, bottom: -44, left: 0, right: 0, flexDirection: "row" }}>{days.map((d) => (
          <Pressable key={d.date} accessibilityRole="button" accessibilityState={{ selected: d.date === pick }} accessibilityLabel={`${d.today ? "Today so far" : dayName(d.date, "long")}: ${d.waste === null ? "not measured" : `${spoken(d.waste)} on time-wasters, ${d.waste > limit ? "over" : "within"} your limit`}${d.study != null ? `, ${spoken(d.study)} studied` : ""}`} onPress={() => onPick(d.date)} style={{ flex: 1 }} />))}</View>
      </View>
      <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={{ flexDirection: "row", height: 40, paddingTop: 7 }}>{days.map((d) => <View key={d.date} style={{ flex: 1, alignItems: "center" }}><Text maxFontSizeMultiplier={1.15} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={{ fontFamily: FONT.bold, fontSize: col < 40 ? 12 : 13, lineHeight: 16, color: d.date === pick ? "#ffffff" : "#d8c9e6" }}>{d.today ? "Today" : d.name}</Text>{d.today ? <Text maxFontSizeMultiplier={1.15} numberOfLines={1} style={{ fontFamily: FONT.body, fontSize: 12, lineHeight: 14, color: "#b9a9c9" }}>so far</Text> : null}</View>)}</View>
    </View>
  );
}
/** A day's own eye, as big as a coin. Without real shapes for that day (Android forgets after about a week) its iris stays plain. */
const Ball = memo(function Ball({ size, pieces, upto, mood }: { size: number; pieces: Piece[] | null; upto: number; mood: Mood }) {
  const s = useSkin(), lids = skinFor(mood, false), iris = size * 0.84, c = size / 2, none = useMemo<Piece[]>(() => [], []), up = size * (mood === "calm" ? 0.13 : mood === "close" ? 0.08 : 0.03);
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ width: size, height: size, borderRadius: c, overflow: "hidden", backgroundColor: s.dark ? "#e9dcf5" : "#ffffff", alignItems: "center", justifyContent: "center" }}>
      <Iris size={iris} pieces={pieces ?? none} upto={pieces ? upto : 0} pupil={iris * 0.17} every={2} hairs={6} />
      <Svg width={size} height={size} style={{ position: "absolute" }}><Path d={`M0 ${-size}H${size}V${up + size * 0.12}Q${c} ${up - size * 0.12} 0 ${up + size * 0.12}Z`} fill={lids.lid} stroke={lids.crease} strokeWidth={size * 0.03} /></Svg>
    </View>
  );
});

export function Week({ m, dark }: { m: M; dark: boolean }) {
  const { width: W } = useWindowDimensions(), inset = useSafeAreaInsets(), skin = skinFor("plain", dark), end = dayKey(Date.now()), [pick, setPick] = useState<string>(shiftDay(end, -1)), [open, setOpen] = useState<Open>(null), close = () => setOpen(null);
  // Every count sets the days anew, also when you come back to Mirror with this screen open.
  useEffect(() => { m.loadShapes(); }, [m.loadShapes, m.days]);
  const rows = m.rows;
  if (!rows.length) return <Empty m={m} dark={dark} />;

  // The seven days before today: today isn't over, and would make every morning look like a success.
  const till = shiftDay(end, -1), done = window(rows, till, 7), before = window(rows, till, 7, 1), w = week(done), b = week(before), n = done.length, laptop = rows.some((r) => r.laptop);
  const per = n ? (w.doomMin ?? 0) / n : null, more = n && before.length >= 4 && per !== null ? Math.round(per - (b.doomMin ?? 0) / before.length) : null, study = n && w.studyMin !== null ? w.studyMin / n : null, goal = goalStreak(done, m.limit);
  const days = Array.from({ length: 8 }, (_, i): Day => { const date = shiftDay(end, i - 7), r = rows.find((x) => x.date === date), today = date === end, waste = today && m.kinds ? m.kinds.waste : wasted(r?.all); return { date, name: dayName(date), today, waste, study: today && m.kinds ? m.kinds.study : r?.all.studyMin ?? null, sleep: r?.all.sleepMin ?? m.sleep[date]?.min ?? null, mood: waste === null ? null : waste > m.limit ? "over" : "calm" }; });
  const chosen = days.find((d) => d.date === pick) ?? days[6]!, shape = m.shapes.find((x) => x.date === chosen.date)?.pieces ?? null, upto = Math.min(144, Math.ceil((Date.now() - dayStart(Date.now())) / (PIECE_MIN * 60000)));

  // When: this phone's minutes on time-wasters by the hour. Days from before Mirror kept them have only long scrolling, on all devices.
  const kept = done.map((r) => m.hours[r.date]).filter((x) => x !== undefined), real = kept.length > 0, byHour = HOURS.map((h) => (real ? kept.reduce((a, x) => a + x.waste[h]!, 0) / kept.length : hourAverages(done)[h]!)), sum = byHour.reduce((a, x) => a + x, 0), pair = byHour.map((x, i) => x + (byHour[i + 1] ?? 0)), worst = pair.indexOf(Math.max(...pair));

  const best = n >= 3 && goal.under ? done.reduce((a, r) => (wasted(r.all)! < wasted(a.all)! ? r : a)) : null;
  // Today as it is this minute, also from your other devices, so every chart says the same as the eye.
  const k = m.kinds, live = rows.map((r) => (r.date !== end || !k ? r : { ...r, all: { ...r.all, wasteMin: k.waste, studyMin: k.study }, phone: r.phone && { ...r.phone, wasteMin: k.waste - (k.away?.waste ?? 0) }, laptop: r.laptop && { ...r.laptop, wasteMin: k.away?.waste ?? 0 } }));

  const nights: SleepNight[] = Object.entries(m.sleep).map(([date, s]) => ({ date, min: s.min, start: s.start, end: s.end, from: s.from })).sort((a, z) => (a.date < z.date ? -1 : 1)), recent = nights.filter((x) => x.date > shiftDay(end, -8)).slice(-7), older = nights.filter((x) => x.date > shiftDay(end, -15) && !recent.includes(x));
  const mean = (all: SleepNight[]) => all.reduce((a, x) => a + x.min, 0) / all.length, slept = recent.length ? mean(recent) : null, less = slept !== null && older.length >= 4 ? Math.round(mean(older) - slept) : 0;
  const cost = sleepCost(rows, nights), gap = cost && cost.late.nights >= 3 && cost.calm.nights >= 3 ? cost.calm.sleep - cost.late.sleep : 0, found = m.report.insights;
  // One finding at most: the clearest. The others are one tap down.
  const finding = gap >= 10 ? `After ${cost!.late.nights} nights with 20 minutes or more of long scrolling past 11 pm, you slept about ${spoken(gap)} less than after the other ${cost!.calm.nights}.` : found.length ? pattern(found[0]!.text) : "", others = found.length - (gap >= 10 ? 0 : 1);

  const use = phoneUse(done), sent = nudgeStats(done), face = faceSummary(done), deskL = desk(done, "laptop"), deskP = desk(done, "phone"), sat = deskL?.slouchPct ?? deskP?.slouchPct ?? null, slouches = done.reduce((a, r) => a + (r.all.postureNudges ?? 0), 0), two = deviceGap(window(rows, end, 14)), kinds = wasteKinds(done);
  const closer: { key: Open; title: string; note?: string; value?: string }[] = [
    { key: "days", title: "The last 14 days", note: two ? `${hm(two.perDay)} more long scrolling a day on your ${two.more} than on your ${two.more === "phone" ? "laptop" : "phone"}` : laptop ? "Phone and laptop side by side" : "Day by day, against your limit" },
    ...(w.studyMin !== null || w.wasteMin !== null ? [{ key: "study" as const, title: "Study and time-wasters", note: kinds ? "Day by day, and what kind" : "Day by day" }] : []),
    ...(use.pickups !== null || sent?.shown ? [{ key: "unlocks" as const, title: "Unlocks and reminders", note: use.pickups !== null ? `You unlock your phone about ${use.pickups} times a day` : `${sent!.shown} reminders` }] : []),
    ...(sat !== null || slouches ? [{ key: "posture" as const, title: "How you sat", note: sat !== null ? `Sitting well ${inTen(100 - sat)}` : `${slouches} posture reminder${slouches === 1 ? "" : "s"}` }] : []),
    ...(face ? [{ key: "face" as const, title: "Eyes and face", note: `You looked awake in ${Math.round((100 - face.drowsyPct) / 10)} of 10 checks` }] : []),
    ...(others > 0 ? [{ key: "patterns" as const, title: others === 1 ? "One more pattern" : `${others} more patterns`, note: "What went together with your sleep" }] : []),
    { key: "all", title: "Every day, every number", note: n ? `${hm((w.screenMin ?? 0) / n)} a day on screens${laptop ? ", all devices together" : ""}` : undefined },
  ];
  return (
    <SkinContext.Provider value={skin}>
      <ScrollView style={{ flex: 1, backgroundColor: skin.lid }} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: inset.top + 10, paddingBottom: 30, paddingHorizontal: GUTTER, gap: 34 }}>
        <View style={{ gap: 18 }}>
          <View>
            <Head size={46} style={{ letterSpacing: -0.4 }}>{n ? `${hm(per)} a day` : "Your first day"}</Head>
            <Body style={{ marginTop: 3 }}>{!n ? "Tomorrow you can compare it with the next one." : `on time-wasters${n < 7 ? `, over ${n === 1 ? "one full day" : `${n} full days`} so far` : ""}${more === null ? "" : Math.abs(more) < 5 ? ", about the same as the week before" : `, ${hm(Math.abs(more))} ${more > 0 ? "more" : "less"} a day than the week before`}.${study !== null ? ` You studied ${hm(study)} a day.` : ""}`}</Body>
          </View>
          <Dark style={{ paddingHorizontal: 10, paddingTop: 18, paddingBottom: 20 }}>
            <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 18, rowGap: 4, paddingHorizontal: 10 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}><Tuft kind="waste" size={18} /><Note>on time-wasters</Note></View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}><View style={{ width: 20, height: 3, borderRadius: 2, backgroundColor: "#ffd447" }} /><Note>{`your limit, ${hm(m.limit)}`}</Note></View>
            </View>
            <Stalks days={days} limit={m.limit} pick={chosen.date} onPick={setPick} width={W - 2 * GUTTER - 20} />
            <View accessibilityLiveRegion="polite" style={{ flexDirection: "row", alignItems: "center", gap: 16, paddingHorizontal: 10, borderTopWidth: 1.5, borderColor: "#33264b", paddingTop: 16 }}>
              <Ball size={104} pieces={shape} upto={chosen.today ? upto : 144} mood={chosen.mood ?? "plain"} />
              <View style={{ flex: 1, gap: 5 }}>
                <Head size={21} color="#ffffff">{chosen.today ? "Today so far" : chosen.date === till ? "Yesterday" : `${dayName(chosen.date, "weekday")}, ${dateName(chosen.date)}`}</Head>
                {chosen.waste === null ? <Note>Not measured.</Note> : <>
                  <Stat color={MARK.waste} v={chosen.waste} name="on time-wasters" />
                  {chosen.study !== null ? <Stat color={MARK.study} v={chosen.study} name="studied" /> : null}
                  {!chosen.today && chosen.sleep !== null ? <Stat color={MARK.sleep} v={chosen.sleep} name="slept that night" /> : null}
                </>}
              </View>
            </View>
          </Dark>
          <Row last title={!n ? "Your daily limit" : goal.under ? `${goal.under} of ${n} day${n === 1 ? "" : "s"} within your limit` : n === 1 ? "Past your limit that day" : `Past your limit on all ${n} days`} note={`${best ? `${dayName(best.date, "weekday")} was your best day, with ${hm(wasted(best.all))}.` : `Your limit is ${hm(m.limit)} a day.`}${n >= 4 && goal.under * 2 < n ? " A limit you can keep works better than a strict one. Change it?" : goal.streak > 1 ? ` ${goal.streak} days in a row within it.` : ""}`} onPress={() => setOpen("limit")} />
        </View>

        {sum >= 5 ? <View style={{ gap: 12 }}>
          <View><Head size={28}>{`Busiest from ${hourName(HOURS[worst]!)} to ${hourName((HOURS[worst]! + 2) % 24)}`}</Head><Body style={{ marginTop: 2 }}>{`About ${hm(pair[worst]!)} ${real ? "on time-wasters" : "of long scrolling"} in those two hours on an average day${real ? ", on this phone" : ""}.`}</Body></View>
          <Dark><DayBars hours={byHour.map((x) => ({ waste: x }))} top={Math.max(10, ...byHour)} height={84} label={`${real ? "Minutes on time-wasters" : "Long scrolling"} by hour, on an average day. The most is from ${hourName(HOURS[worst]!)} to ${hourName((HOURS[worst]! + 2) % 24)}`} /><Note>{real ? "On this phone, an average day this week" : "All devices, an average day this week"}</Note></Dark>
          <Row last title="See every hour" note={laptop ? "Phone and laptop" : undefined} onPress={() => setOpen("hours")} />
        </View> : null}

        <View style={{ gap: 12 }}>
          <View><Head size={28}>{slept !== null ? `${hm(slept)} of sleep a night` : "No nights measured yet"}</Head><Body style={{ marginTop: 2 }}>{slept === null ? "Mirror counts the time you don't touch the phone at night as sleep. The first night shows up tomorrow." : `${Math.abs(less) >= 15 ? `${hm(Math.abs(less))} ${less > 0 ? "less" : "more"} than the week before. ` : ""}${recent.every((x) => x.from === "phone") ? "An estimate, from when you didn't touch the phone." : ""}`.trim() || `Over ${recent.length} night${recent.length === 1 ? "" : "s"}.`}</Body></View>
          {recent.length ? <Dark><Nights nights={recent} /></Dark> : null}
          {finding ? <View style={{ gap: 4 }}><Body bold size={17}>{finding}</Body><Note>{gap >= 10 ? "Linked, not proven: Mirror measures time away from the phone, so late use shortens it by itself." : "Linked, not proven: these went together."}</Note></View>
            : recent.length ? <Note>{laptop && m.patternNights >= MIN_NIGHTS ? `No clear link between your screens and your sleep in the last ${m.patternNights} nights.` : laptop ? `Mirror looks for links between your screens and your sleep once it has ${MIN_NIGHTS} full nights with a phone and a laptop. ${m.patternNights} so far.` : cost && cost.late.nights >= 3 && cost.calm.nights >= 3 ? `No clear link between late scrolling and your sleep so far, over ${cost.late.nights} nights with it and ${cost.calm.nights} without.` : cost ? `Late scrolling and sleep: Mirror compares them once it has 3 nights with it and 3 without. So far ${cost.late.nights} with, ${cost.calm.nights} without.` : "In a few more nights, Mirror can compare late scrolling with your sleep."}</Note> : null}
          {recent.length ? <Row last title="Every night" note="Times, and how each was measured" onPress={() => setOpen("nights")} /> : null}
        </View>

        <View>
          <Head size={28} style={{ marginBottom: 4 }}>More about your week</Head>
          {closer.map((c, i) => <Row key={c.title} last={i === closer.length - 1} title={c.title} note={c.note} onPress={() => setOpen(c.key)} />)}
        </View>
      </ScrollView>

      <Sheet open={open === "limit"} onClose={close} title="Your daily limit" skin={skinFor("close", dark)}><LimitStepper m={m} /></Sheet>
      <Sheet open={open === "patterns"} onClose={close} title="Patterns" skin={skin}>
        {found.map((i, k) => <View key={i.id} style={{ gap: 12 }}>{k ? <Rule /> : null}<Body size={18} bold>{pattern(i.text)}</Body></View>)}
        <Note>Links, not proof: these went together over the nights Mirror measured. It only shows ones that are unlikely to be chance.</Note>
      </Sheet>
      <NightsSheet open={open === "nights"} onClose={close} skin={skinFor("rest", dark)} nights={nights} lateMin={w.lateMin} use={use} cost={cost} />
      <FortnightSheet open={open === "days"} onClose={close} skin={skinFor("calm", dark)} rows={window(live, end, 14)} limit={m.limit} end={end} />
      <StudyWeekSheet open={open === "study"} onClose={close} skin={skinFor("calm", dark)} rows={done} w={w} />
      <UnlockSheet open={open === "unlocks"} onClose={close} skin={skinFor("close", dark)} rows={done} use={use} nudges={sent} />
      <PostureWeekSheet open={open === "posture"} onClose={close} skin={skinFor("calm", dark)} rows={done} />
      <FaceWeekSheet open={open === "face"} onClose={close} skin={skinFor("rest", dark)} rows={done} />
      <HoursSheet open={open === "hours"} onClose={close} skin={skinFor("plain", dark)} rows={done} phone={real ? byHour : null} />
      <EveryDaySheet open={open === "all"} onClose={close} skin={skinFor("plain", dark)} rows={live} last={done} switches={{ laptop: restlessness(done, "laptop"), phone: restlessness(done, "phone") }} />
    </SkinContext.Provider>
  );
}

/** How much time on time-wasters is fine for you. The one number Mirror's reminders and colours hang on. */
export function LimitStepper({ m }: { m: M }) {
  const end = dayKey(Date.now()), done = window(m.rows, shiftDay(end, -1), 7), per = done.length >= 3 ? done.reduce((a, r) => a + (wasted(r.all) ?? 0), 0) / done.length : null;
  return <>
    <Body>{`How much time a day on feeds, short videos and games is fine for you${m.account ? ", on all your devices together" : ""}?${per !== null ? ` Lately it was about ${hm(per)} a day.` : ""}`}</Body>
    <LimitButtons value={m.limit} onChange={m.setLimit} />
    <Note>{`Nothing is locked: Mirror tells you once when you reach it.${m.account ? " Chrome and Windows have their own setting, so set the same number there." : ""}`}</Note>
  </>;
}
export function LimitButtons({ value, onChange }: { value: number; onChange: (min: number) => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
      <RoundButton size={56} icon="minus" label="15 minutes less" disabled={value <= LIMITS.min} onPress={() => onChange(value - LIMITS.step)} />
      <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${spoken(value)} a day`} style={{ flex: 1 }}><Num size={52} style={{ textAlign: "center" }}>{hm(value)}</Num></View>
      <RoundButton size={56} icon="plus" label="15 minutes more" disabled={value >= LIMITS.max} onPress={() => onChange(value + LIMITS.step)} />
    </View>
  );
}
const Stat = ({ color, name, v }: { color: string; name: string; v: number }) => <View accessible accessibilityLabel={`${spoken(v)} ${name}`} style={{ flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", columnGap: 7 }}><Num size={18} color={color}>{hm(v)}</Num><Note color="#d8c9e6">{name}</Note></View>;

/** When you slept, night by night, from 8 pm to noon. */
export function Nights({ nights }: { nights: SleepNight[] }) {
  const wide = useWide(), at = (t: number) => { const d = new Date(t), h = d.getHours() + d.getMinutes() / 60; return Math.max(0, Math.min(1, ((h - 20 + 24) % 24) / 16)); }, last = finishedNight(Date.now()), left = wide(74), right = wide(54);
  return (
    <View style={{ gap: 9 }}>
      {[...nights].reverse().map((n) => { const timed = n.start !== undefined && n.end !== undefined, a = timed ? at(n.start!) : 0.28, b = timed ? at(n.end!) : Math.min(1, 0.28 + n.min / 960); return (
        <View key={n.date} accessible accessibilityLabel={`${n.date === last ? "Last night" : `The night of ${dayName(n.date, "long")}`}: ${spoken(n.min)}`} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Note style={{ width: left }}>{n.date === last ? "Last night" : `${dayName(n.date)} night`}</Note>
          <View style={{ flex: 1, height: 16, borderRadius: 8, backgroundColor: "#33264b" }}><View style={{ position: "absolute", left: `${a * 100}%`, width: `${Math.max(3, (b - a) * 100)}%`, height: 16, borderRadius: 8, backgroundColor: MARK.sleep, opacity: timed ? 1 : 0.55 }} /></View>
          <Note style={{ width: right, textAlign: "right" }} color={MARK.sleep}>{hm(n.min)}</Note>
        </View>); })}
      <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ flexDirection: "row", marginLeft: left + 10, marginRight: right + 10, justifyContent: "space-between" }}>{["8 pm", "2 am", "8 am"].map((t) => <Text key={t} maxFontSizeMultiplier={1.2} style={{ fontFamily: FONT.body, fontSize: 12, lineHeight: 16, color: "#b9a9c9" }}>{t}</Text>)}</View>
    </View>
  );
}

/** Before there's anything to show: what will be here, and what it's waiting for. */
function Empty({ m, dark }: { m: M; dark: boolean }) {
  const inset = useSafeAreaInsets(), skin = skinFor("plain", dark), laptop = m.packets.some((p) => p.device === "laptop");
  const steps: [boolean, string, string][] = [[m.access, m.access ? "This phone is counting" : "Let this phone count", m.access ? "Done." : "Not yet. It starts as soon as you allow Mirror to see which app is open."], [laptop, laptop ? "Your laptop is connected" : "Connect your laptop", laptop ? "Done." : "Optional. Sign in under You here, and in Mirror on the laptop."], [false, "Your first full day", "Tomorrow morning."]];
  return (
    <SkinContext.Provider value={skin}>
      <ScrollView style={{ flex: 1, backgroundColor: skin.lid }} contentContainerStyle={{ paddingTop: inset.top + 10, paddingHorizontal: GUTTER, paddingBottom: 30, gap: 22 }}>
        <View><Head size={46}>Nothing here yet</Head><Body style={{ marginTop: 3 }}>From tomorrow you'll see each day here: how much went to time-wasters, how much to study, and how you slept.</Body></View>
        <View>{steps.map(([ok, t, note], i) => <View key={t} accessible accessibilityLabel={`${t}. ${note}`} style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 66, paddingVertical: 13, borderBottomWidth: i === steps.length - 1 ? 0 : 1.5, borderColor: skin.line }}><View style={{ flex: 1 }}><Body bold size={17}>{t}</Body><Note>{note}</Note></View>{ok ? <Icon name="check" size={26} /> : <Dot color="#4a3870" size={24} />}</View>)}</View>
      </ScrollView>
    </SkinContext.Provider>
  );
}
