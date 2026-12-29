import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, Text, useWindowDimensions, View, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { dayStart, PIECE_MIN, pieceTime } from "@mirror/shared";
import { LAPTOP_SHARE, OTHER_APPS, type M } from "../state";
import type { Visit } from "../data";
import { DayBars } from "./charts";
import { Eye } from "./Eye";
import { Body, Chip, Chips, Glass, Head, Icon, Note, Num, Pill, RoundButton, Row, Share, Tuft, Two } from "./kit";
import { clock, FONT, GUTTER, headline, hm, INK, MARK, moodFor, motion, said, skinFor, SkinContext, spoken, type Mood } from "./theme";
import { AppSheet, BreakSheet, byHour, DaySheet, early, EyeSheet, SleepSheet, StudySheet, whereTo } from "./TodaySheets";
import { TeachSheet } from "./You";
import { PostureSheet, usePosture } from "./Posture";
import { FaceSheet, useFace } from "./Face";

export const NAV = 64;
type Open = "break" | "study" | "sleep" | "day" | "eye" | "teach" | "posture" | "face" | null;

/** Today has been counted at least once. */
const counted = (m: M) => m.measured || m.kinds !== null;
/** What the lids wear on Today; the strip behind the clock and the tabs wear the same. */
export const moodNow = (m: M): Mood => (!counted(m) ? "plain" : m.rest.until > Date.now() || (m.measured && !m.access) ? "rest" : moodFor(m.kinds?.waste ?? m.today?.wasteMin ?? 0, m.limit));
/** How the day is going, and where the time went: what the lid says. The numbers are in the eye. */
function verdict(m: M, waste: number, study: number, limit: number): { title: string; under: string; mood: Mood } {
  const mood = moodNow(m), now = Date.now(), last = m.visits.at(-1), h = new Date(now).getHours(), title = headline(waste, study, limit, h);
  if (!counted(m)) return { mood, title: "One moment", under: "Mirror is counting your day so far." };
  if (m.off?.ask) return { mood, title: "Still studying?", under: m.off.running ? `The timer says ${hm(m.off.min)}. If you don't answer, it stops there.` : `The timer stopped at ${hm(m.off.min)}, because nobody answered. If you studied on, the time since counts too.` };
  if (mood === "rest") return { mood, title: "On a break", under: "Use any app you like. Time-wasters don't count, and no reminders come." };
  if (m.off?.running) return { mood, title: "Study timer is on", under: `${hm(m.off.min)} so far. ${m.off.words !== "Counting" ? said(m.off.words) : m.live ? "It pauses while you use another app" : "Reminders are off, so it won't pause by itself"}.` };
  if (waste < 1) return { mood, title, under: study >= 1 ? `Nothing on time-wasters, and ${hm(study)} studied.` : "The eye fills in as your day goes by." };
  // The last few minutes, if a time-waster still has you; else what took the most. Past the limit one name is enough.
  const min = last && last.kind === "waste" && now - last.end < 10 * 60000 ? Math.round((last.end - last.start) / 60000) : 0, fact = min >= 3 ? `Your last ${min} minutes went to ${last!.name}.` : whereTo(m.top, mood === "over" ? 1 : 3);
  if (mood === "over") return { mood, title, under: (h >= 23 || h < 4) && m.night ? `It's late. You slept ${hm(m.night.min)} last night.` : `${fact} Your ${hm(limit)} starts again at 4\u00a0am.`.trim() };
  return { mood, title, under: fact };
}
/** The stay in an app that fills most of a ten-minute piece. */
function stayAt(visits: Visit[], piece: number, from: number): (Visit & { min: number }) | null {
  const a = from + piece * PIECE_MIN * 60000, b = a + PIECE_MIN * 60000;
  let best: (Visit & { min: number }) | null = null, most = 0;
  for (const v of visits) { const ms = Math.min(v.end, b) - Math.max(v.start, a); if (ms > most) { most = ms; best = { ...v, min: Math.max(1, Math.round((v.end - v.start) / 60000)) }; } }
  return best;
}
const KIND = { study: "study", waste: "time-waster", rest: "on a break", other: "other use" } as const;

export function Today({ m, dark }: { m: M; dark: boolean }) {
  const { width: W, height: winH, fontScale } = useWindowDimensions(), inset = useSafeAreaInsets(), [open, setOpen] = useState<Open>(null), [app, setApp] = useState<{ pkg: string; name: string; min: number } | null>(null), [probe, setProbe] = useState<number | null>(null), [scrubbing, setScrubbing] = useState(false), [counts, setCounts] = useState("");
  const now = Date.now(), from = dayStart(now), upto = Math.min(144, Math.ceil((now - from) / (PIECE_MIN * 60000))), h = new Date(now).getHours();
  const waste = m.kinds?.waste ?? m.today?.wasteMin ?? 0, study = m.kinds?.study ?? m.today?.studyMin ?? 0;
  const v = verdict(m, waste, study, m.limit), skin = skinFor(v.mood, dark), face = useFace(), posture = usePosture(m);

  // A touched moment stays until you touch another, or go back to now.
  const stay = useMemo(() => (probe === null ? null : stayAt(m.visits, probe, from)), [probe, m.visits, from]);
  // "Play my day": the clock's hand walks from 4 am to now, stopping at every stay, while the time on time-wasters adds up.
  const steps = useMemo(() => m.visits.filter((x) => x.end - x.start >= 4 * 60000 && x.kind !== "other"), [m.visits]), [play, setPlay] = useState(-1), playing = play >= 0 && play < steps.length;
  useEffect(() => { if (play < 0) return; if (play >= steps.length) { setPlay(-1); return; } const t = setTimeout(() => setPlay(play + 1), 2500); return () => clearTimeout(t); }, [play, steps.length]);
  const at = playing ? steps[play]! : null, played = at ? Math.round(m.visits.filter((x) => x.kind === "waste" && x.start <= at.start).reduce((a, x) => a + x.end - x.start, 0) / 60000) : 0, pieceOf = (t: number) => Math.max(0, Math.min(upto - 1, Math.floor((t - from) / (PIECE_MIN * 60000))));
  const back = () => { setProbe(null); setPlay(-1); }, away = probe !== null || playing, scroller = useRef<ScrollViewInstance>(null), start = steps.length ? () => { setOpen(null); setProbe(null); scroller.current?.scrollTo({ y: 0, animated: !motion.still }); setPlay(0); } : undefined;

  // The words above and below the eye are measured: with large text they take more room, and the eye opens a little less.
  const [headH, setHeadH] = useState(0), [footH, setFootH] = useState(0), [viewH, setViewH] = useState(winH - NAV - inset.bottom);
  const small = winH < 760 || W < 380, above = Math.max(small ? 142 : 172, headH + (small ? 18 : 40)), below = Math.max(small ? 170 : 196, footH + (small ? 4 : 12));
  const heroH = Math.max(viewH, inset.top + above + below + 190), top = inset.top + above, bottom = heroH - below, room = bottom - (bottom - top) * 0.21 - top - 30;
  const known = counted(m), onBreak = m.rest.until > now, left = Math.max(1, Math.ceil((m.rest.until - now) / 60000));
  // What Mirror needs from you is below the first screen, so the link down there says so.
  const waiting = !m.live ? "Reminders are off" : m.ask ? `What is ${m.ask.name} for you?` : m.free.length ? "Were you studying from books?" : "";
  const elsewhere = Math.round(m.kinds?.away?.waste ?? 0), sits = posture.used, sees = face.result !== null;
  return (
    <SkinContext.Provider value={skin}>
      <ScrollView ref={scroller} onLayout={(e) => setViewH(Math.round(e.nativeEvent.layout.height))} style={{ flex: 1, backgroundColor: skin.lid }} scrollEnabled={!scrubbing} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 28 }}>
        <View style={{ height: heroH }}>
          <Eye width={W} height={heroH} top={top} bottom={bottom} skin={skin} pieces={m.pieces} upto={at ? pieceOf(at.end) + 1 : upto} used={probe !== null ? undefined : (at ? played : waste) / Math.max(1, m.limit)} closed={onBreak || !known ? 1 : h >= 23 || h < 4 ? 0.1 : 0} lashes={known ? Math.ceil(left / 5) : undefined} fold={!small} now={!playing}
            value={at ? hm(played) : probe !== null ? (stay ? hm(stay.min) : "–") : hm(Math.abs(m.limit - waste))} label={at ? "on time-wasters by then" : probe !== null ? (stay ? KIND[stay.kind] : "not used") : waste >= m.limit ? "over your limit" : `left of ${hm(m.limit)}`} color={probe !== null && stay && !at ? MARK[stay.kind] : undefined}
            probing={at ? pieceOf(at.start) : probe} onProbe={(p) => { setPlay(-1); setProbe(p); }} onScrub={setScrubbing} onList={() => setOpen("day")}
            accessibilityLabel={!known ? "The eye is shut while Mirror counts your day" : onBreak ? "The eye is shut: you're on a break" : `Your day as an eye. ${waste >= m.limit ? `${spoken(waste - m.limit)} over your limit of ${spoken(m.limit)}` : `${spoken(m.limit - waste)} left of ${spoken(m.limit)}`}`} />
          {/* The eye makes room for the words, but stays put while they change under your finger. */}
          <View pointerEvents="box-none" onLayout={(e) => { if (!away) setHeadH(Math.round(e.nativeEvent.layout.height)); }} style={{ position: "absolute", left: GUTTER, right: GUTTER, top: inset.top + 10 }}>
            <View pointerEvents="box-none" style={{ minHeight: 48, marginBottom: 2, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text accessible={false} importantForAccessibility="no" maxFontSizeMultiplier={1.4} style={{ fontFamily: FONT.wide, fontSize: 16, lineHeight: 34, color: skin.text }}>Mirror</Text>
              {away ? <Pressable accessibilityRole="button" accessibilityLabel={playing ? "Stop playing your day" : "Back to now"} onPress={back} style={{ minHeight: 48, marginRight: -10, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 7, borderRadius: 24, backgroundColor: skin.soft }}><Icon name={playing ? "stop" : "back"} size={playing ? 14 : 18} fill={playing} /><Body bold size={15}>{playing ? "Stop" : "Back to now"}</Body></Pressable>
                : <View style={{ marginRight: -6 }}><RoundButton icon="ask" label="How to read the eye" onPress={() => setOpen("eye")} /></View>}
            </View>
            <View pointerEvents="none" accessibilityLiveRegion={playing ? "none" : "polite"}>
              <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.25} style={{ fontFamily: FONT.head, fontSize: small ? 38 : 45, lineHeight: small ? 44 : 52, letterSpacing: -0.4, color: skin.text }}>{at ? clock(at.start) : probe !== null ? pieceTime(probe) : v.title}</Text>
              <Body size={16} style={{ marginTop: 1 }}>{at ? `${at.name}, ${hm((at.end - at.start) / 60000)}, ${KIND[at.kind]}` : probe !== null ? (stay ? `${stay.name}, from ${clock(stay.start)} to ${clock(stay.end)}` : "The phone wasn't used then.") : v.under}</Body>
            </View>
          </View>
          {onBreak ? <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: top + (small ? 2 : 18), height: room, justifyContent: "center", alignItems: "center" }} accessible accessibilityLabel={`${spoken(left)} left of your break, until ${clock(m.rest.until)}`}>
            <Text maxFontSizeMultiplier={1} style={{ fontFamily: FONT.head, fontSize: Math.min(132, room * 0.62), lineHeight: Math.min(136, room * 0.65), color: skin.text, includeFontPadding: false }}>{left}</Text><Body bold size={17}>{`${left === 1 ? "minute" : "minutes"} left, until ${clock(m.rest.until)}`}</Body>
          </View> : null}
          <View onLayout={(e) => setFootH(Math.round(e.nativeEvent.layout.height))} style={{ position: "absolute", left: GUTTER, right: GUTTER, bottom: 0, gap: small ? 8 : 14 }}>
            <Two>
              <Total kind="waste" name={W / fontScale < 380 ? "time-wasters" : "on time-wasters"} min={known ? waste : null} onPress={() => setOpen("day")} dark={skin.dark} />
              <Total kind="study" name="studied" min={known ? study : null} onPress={() => setOpen("day")} dark={skin.dark} />
            </Two>
            <Two>
              {m.off?.ask ? <><Pill flex title="Still studying" onPress={m.stillStudying} /><Pill flex soft title={m.off.running ? "Stop the timer" : "Leave it"} onPress={m.stopOff} /></> : <>
                {onBreak ? <Pill flex title="End the break" onPress={m.endBreak} /> : <Pill flex soft={skin.dark} title="Take a break" note="scroll freely" icon={<Tuft kind="rest" size={24} />} onPress={() => setOpen("break")} />}
                {m.off?.running ? <Pill flex soft={skin.dark || onBreak} title="Stop the timer" onPress={m.stopOff} /> : <Pill flex soft={skin.dark || onBreak} title="Study timer" note="books and notes" icon={<Tuft kind="study" size={24} />} onPress={() => setOpen("study")} />}
              </>}
            </Two>
            <Pressable accessibilityRole="button" accessibilityHint="Scrolls down" onPress={() => { scroller.current?.scrollTo({ y: heroH - inset.top + 2, animated: !motion.still }); }} style={{ minHeight: 44, marginTop: -6, alignItems: "center", justifyContent: "center" }}>
              <View style={{ flexDirection: "row", gap: 7, alignItems: "center", ...(waiting ? { backgroundColor: skin.soft, borderRadius: 18, minHeight: 36, paddingHorizontal: 16, paddingVertical: 5 } : null) }}><Body bold size={15} style={{ flexShrink: 1 }} color={waiting ? skin.text : skin.dim}>{waiting || "More about today"}</Body><Icon name="down" size={16} color={waiting ? skin.text : skin.dim} width={3} /></View>
            </Pressable>
          </View>
        </View>

        <View style={{ paddingHorizontal: GUTTER, gap: 26, paddingTop: 14 }}>
          {m.live ? null : <Ask title="Reminders are off on this phone" note="Mirror still counts, but it won't say anything while you scroll. And it can't tell lectures on YouTube, so all of YouTube counts as time-wasting."><Chip title="Turn them on" on onPress={() => void m.setLive(true)} disabled={m.busy} /></Ask>}
          {m.ask ? <Ask title={`How should Mirror count ${m.ask.name}?`} note={`You used it for ${hm(m.ask.min)} today. So far it counts as neither. “It depends” means visits of 10 minutes or more count as time-wasting, short ones don't. You can change your mind later, under You.`}>
            {([["Study", "study"], ["Time-waster", "waste"], ["Neither", "other"], ["It depends", "auto"]] as const).map(([t, k]) => <Chip key={k} title={t} onPress={() => void m.sortApp(m.ask!.pkg, k)} />)}
          </Ask> : null}
          {m.free.length ? <FreeTimes m={m} onDone={setCounts} /> : counts ? <View accessibilityLiveRegion="polite"><Body bold>{counts}</Body></View> : null}

          <DayStrip m={m} now={(now - from) / 3600000} onPress={() => setOpen("day")} />

          <View>
            <Head size={28}>{waste >= 1 && m.top.length ? `Where the ${hm(waste)} went` : m.measured ? "No time-wasters yet today" : "Counting your day…"}</Head>
            {m.top.length ? <Note style={{ marginTop: 3, marginBottom: 4 }}>{`${elsewhere >= 1 ? `Phone ${hm(waste - elsewhere)}, laptop ${hm(elsewhere)}. ` : ""}Something wrong? Tap an app to change how it counts.`}</Note> : null}
            {m.top.map((a) => { const tap = a.pkg ? () => setApp({ pkg: a.pkg!, name: a.name, min: a.min }) : a.name === OTHER_APPS ? () => setOpen("teach") : undefined, inside = <>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><Body bold size={17} style={{ flex: 1 }}>{a.name}</Body><Num size={20}>{hm(a.min)}</Num>{tap ? <Icon name="right" size={18} color={skin.dim} /> : <View style={{ width: 18 }} />}</View><Share of={Math.max(...m.top.map((x) => x.min))} value={a.min} />
            </>; return tap ? <Pressable key={a.pkg ?? a.name} accessibilityRole="button" accessibilityLabel={`${a.name}, ${spoken(a.min)}`} accessibilityHint="Change how it counts" onPress={tap} style={({ pressed }) => ({ minHeight: 56, paddingVertical: 9, gap: 7, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>{inside}</Pressable>
              : <View key={a.name} accessible accessibilityLabel={`${a.name === LAPTOP_SHARE ? "On your laptop" : a.name}, ${spoken(a.min)}`} style={{ minHeight: 56, paddingVertical: 9, gap: 7, justifyContent: "center" }}>{inside}</View>; })}
          </View>

          <View style={{ borderTopWidth: 1.5, borderColor: skin.line }}>
            <Row title="This phone's screen was on" note={m.offToday >= 1 ? "All apps together. Books not included" : "All apps together, today"} value={m.today || m.measured ? hm(m.today?.screenMin ?? 0) : "–"} spoken={m.today || m.measured ? spoken(m.today?.screenMin ?? 0) : "Not counted yet"} />
            <Row title="Sleep last night" note={m.night ? `${m.night.start !== undefined ? `You didn't touch the phone from ${clock(m.night.start)} to ${clock(m.night.end!)}. ` : m.night.from === "you" ? "Typed in by you. " : "From your watch. "}Not right? Tap to correct` : !m.measured ? "Counting…" : early(h) ? "Mirror works it out after 2 pm. Tap to type it in now" : "Not measured. Tap to type it in"} value={m.night ? hm(m.night.min) : "–"} spoken={m.night ? `${m.night.from === "phone" ? "about " : ""}${spoken(m.night.min)} of sleep` : undefined} onPress={() => setOpen("sleep")} />
            <Row last={!sees} title="How you're sitting" note={sits ? posture.line : "Off. Mirror can look now and then and tell you when you slouch"} onPress={() => setOpen("posture")} />
            {sees ? <Row last title="Eyes and face" note={face.line} onPress={() => setOpen("face")} /> : null}
          </View>
        </View>
      </ScrollView>

      <BreakSheet m={m} open={open === "break"} onClose={() => setOpen(null)} skin={skinFor("rest", dark)} />
      <StudySheet m={m} open={open === "study"} onClose={() => setOpen(null)} skin={skinFor("calm", dark)} />
      <SleepSheet m={m} open={open === "sleep"} onClose={() => setOpen(null)} skin={skinFor("rest", dark)} />
      <DaySheet m={m} open={open === "day"} onClose={() => setOpen(null)} onPlay={onBreak ? undefined : start} skin={skinFor("plain", dark)} study={study} waste={waste} />
      <EyeSheet m={m} open={open === "eye"} onClose={() => setOpen(null)} onPlay={onBreak ? undefined : start} skin={skinFor("plain", dark)} waste={waste} upto={upto} />
      <AppSheet m={m} app={app} onClose={() => setApp(null)} skin={skinFor("close", dark)} />
      <TeachSheet days={m.days} open={open === "teach"} onClose={() => { setOpen(null); void m.refresh(); }} skin={skinFor("close", dark)} />
      <PostureSheet m={m} auto={posture.auto} open={open === "posture"} onClose={() => setOpen(null)} skin={skinFor("calm", dark)} />
      <FaceSheet face={face} open={open === "face"} onClose={() => setOpen(null)} skin={skinFor("rest", dark)} />
    </SkinContext.Provider>
  );
}

/** The day as a straight line of hours, right under the eye: easier to read than a circle. Pressing it opens the list. */
function DayStrip({ m, now, onPress }: { m: M; now: number; onPress: () => void }) {
  const hours = byHour(m.pieces), any = (["waste", "study", "rest", "other"] as const).filter((k) => hours.some((h) => h[k] >= 0.5)), sum = (k: "study" | "waste") => Math.round(hours.reduce((a, h) => a + h[k], 0));
  const most = hours.reduce((a, h, i) => (h.waste > hours[a]!.waste ? i : a), 0), when = hours[most]!.waste >= 5 ? ` Most of it between ${clock(hourAt(most))} and ${clock(hourAt(most + 1))}.` : "";
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Your day on this phone, hour by hour. ${spoken(sum("waste"))} on time-wasters, ${spoken(sum("study"))} studied.${when}`} accessibilityHint="Opens it as a list" onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}>
      <SkinContext.Provider value={skinFor("plain", true)}><Glass style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center" }}><View style={{ flex: 1 }}><Head size={22}>Your day, hour by hour</Head><Note>On this phone, today</Note></View><Icon name="right" size={20} color="#b9a9c9" /></View>
        <DayBars hours={hours} now={now} label="" />
        {any.length ? <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 6 }}>{any.map((k) => <View key={k} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Tuft kind={k} size={18} /><Note>{{ waste: "time-wasters", study: "study", rest: "break", other: "other use" }[k]}</Note></View>)}</View> : <Note>{m.measured ? "Nothing yet. Every hour you use the phone shows up here." : "Counting…"}</Note>}
      </Glass></SkinContext.Provider>
    </Pressable>
  );
}
const hourAt = (i: number) => { const d = new Date(); d.setHours((4 + i) % 24, 0, 0, 0); return d.getTime(); };

/** A total, beside a tuft of its own threads: that is the legend. Pressing it shows whose minutes they are. */
function Total({ kind, name, min, onPress, dark }: { kind: "study" | "waste"; name: string; min: number | null; onPress: () => void; dark: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${min === null ? "Not counted yet:" : spoken(min)} ${name}`} accessibilityHint="Opens your day" onPress={onPress} style={({ pressed }) => ({ flex: 1, minHeight: 50, flexDirection: "row", alignItems: "center", gap: 9, paddingLeft: 2, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: dark ? "#342846" : INK }}><Tuft kind={kind} size={25} /></View>
      <View style={{ flexShrink: 1 }}><Num size={27}>{hm(min)}</Num><Note style={{ lineHeight: 18 }}>{name}</Note></View>
    </Pressable>
  );
}
/** Something Mirror needs from you, on dark glass so it stands out once and then goes. */
function Ask({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return <SkinContext.Provider value={{ ...skinFor("rest", true), lid: INK }}><Glass><Head size={22}>{title}</Head><Chips>{children}</Chips>{note ? <Note>{note}</Note> : null}</Glass></SkinContext.Provider>;
}
function FreeTimes({ m, onDone }: { m: M; onDone: (counted: string) => void }) {
  const [picked, setPicked] = useState<number[]>([]);
  return (
    <Ask title="Were you studying from books then?" note="You didn't use your phone at these times. Tap the ones when you studied from books or notes. Nothing counts unless you choose it.">
      {m.free.map((f) => { const on = picked.includes(f.from); return <Chip key={f.from} title={`${clock(f.from)} to ${clock(f.to)}, ${hm((f.to - f.from) / 60000)}`} on={on} onPress={() => setPicked(on ? picked.filter((x) => x !== f.from) : [...picked, f.from])} />; })}
      <View style={{ width: "100%", marginTop: 4 }}><Two gap={8}><Pill flex title="Count these" disabled={!picked.length} onPress={() => { onDone(m.answerFree(picked)); setPicked([]); }} /><Pill flex soft title="I wasn't" onPress={() => { m.answerFree([]); setPicked([]); }} /></Two></View>
    </Ask>
  );
}
