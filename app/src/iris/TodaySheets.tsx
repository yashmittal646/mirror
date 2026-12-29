import { useEffect, useState, type ReactNode } from "react";
import { AccessibilityInfo, useWindowDimensions, View } from "react-native";
import { BREAK_CHOICES, BREAK_DAY_MS, dayAngle, dayKey, hourly, type Piece } from "@mirror/shared";
import { LAPTOP_SHARE, OTHER_APPS, type M } from "../state";
import { loadRules } from "../data";
import { Iris, Left } from "./Eye";
import { HOURS, HourRows } from "./charts";
import { Body, Chip, Chips, Glass, Head, Icon, Note, Num, Option, Pill, RoundButton, Row, Rule, Sheet, Tuft, useWide } from "./kit";
import { ago, clock, GUTTER, hm, hourName, INK, LONG, MARK, moodFor, said as told, SkinContext, skinFor, spoken, type Skin } from "./theme";

interface P { m: M; open: boolean; onClose: () => void; skin: Skin }
export const Dark = ({ children, style }: { children: ReactNode; style?: object }) => <SkinContext.Provider value={skinFor("plain", true)}><Glass style={style}>{children}</Glass></SkinContext.Provider>;

/** Taking a break: how long, until when, and what happens then. */
export function BreakSheet({ m, open, onClose, skin }: P) {
  const now = Date.now(), { width, fontScale } = useWindowDimensions(), one = fontScale > 1.3 || width < 330, had = BREAK_DAY_MS / 60000 - m.rest.left;
  return (
    <Sheet open={open} onClose={onClose} title="Take a break" skin={skin}>
      <Body>{`Use any app you like. Time-wasters don't count, and no reminders come${m.account ? ", on all your devices" : ""}. Games still ask how long you'll play.`}</Body>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>{BREAK_CHOICES.map((min) => <View key={min} style={{ width: one ? "100%" : (width - 2 * GUTTER - 10) / 2 }}><Pill title={min < 60 ? `${min} minutes` : `${min / 60} hour${min > 60 ? "s" : ""}`} note={`until ${clock(now + min * 60000)}`} onPress={() => { m.startBreak(min); onClose(); }} /></View>)}</View>
      {m.can.lock ? <Note>If you're still on a time-waster when it ends, Mirror closes that app for 25 minutes. You can turn that off under You, Reminders.</Note> : null}
      {had >= 1 ? <Note>{m.rest.left < 1 ? "You've had 2 hours of breaks today, or more. 2 hours a day is Mirror's guide, not a rule." : `You've had ${hm(had)} of breaks today.`}</Note> : null}
    </Sheet>
  );
}

/** Studying from books or notes: a timer, or adding it afterwards. */
export function StudySheet({ m, open, onClose, skin }: P) {
  const [yesterday, setYesterday] = useState(false), [said, setSaid] = useState("");
  useEffect(() => { if (open) { setSaid(""); setYesterday(false); } }, [open]);
  const on = !!m.off?.running, late = !!m.off?.ask && !on;
  return (
    <Sheet open={open} onClose={onClose} title="Study timer" skin={skin}>
      {m.off ? <View accessible accessibilityLabel={`${spoken(m.off.min)} studied. ${told(m.off.words)}`} style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", columnGap: 12 }}><Num size={64}>{hm(m.off.min)}</Num><Body style={{ flex: 1, minWidth: 140, marginBottom: 8 }}>{told(m.off.words)}</Body></View>
        : <Body>For books, notes or a class. Start it and put the phone down: the time counts as study.</Body>}
      {m.off?.ask ? <Pill title="Still studying" onPress={m.stillStudying} /> : null}
      <Pill soft={!!m.off?.ask} title={on ? "Stop the timer" : late ? `Leave it at ${hm(m.off!.min)}` : "Start the timer"} onPress={() => { if (on || late) m.stopOff(); else { m.startOff(); onClose(); } }} />
      {m.live ? <Note>{`Study apps and lessons on a screen count without it. The timer pauses by itself while you use another app${m.account ? ", on any of your devices" : ""}.`}</Note> : <>
        <Body>Reminders are off, so it can't notice when you use your phone: it won't pause by itself, and it stops after 1h 30m.</Body>
        <Pill soft title="Turn reminders on" disabled={m.busy} onPress={() => void m.setLive(true)} />
      </>}
      <Rule />
      <Head size={22}>Forgot to start it?</Head>
      <Chips><Chip radio title="Today" on={!yesterday} onPress={() => setYesterday(false)} /><Chip radio title="Yesterday" on={yesterday} onPress={() => setYesterday(true)} /></Chips>
      <Chips>{[15, 30, 60, 120].map((min) => <Chip key={min} title={`Add ${hm(min)}`} label={`Add ${spoken(min)} to ${yesterday ? "yesterday" : "today"}`} onPress={() => setSaid(m.addOff(yesterday, min))} />)}</Chips>
      <View accessibilityLiveRegion="polite"><Note>{said || (m.offToday ? `${hm(m.offToday)} from books and notes so far today.` : "At most 12 hours a day, and never more than your time off the phone.")}</Note></View>
    </Sheet>
  );
}

/** Until 2 pm last night may still be going on, so there's no number for it yet (estimateSleep). */
export const early = (hour: number) => hour >= 4 && hour < 14;
/** Last night: how it was worked out, and correcting it. */
export function SleepSheet({ m, open, onClose, skin }: P) {
  const n = m.night, [min, setMin] = useState(420);
  useEffect(() => { if (open) setMin(n?.min ?? 420); }, [open, n?.min]);
  return (
    <Sheet open={open} onClose={onClose} title="Sleep last night" skin={skin}>
      {n ? <>
        <Num size={64}>{hm(n.min)}</Num>
        <Body>{n.from === "you" ? "Typed in by you." : n.from === "health" ? `From ${n.source || "Health Connect"}.` : `You didn't touch the phone from ${clock(n.start!)} to ${clock(n.end!)}${n.wakes ? `, apart from ${n.wakes} short look${n.wakes === 1 ? "" : "s"}` : ""}.`}</Body>
        {n.from === "phone" ? <Note>{`Mirror counts that time as sleep, so it's an estimate.${n.uncertain ? " You hadn't used the phone since the evening, so the start is a guess." : ""}`}</Note> : null}
        {n.from === "you" ? <Pill soft title="Go back to Mirror's estimate" disabled={m.busy} onPress={() => { void m.keepSleep(null); onClose(); }} /> : null}
      </> : <Body>{early(new Date().getHours()) ? "Mirror works out last night after 2 pm, when the night is over for late sleepers too. You can type it in now." : "Mirror had nothing to go on for last night."}</Body>}
      <Rule />
      <Head size={22}>{n ? "Not right?" : "How long did you sleep?"}</Head>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <RoundButton icon="minus" label="15 minutes less" onPress={() => setMin(Math.max(0, Math.ceil(min / 15) * 15 - 15))} />
        <View accessible accessibilityLiveRegion="polite" accessibilityLabel={spoken(min)} style={{ flex: 1 }}><Num size={38} style={{ textAlign: "center" }}>{hm(min)}</Num></View>
        <RoundButton icon="plus" label="15 minutes more" onPress={() => setMin(Math.min(960, Math.floor(min / 15) * 15 + 15))} />
      </View>
      <Pill title="Save" onPress={() => { void m.keepSleep(min); onClose(); }} />
    </Sheet>
  );
}

/** An app that takes today's time, and how it should count. Corrected where it's seen. */
export function AppSheet({ m, app, onClose, skin }: { m: M; app: { pkg: string; name: string; min: number } | null; onClose: () => void; skin: Skin }) {
  const [last, setLast] = useState(app), [rule, setRule] = useState<string | null>(null), a = app ?? last;
  useEffect(() => { if (!app) return; setLast(app); setRule(null); void loadRules().then((r) => setRule(r[app.pkg] ?? "")); }, [app]);
  const now = rule || "waste", video = a?.pkg === "com.google.android.youtube";
  const pick = (k: "study" | "waste" | "other" | "auto", words: string) => { void m.sortApp(a!.pkg, k); AccessibilityInfo.announceForAccessibility(`${a!.name}: ${words}`); onClose(); };
  return (
    <Sheet open={!!app} onClose={onClose} title={`How should ${a?.name ?? "it"} count?`} skin={skin}>
      <Body>{`${hm(a?.min ?? 0)} today counted as a time-waster. ${video && !rule ? "Mirror goes by each video's title. Choose here, and every video counts the same." : "Your choice goes for today and from now on, on this phone."}`}</Body>
      {rule === null ? <Note>One moment…</Note> : <View>
        <Option title="Study" note="Counts as studied." on={now === "study"} onPress={() => pick("study", "counts as study")} />
        <Option title="Time-waster" note="Counts towards your daily limit." on={now === "waste"} onPress={() => pick("waste", "counts as a time-waster")} />
        <Option title="Neither" note="Counts as nothing: messages, maps, banking." on={now === "other"} onPress={() => pick("other", "counts as neither")} />
        <Option last title="It depends" note="Visits of 10 minutes or more count as time-wasting, unless you were studying around then. Short ones count as nothing." on={now === "auto"} onPress={() => pick("auto", "depends on how long")} />
      </View>}
    </Sheet>
  );
}

/** Minutes by hour of the Mirror day, from its ten-minute pieces. */
export const byHour = (pieces: Piece[]) => HOURS.map((_, i) => { const at = (k: keyof Piece) => pieces.slice(i * 6, i * 6 + 6).reduce((a, p) => a + p[k], 0); return { study: at("study"), waste: at("waste"), rest: at("rest"), other: at("other") }; });

/** Today in numbers: whose minutes they are, and hour by hour. */
export function DaySheet({ m, open, onClose, onPlay, skin, study, waste }: P & { study: number; waste: number; onPlay?: () => void }) {
  const wide = useWide(), rows = byHour(m.pieces).map((r, i) => ({ h: HOURS[i]!, study: Math.round(r.study), waste: Math.round(r.waste), rest: Math.round(r.rest), other: Math.round(r.other) })).filter((r) => r.study + r.waste + r.rest + r.other > 0);
  const today = m.packets.filter((p) => p.date === dayKey(Date.now())), laptop = hourly(today, "laptop", null), long = laptop ? HOURS.filter((h) => laptop[h]! >= 1) : [], t = m.today, away = m.kinds?.away, has = m.packets.some((p) => p.device === "laptop");
  const off = Math.min(m.offToday, study), split: [string, number, number][] = [["This phone", waste - (away?.waste ?? 0), study - off - (away?.study ?? 0)], ...(has || (away && away.waste + away.study >= 1) ? [["Laptop", away?.waste ?? 0, away?.study ?? 0] as [string, number, number]] : []), ...(off >= 1 ? [["Books and notes", 0, off] as [string, number, number]] : [])];
  const cell = { width: wide(92), textAlign: "right" as const }, some = (min: number) => (min < 0.5 ? "–" : hm(min));
  return (
    <Sheet open={open} onClose={onClose} title="Your day" skin={skin}>
      <Dark style={{ gap: 9 }}>
        <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ flexDirection: "row", alignItems: "flex-end" }}><View style={{ flex: 1 }} /><Note style={cell}>time-wasters</Note><Note style={cell}>studied</Note></View>
        {[...split, ...(split.length > 1 ? [["Together", waste, study] as [string, number, number]] : [])].map(([name, w, s], i) => { const sum = i === split.length; return (
          <View key={name} accessible accessibilityLabel={`${name}: ${spoken(Math.max(0, w))} on time-wasters, ${spoken(Math.max(0, s))} studied`} style={{ flexDirection: "row", alignItems: "center", ...(sum ? { borderTopWidth: 1.5, borderColor: "#4a3870", paddingTop: 9 } : null) }}>
            <Body bold={sum} style={{ flex: 1 }} color="#ffe1ec">{name}</Body><Num size={18} color={MARK.waste} style={cell}>{some(w)}</Num><Num size={18} color={MARK.study} style={cell}>{some(s)}</Num>
          </View>); })}
      </Dark>

      <Head size={22} style={{ marginTop: 6 }}>On this phone, hour by hour</Head>
      <Dark style={{ gap: 10 }}>
        {rows.length ? <HourRows rows={rows.map((r) => ({
          h: r.h, label: [r.waste ? `${spoken(r.waste)} on time-wasters` : "", r.study ? `${spoken(r.study)} studied` : "", r.rest ? `${spoken(r.rest)} on a break` : "", r.other ? `${spoken(r.other)} of other use` : ""].filter(Boolean).join(", "),
          bars: [{ color: MARK.waste, min: r.waste, round: true }, { color: MARK.study, min: r.study }, { color: MARK.rest, min: r.rest }, { color: "#75658a", min: r.other }],
          right: r.waste || r.study ? [{ text: r.waste ? `${r.waste}m` : "", color: MARK.waste }, { text: r.study ? `${r.study}m` : "", color: MARK.study }] : [{ text: r.rest ? `${r.rest}m break` : `${r.other}m other` }],
        }))} /> : <Note>Nothing counted yet today.</Note>}
        <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 4, marginTop: 2 }}>{([["waste", "time-wasters"], ["study", "study"], ["rest", "break"], ["other", "other use"]] as const).filter(([k]) => rows.some((r) => r[k])).map(([k, name]) => <View key={k} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Tuft kind={k} size={18} /><Note>{name}</Note></View>)}</View>
      </Dark>
      {onPlay ? <Pill soft title="Play my day" icon={<Icon name="play" size={16} fill />} onPress={onPlay} /> : null}

      <View>
        <Row title="This phone's screen was on" note={off >= 1 ? "All apps together. Books not included" : "All apps together"} value={hm(t?.screenMin ?? 0)} spoken={spoken(t?.screenMin ?? 0)} />
        {(t?.lateNightMin ?? 0) >= 1 ? <Row title="After 11 pm" note="Late screens cost sleep" value={hm(t!.lateNightMin)} spoken={spoken(t!.lateNightMin)} /> : null}
        {long.length ? <Row title="Long scrolling on the laptop" note={`${long.map((h) => `${hourName(h)}: ${Math.round(laptop![h]!)}m`).join(", ")}. That's ${LONG}.${m.synced ? ` Synced ${ago(m.synced)}.` : ""}`} value={hm(long.reduce((a, h) => a + laptop![h]!, 0))} spoken={spoken(long.reduce((a, h) => a + laptop![h]!, 0))} /> : null}
        <Row last title="Reminders today" note={m.nudged?.nudges ? `${m.nudged.nudgeBack ?? 0} sent you back to study` : "None yet"} value={String(m.nudged?.nudges ?? 0)} />
      </View>
      <Note>A day runs from 4 am to 4 am, so these can differ from your phone's own screen time.</Note>
    </Sheet>
  );
}

/** How to read the eye: every part of it, drawn as it looks and named. */
export function EyeSheet({ m, open, onClose, onPlay, skin, waste, upto }: P & { onPlay?: () => void; waste: number; upto: number }) {
  const over = waste >= m.limit, deg = (dayAngle(4 + upto / 6) * 180) / Math.PI;
  const { width } = useWindowDimensions(), D = Math.min(264, width - 2 * GUTTER - 20), laptop = m.packets.some((p) => p.device === "laptop"), used = waste / Math.max(1, m.limit);
  const key = (name: string, pic: ReactNode, text: string) => <View key={name} accessible accessibilityLabel={text} style={{ flexDirection: "row", alignItems: "center", gap: 14 }}><View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: skin.dark ? "#241a33" : INK, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>{pic}</View><Body style={{ flex: 1 }}>{text}</Body></View>;
  return (
    <Sheet open={open} onClose={onClose} title="How to read the eye" skin={skin}>
      <Body bold>It's a clock for your whole day: noon at the top, midnight at the bottom.</Body>
      <View accessible accessibilityRole="image" accessibilityLabel={`Your day as a round clock, with ${spoken(Math.abs(m.limit - waste))} ${over ? "over your limit" : "left"} written in the middle`} style={{ alignSelf: "center", width: D, height: D, alignItems: "center", justifyContent: "center" }}>
        <View style={{ position: "absolute" }}><Iris words size={D} pieces={m.pieces} upto={upto} pupil={D * 0.23} /></View>
        <View style={{ position: "absolute", width: D, height: D, transform: [{ rotate: `${deg}deg` }] }}><View style={{ position: "absolute", left: D / 2 - 1, top: D * 0.055, width: 2, height: D * 0.215, backgroundColor: "#ffffff" }} /><View style={{ position: "absolute", left: D / 2 - 9, top: D * 0.27 - 17, width: 18, height: 18, borderRadius: 9, backgroundColor: "#ffffff" }} /></View>
        <Num size={D * 0.15} color="#ffffff">{hm(Math.abs(m.limit - waste))}</Num><Note color="#ffffff" style={{ marginBottom: 6 }}>{over ? "over" : "left"}</Note><Left used={waste / Math.max(1, m.limit)} width={D * 0.24} height={7} />
      </View>
      <View style={{ gap: 12 }}>
        {key("waste", <Tuft kind="waste" size={28} />, "Red, with a light dot at the tip: time-wasters, like feeds, short videos and games.")}
        {key("study", <Tuft kind="study" size={28} />, "Blue: studying.")}
        {key("rest", <Tuft kind="rest" size={28} />, "Green: a break you took.")}
        {key("other", <Tuft kind="other" size={28} />, "Grey: anything else.")}
        {key("now", <><View style={{ width: 2, height: 22, backgroundColor: "#ffffff" }} /><View style={{ width: 14, height: 14, borderRadius: 7, marginTop: -3, backgroundColor: "#ffffff" }} /></>, "The white line and dot: now.")}
        {key("left", <Left used={Math.max(0.25, Math.min(0.75, used))} width={34} height={8} />, `The number in the middle: what's left of your daily limit, ${hm(m.limit)}. In the bar, red is used and white is left.`)}
        {key("mood", <View style={{ width: 46, height: 46, flexDirection: "row" }}>{(["calm", "close", "over"] as const).map((k) => <View key={k} style={{ flex: 1, backgroundColor: skinFor(k, false).lid }} />)}</View>, `The colour of the screen: green is fine, yellow means most of your limit is used, red is past it. Now it's ${{ calm: "green", close: "yellow", over: "red" }[moodFor(waste, m.limit) as "calm" | "close" | "over"]}.`)}
      </View>
      {laptop ? <Body>The threads are this phone's day. The numbers count all your devices.</Body> : null}
      <Body>Touch the eye to see what you did at any moment.</Body>
      {onPlay ? <Pill title="Play my day" icon={<Icon name="play" size={16} fill color={skin.dark ? INK : skin.lid} />} onPress={onPlay} /> : null}
    </Sheet>
  );
}

/** "Instagram took 17m, YouTube 12m and your laptop 12m." `most`: how many to name. */
export function whereTo(top: M["top"], most = 3): string {
  const all = top.filter((a) => a.min > 0).sort((a, b) => b.min - a.min), three = all.filter((a) => a.name !== OTHER_APPS).slice(0, most), who = (a: { name: string }, first = false) => (a.name === LAPTOP_SHARE ? `${first ? "Your" : "your"} laptop` : a.name);
  const [one, ...next] = three, rest = next.map((a) => `${who(a)} ${hm(a.min)}`);
  if (!one) return "";
  if (all.length > three.length) return `${who(one, true)} took the most, ${hm(one.min)}${rest.length ? `, then ${rest.join(" and ")}` : ""}.`;
  return `${who(one, true)} took ${hm(one.min)}${rest.length > 1 ? `, ${rest[0]} and ${rest[1]}` : rest.length ? ` and ${rest[0]}` : ""}.`;
}
