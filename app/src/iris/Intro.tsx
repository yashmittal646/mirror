import { useEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, AppState, BackHandler, PermissionsAndroid, Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { eyeTour, TOUR_DONE, type Piece } from "@mirror/shared";
import { watch } from "../data";
import { Native } from "../native";
import Svg, { Circle, Path } from "react-native-svg";
import { Eye } from "./Eye";
import { Body, Head, Note, Pill, Tuft } from "./kit";
import { FONT, GUTTER, INK, skinFor, SkinContext, type Mood } from "./theme";
import { LimitButtons } from "./Week";

/** An ordinary day, for showing how the eye works before there's a real one. */
const SAMPLE: Piece[] = Array.from({ length: 144 }, () => ({ study: 0, waste: 0, rest: 0, other: 0 }));
for (const [from, n, kind, min] of [[18, 1, "waste", 9], [28, 3, "study", 10], [32, 5, "study", 10], [39, 4, "study", 10], [44, 1, "waste", 8], [53, 1, "other", 10], [55, 2, "waste", 9], [60, 4, "study", 10], [69, 1, "rest", 10], [74, 3, "study", 10], [82, 1, "waste", 9], [87, 1, "other", 7], [94, 2, "waste", 7], [99, 2, "other", 9]] as const) for (let i = 0; i < n; i++) SAMPLE[from + i]![kind] = min;
const NONE: Piece[] = SAMPLE.map(() => ({ study: 0, waste: 0, rest: 0, other: 0 }));

/** A big eye above, what there is to say on its lower lid (it scrolls when it doesn't fit), and the buttons, always in sight. */
function Scene({ mood, dark, closed, pieces = SAMPLE, upto = 106, value = "", label = "", used, now, top, children, foot, name, over }: { mood: Mood; dark: boolean; closed: number; pieces?: Piece[]; upto?: number; value?: string; label?: string; used?: number; now?: boolean; top?: ReactNode; children: ReactNode; foot: ReactNode; name: string; over?: (room: number) => ReactNode }) {
  const { width: W, height: H, fontScale } = useWindowDimensions(), inset = useSafeAreaInsets(), skin = skinFor(mood, dark), [text, setText] = useState(230), [press, setPress] = useState(96);
  const y = inset.top + (top ? 74 : 40), bottom = Math.max(y + (fontScale > 1.3 ? 110 : value ? 190 : 150), H - text - press - 26);
  return (
    <SkinContext.Provider value={skin}>
      <View style={{ flex: 1, backgroundColor: skin.lid }}>
        <Eye width={W} height={H} top={y} bottom={bottom} skin={skin} pieces={pieces} upto={upto} used={used} closed={closed} now={now} value={value} label={label} accessibilityLabel={name} />
        {over ? <View pointerEvents="none" style={{ position: "absolute", top: y, left: 0, right: 0, height: bottom - y, alignItems: "center", justifyContent: "center" }}>{over(bottom - y)}</View> : null}
        {top ? <View style={{ position: "absolute", top: inset.top + 14, left: GUTTER, right: GUTTER }}>{top}</View> : null}
        <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, maxHeight: H - bottom - 8 }}>
          <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} onContentSizeChange={(_, h) => setText(Math.round(h))} contentContainerStyle={{ paddingHorizontal: GUTTER, paddingTop: 14, paddingBottom: 14, gap: 14 }}>{children}</ScrollView>
          <View onLayout={(e) => setPress(Math.round(e.nativeEvent.layout.height))} style={{ paddingHorizontal: GUTTER, paddingBottom: inset.bottom + 18, gap: 14 }}>{foot}</View>
        </View>
      </View>
    </SkinContext.Provider>
  );
}

/** The first screen anyone sees. */
export function Welcome({ dark, onPick }: { dark: boolean; onPick: (both: boolean) => void }) {
  const [closed, setClosed] = useState(1), { height: H } = useWindowDimensions();
  useEffect(() => { const t = setTimeout(() => setClosed(0), 650); return () => clearTimeout(t); }, []);
  return (
    <Scene mood="over" dark={dark} closed={closed} name="A big eye opening" top={<Text style={{ fontFamily: FONT.wide, fontSize: 22, textAlign: "center", color: dark ? "#ff6b4d" : INK }}>Mirror</Text>}
      foot={<><Pill title="Connect my phone and laptop" onPress={() => onPick(true)} /><Pill soft title="Just this phone" note="You can add a laptop later" onPress={() => onPick(false)} /></>}>
      <Head size={H < 720 ? 28 : 40} style={{ letterSpacing: -0.4 }}>Your attention doesn't stop at one screen</Head>
      <Body>Mirror counts how long you study and how long you scroll, on your phone and laptop. When scrolling goes on too long, it tells you.</Body>
    </Scene>
  );
}

/**
 * One permission at a time, each with why, and only what the first day needs: the camera is asked for when you open posture.
 * The eye opens a little further with every one you allow. `there`: what to do on Android's own screen.
 */
interface Step { title: string; why: string; there?: string; done: () => boolean | Promise<boolean>; ask: () => void | Promise<unknown>; required?: boolean; cta: string }
const granted = async (p: string) => PermissionsAndroid.check(p as never).catch(() => false);
const STEPS: Step[] = [
  { title: "See which app is open", why: "That's how Mirror tells study from time-wasters. Nobody else can see your apps, not even us.", there: "Android's settings open. Find Mirror, switch it on, and come back.", done: () => Native.hasUsageAccess(), ask: () => Native.openUsageSettings(), required: true, cta: "Open usage access" },
  { title: "Send you reminders", why: "Mirror tells you when you've been scrolling for long, and praises you when you stop by yourself.", done: () => Number(Platform.Version) < 33 || granted(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS!), ask: () => PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS!), cta: "Allow notifications" },
  { title: "Show reminders over other apps", why: "The reminder opens on top of the app you're scrolling. Without this it's only a notification.", there: "Android's settings open. Find Mirror, switch it on, and come back.", done: () => Native.canOverlay(), ask: () => Native.openOverlaySettings(), cta: "Allow the card" },
  { title: "Keep running in the background", why: "Some phones stop apps to save battery. Then the reminders stop too.", done: () => Native.batteryFree(), ask: () => Native.openBatterySettings(), cta: "Let Mirror keep running" },
  { title: "Tell lectures from other videos", why: "Mirror reads the title of the video playing on YouTube, judges it on this phone and forgets it. If you skip this, all of YouTube counts as time-wasting.", there: "Android's settings open. Find Mirror, switch it on, and come back.", done: () => Native.canSeeMedia(), ask: () => Native.openMediaSettings(), cta: "Allow reading titles" },
];
export function Setup({ dark, onDone, limit, onLimit }: { dark: boolean; onDone: () => void; limit: number; onLimit: (min: number) => void }) {
  const [i, setI] = useState(0), [ok, setOk] = useState(false), [allowed, setAllowed] = useState(0), [finishing, setFinishing] = useState(false), step = STEPS[i];
  // Re-check when you come back from Android's settings, and every moment while waiting.
  useEffect(() => {
    if (!step) return;
    const check = () => void Promise.resolve(step.done()).then(setOk);
    check();
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") check(); }), t = setInterval(check, 1500);
    return () => { sub.remove(); clearInterval(t); };
  }, [i]);
  useEffect(() => { if (ok) AccessibilityInfo.announceForAccessibility("Allowed"); }, [ok]);
  const next = (yes: boolean) => { if (yes) setAllowed((n) => n + 1); setOk(false); setI(i + 1); };
  // `watch` asks for notifications again: not right after you skipped them. Today offers it instead.
  const finish = async () => { setFinishing(true); if (await STEPS[1]!.done()) await watch().catch(() => false); onDone(); };
  const open = allowed + (step && ok ? 1 : 0);
  return (
    <Scene mood={step ? "rest" : "calm"} dark={dark} closed={step ? (open ? 0.82 - (0.82 * open) / STEPS.length : 1) : 0} pieces={step ? NONE : SAMPLE} upto={step ? 144 : 106} name={step ? `The eye is ${Math.round((100 * open) / STEPS.length)}% open` : "The eye is open"}
      foot={step ? <>
        {ok ? <Pill title="Done. Next" onPress={() => next(true)} /> : <Pill title={step.cta} onPress={() => void step.ask()} />}
        {ok ? null : step.required ? <Note style={{ textAlign: "center" }}>Mirror can't count anything without this one.</Note> : <Pill soft title="Skip for now" onPress={() => next(false)} />}
      </> : <Pill title={finishing ? "Starting…" : "Start Mirror"} disabled={finishing} onPress={() => void finish()} />}>
      {step ? <>
        <View accessibilityLiveRegion="polite" style={{ gap: 10 }}>
          <Note>{`Step ${i + 1} of ${STEPS.length + 1}`}</Note>
          <Head size={34}>{step.title}</Head>
          <Body>{step.why}</Body>
        </View>
        {ok || !step.there ? null : <Note>{step.there}</Note>}
      </> : <>
        <View accessibilityLiveRegion="polite" style={{ gap: 10 }}>
          <Note>{`Step ${STEPS.length + 1} of ${STEPS.length + 1}`}</Note>
          <Head size={34}>How much scrolling a day is fine for you?</Head>
          <Body>Feeds, short videos and games, added up over the day. Nothing is locked: Mirror tells you once when you reach it.</Body>
        </View>
        <LimitButtons value={limit} onChange={onLimit} />
        <Note style={{ textAlign: "center" }}>You can change it any time, under You.</Note>
      </>}
    </Scene>
  );
}

const SCENES: { mood: Mood; closed: number; value?: string; label?: string; used?: number }[] = [
  { mood: "calm", closed: 0, value: "36m", label: "left of 1h 15m", used: 0.52 },
  { mood: "over", closed: 0 },
  { mood: "rest", closed: 1 },
  { mood: "close", closed: 0.12 },
  { mood: "calm", closed: 0.34 },
  { mood: "rest", closed: 0.62 },
];
const SPIRAL = Array.from({ length: 121 }, (_, i) => { const a = (i / 120) * Math.PI * 7, r = 15 + (i / 120) * 25; return `${i ? "L" : "M"}${(101 + r * Math.cos(a)).toFixed(1)} ${(76 + r * Math.sin(a)).toFixed(1)}`; }).join("");
/** The real nudge on a small phone: what you'll see over a time-waster. */
const MiniNudge = ({ room }: { room: number }) => (
  <View importantForAccessibility="no-hide-descendants" style={{ width: 214, height: 336, borderRadius: 36, borderWidth: 6, borderColor: INK, backgroundColor: "#ffd447", overflow: "hidden", transform: [{ rotate: "-4deg" }, { scale: Math.min(1, (room - 24) / 336) }] }}>
    <Svg width={202} height={142}>
      <Path d="M-6 62Q101 -6 208 62V90Q101 158 -6 90Z" fill="#ffffff" />
      <Circle cx={101} cy={76} r={42} fill={INK} /><Path d={SPIRAL} stroke="#ffd447" strokeWidth={4} fill="none" /><Circle cx={101} cy={76} r={18} fill="#0b0712" /><Circle cx={112} cy={64} r={4.6} fill="#ffffff" />
      <Path d="M-6 62Q101 -6 208 62" stroke="#f0a93c" strokeWidth={6} fill="none" /><Path d="M-6 90Q101 158 208 90" stroke="#f0a93c" strokeWidth={4} fill="none" />
    </Svg>
    <View style={{ paddingHorizontal: 14, gap: 6 }}>
      <Text style={{ fontFamily: FONT.head, fontSize: 21, lineHeight: 22, color: INK, textAlign: "center" }}>25 minutes on Instagram</Text>
      <Text style={{ fontFamily: FONT.body, fontSize: 12, lineHeight: 15, color: INK, textAlign: "center", marginBottom: 2 }}>All in one go. Close it here, or take a break on purpose.</Text>
      {["Close this app", "I'm on a break", "I'm studying"].map((t, k) => <View key={t} style={{ height: 27, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: k ? "#ffe68a" : INK }}><Text style={{ fontFamily: FONT.bold, fontSize: 12, color: k ? INK : "#ffd447" }}>{t}</Text></View>)}
    </View>
  </View>
);
/** Six cards after setup (and again from You): first how to read the eye, then what Mirror does. Back goes back; from the first card it skips. */
export function Tour({ dark, onDone }: { dark: boolean; onDone: () => void }) {
  const cards = eyeTour("phone"), [i, setI] = useState(0), last = i === cards.length - 1, c = cards[i]!, s = SCENES[i]!, at = useRef(0);
  at.current = i;
  useEffect(() => { const sub = BackHandler.addEventListener("hardwareBackPress", () => { if (at.current) setI(at.current - 1); else onDone(); return true; }); return () => sub.remove(); }, [onDone]);
  return (
    <Scene mood={s.mood} dark={dark} closed={s.closed} value={s.value} label={s.label} used={s.used} now={i === 0} name={i === 0 ? "An example eye: blue and red threads around a clock, 36 minutes left" : "An eye"} over={i === 1 ? (room) => <MiniNudge room={room} /> : undefined}
      top={<View style={{ minHeight: 40, flexDirection: "row", alignItems: "center", gap: 7 }}>{cards.map((_, k) => <View key={k} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: k <= i ? skinFor(s.mood, dark).text : skinFor(s.mood, dark).line }} />)}{last ? null : <Pressable accessibilityRole="button" accessibilityLabel="Skip the tour" onPress={onDone} hitSlop={12} style={{ paddingLeft: 10, minHeight: 40, justifyContent: "center" }}><Body bold size={15}>Skip</Body></Pressable>}</View>}
      foot={<Pill title={last ? TOUR_DONE : "Next"} onPress={() => (last ? onDone() : setI(i + 1))} />}>
      <View accessibilityLiveRegion="polite" style={{ gap: 10 }}>
        <Head size={34}>{c.title}</Head>
        <Body>{c.text}</Body>
        {i === 0 ? <View style={{ gap: 8 }}>{([["waste", "Red, with a dot: time-wasters, like feeds, short videos and games"], ["study", "Blue: study"], ["rest", "Green: a break"], ["other", "Grey: anything else"]] as const).map(([k, name]) => <View key={k} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: dark ? "#342846" : INK, alignItems: "center", justifyContent: "center" }}><Tuft kind={k} size={22} /></View><Body bold size={15} style={{ flex: 1 }}>{name}</Body></View>)}</View> : null}
      </View>
    </Scene>
  );
}
