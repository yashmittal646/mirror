import { useEffect, useRef, useState, type Ref } from "react";
import { AccessibilityInfo, AppState, Linking, PermissionsAndroid, Platform, Pressable, ScrollView, Text, TextInput, View, type TextInputInstance, type TextInputProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Constants from "expo-constants";
import { dayKey, nudgeText, shiftDay, VOICES, type Voice } from "@mirror/shared";
import type { M } from "../state";
import { appsToday, saveRule } from "../data";
import { setLook } from "../look";
import { Native } from "../native";
import { LimitStepper } from "./Week";
import { Iris } from "./Eye";
import { FaceSheet, useFace } from "./Face";
import { Body, Chip, Chips, Head, Icon, Note, Num, Option, Pill, Row, Rule, Sheet, Toggle, Two } from "./kit";
import { PostureSheet, usePosture } from "./Posture";
import { EyeSheet } from "./TodaySheets";
import { ago, dayName, FONT, GUTTER, hm, INK, setDim, skinFor, SkinContext, spoken, useDim, useSkin, type Skin } from "./theme";

type Open = "account" | "limit" | "reminders" | "sort" | "posture" | "face" | "sees" | "look" | "help" | "eye" | "data" | null;

export function You({ m, dark }: { m: M; dark: boolean }) {
  const inset = useSafeAreaInsets(), skin = skinFor("plain", dark), [open, setOpen] = useState<Open>(null), sees = useSees(m), posture = usePosture(m), face = useFace();
  const missing = sees.filter((s) => !s.on && s.key).length, titles = sees.find((s) => s.titles), voice = VOICES.find(([v]) => v === m.can.voice)?.[1] ?? "Plain", close = () => setOpen(null);
  return (
    <SkinContext.Provider value={skin}>
      <ScrollView style={{ flex: 1, backgroundColor: skin.lid }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: inset.top + 10, paddingHorizontal: GUTTER, paddingBottom: 30, gap: 26 }}>
        <Pairing m={m} onManage={() => setOpen("account")} />
        <View>
          <Row title="Your daily limit" note={m.account ? "For time-wasters, on all your devices together" : "For time-wasters, on this phone"} value={hm(m.limit)} spoken={spoken(m.limit)} onPress={() => setOpen("limit")} />
          <Row title="Reminders" note={m.live ? `On, ${voice} voice` : "Off on this phone"} onPress={() => setOpen("reminders")} />
          <Row last title="Study or time-waster?" note="Change how Mirror counts an app" onPress={() => setOpen("sort")} />
        </View>
        <View>
          <Row title="How you're sitting" note={posture.used ? posture.line : "Off. The front camera can check now and then"} onPress={() => setOpen("posture")} />
          <Row last title="Eyes and face" note={face.line} onPress={() => setOpen("face")} />
        </View>
        <View>
          <Row title="Permissions" note={missing ? `${missing} ${missing === 1 ? "thing isn't" : "things aren't"} allowed yet` : !titles!.on ? "Without YouTube titles, lectures count as time-wasting" : "Everything it needs is allowed"} onPress={() => setOpen("sees")} />
          <Row title="Look" note="Night colours, the widget, or the classic look" onPress={() => setOpen("look")} />
          <Row title="Help" note="How to read the eye, the tour, a test reminder" onPress={() => setOpen("help")} />
          <Row last title="Privacy and your data" note="Who can read what, and deleting it" onPress={() => setOpen("data")} />
        </View>
        <Note style={{ textAlign: "center" }}>{`Mirror ${Constants.expoConfig?.version ?? ""}`}</Note>
      </ScrollView>

      {m.account ? <Sheet open={open === "account"} onClose={close} title="Your account" skin={skinFor("rest", dark)}>
        <Body bold>{m.account.session.email}</Body>
        <Body>{m.synced ? `Synced ${ago(m.synced)}. It does this by itself every 15 minutes and when you put the phone down.` : "Not synced yet. It does this by itself every 15 minutes."}</Body>
        <Pill title={m.busy ? "Syncing…" : "Sync now"} disabled={m.busy} onPress={() => void m.syncNow()} />
        <Pill soft title="Sign out" disabled={m.busy} onPress={() => { close(); void m.signOut(); }} />
      </Sheet> : null}

      <Sheet open={open === "limit"} onClose={close} title="Your daily limit" skin={skinFor("close", dark)}><LimitStepper m={m} /></Sheet>

      <Sheet open={open === "reminders"} onClose={close} title="Reminders" skin={skinFor("close", dark)}>
        <Body>When you've been on a time-waster for a while, a card opens on top of it. You choose: close it, take a break, or say that you're studying.</Body>
        <View>
          <Toggle title="Remind me on this phone" note="When scrolling goes on for long, sooner late at night. At most 3 an hour." on={m.live} disabled={m.busy} onChange={(on) => void m.setLive(on)} />
          <Toggle title="Also when I open a time-waster" note="About 25 seconds after you open one, not only when it goes on for long." on={m.can.alerts} disabled={!m.live} onChange={m.setAlerts} />
          <Toggle title="Close the app when a break ends" note="If you're still on it. It stays closed for 25 minutes." on={m.can.lock} onChange={m.setLock} />
          <Toggle last={!m.reportsReady && !Native.roadSupported()} title="Ask if I studied from books" note="In the evening, on days with little study and long stretches without the phone." on={m.evening} onChange={m.setEvening} />
          {m.reportsReady ? <Toggle last={!Native.roadSupported()} title="Weekly report on Sunday" note="Your week as a PDF on WhatsApp." on={m.weekly} onChange={m.setWeekly} /> : null}
          {Native.roadSupported() ? <Toggle last title="Road safety" note={!m.can.road ? "Warns you when you use the phone while walking on a road. Your location stays on this phone; the road map comes from OpenStreetMap, a free public map (see Privacy)." : !Native.roadReady() ? "Not working: turn on location, set to precise, for Mirror." : `Warnings today: ${Native.roadToday()}. Map © OpenStreetMap contributors`} on={m.can.road} disabled={m.busy || !m.live} onChange={(on) => void m.setRoad(on)} /> : null}
        </View>
        <Head size={22} style={{ marginTop: 6 }}>How they talk to you</Head>
        <View accessibilityRole="radiogroup">{VOICES.map(([v, name], i) => <Option key={v} last={i === VOICES.length - 1} title={name} note={example(v)} on={m.can.voice === v} disabled={!m.live} onPress={() => m.setVoice(v)} />)}</View>
        <Pill soft title="Try one now" onPress={() => { close(); Native.testNudge(); }} />
      </Sheet>

      <TeachSheet days={m.days} open={open === "sort"} onClose={() => { close(); void m.refresh(); }} skin={skinFor("close", dark)} />
      <PostureSheet m={m} auto={posture.auto} open={open === "posture"} onClose={close} skin={skinFor("calm", dark)} />
      <FaceSheet face={face} open={open === "face"} onClose={close} skin={skinFor("rest", dark)} />

      <Sheet open={open === "sees"} onClose={close} title="Permissions" skin={skinFor("calm", dark)}>
        <Body>What you've allowed Mirror to look at. It reads all of it on this phone. Nobody else can see your apps, not even us.</Body>
        <View>{sees.map((s, i) => <Toggle key={s.title} last={i === sees.length - 1} title={s.title} note={s.why} on={s.on} disabled={m.busy} onChange={() => s.go()} />)}</View>
        <Note>Some of these open Android's own settings. Come back here when you're done.</Note>
      </Sheet>

      <LookSheet m={m} open={open === "look"} onClose={close} skin={skin} />

      <Sheet open={open === "help"} onClose={close} title="Help" skin={skinFor("calm", dark)}>
        <View>
          <Row title="How to read the eye" note="What the colours, the dot and the number mean" onPress={() => setOpen("eye")} />
          <Row title="Try a reminder" note="Shows one now, marked as a test" onPress={() => { close(); Native.testNudge(); }} />
          <Row title="Show the tour" note="Six short cards about what Mirror does" onPress={() => { close(); m.startTour(); }} />
          <Row last title="Go through setup again" note="The permissions, one at a time" onPress={() => { close(); m.runSetup(); }} />
        </View>
      </Sheet>
      <EyeSheet m={m} open={open === "eye"} onClose={close} skin={skin} waste={m.kinds?.waste ?? 0} upto={Math.min(144, Math.ceil((Date.now() - from4()) / 600000))} />

      <Sheet open={open === "data"} onClose={close} title="Privacy and your data" skin={skinFor("rest", dark)}>
        <Body>This phone keeps daily totals, your corrections and your good posture. Nothing leaves it unless you connect an account.</Body>
        <Body>With an account, the totals are locked before they leave, with a key that only your recovery words open. So is a note of the app you're on right now, for your other devices.</Body>
        <Body>The server sees your email, your IP address, when you sync and how many records you have. Nothing else.</Body>
        {Native.roadSupported() ? <Body>Road safety, if you turn it on, gets the roads around you from OpenStreetMap's server. That server sees which 5 km square to send and your IP address, never where you are in it.</Body> : null}
        {m.reportsReady ? <Body>The weekly report is the one exception, and only when you ask for it: your phone makes the PDF, the server holds it under a one-time code for at most 30 minutes, and WhatsApp's business service (Meta) sees it. It has no app or site names.</Body> : null}
        <Rule />
        <Pill soft title="Wipe this phone" disabled={m.busy} onPress={() => { close(); m.wipe(); }} />
        {m.account ? <Pill danger title="Delete cloud data and account" disabled={m.busy} onPress={() => { close(); m.deleteAccount(); }} /> : null}
      </Sheet>
    </SkinContext.Provider>
  );
}
/** 4 am, when today began. */
const from4 = () => { const d = new Date(Date.now() - 4 * 3600000); d.setHours(4, 0, 0, 0); return d.getTime(); };
/** A real line in that voice, about the same moment. */
const example = (voice: Voice): string => { const l = nudgeText({ app: "Instagram", minutesHere: 25, hour: 16, minute: 0, voice, eye: true, nudgesToday: voice === "blunt" ? 1 : 0 }); return `“${l.title}. ${l.text}”`; };

/** A form field with its name above it, always in view. */
function Field({ name, ref, ...p }: TextInputProps & { name: string; ref?: Ref<TextInputInstance> }) {
  const s = useSkin();
  return (
    <View style={{ gap: 6 }}><Body bold size={15}>{name}</Body>
      <TextInput ref={ref} accessibilityLabel={name} style={{ minHeight: 56, borderRadius: 18, borderWidth: 2, borderColor: s.dark ? s.text : INK, paddingHorizontal: 18, paddingVertical: 10, fontSize: 17, fontFamily: FONT.body, color: INK, backgroundColor: "#ffffff" }} {...p} /></View>
  );
}
/** The phone and the laptop as two eyes: both open once they're connected. Small then, because there's nothing left to do. */
function Pairing({ m, onManage }: { m: M; onManage: () => void }) {
  const [email, setEmail] = useState(""), [password, setPassword] = useState(""), [words, setWords] = useState(""), pass = useRef<TextInputInstance>(null);
  const last = m.packets.filter((p) => p.device === "laptop").map((p) => p.date).sort().at(-1), quiet = last !== undefined && last < shiftDay(dayKey(m.cloudAt), -1), ready = !!email.trim() && password.length >= 8;
  // Gone once they've done their work, not when signing in failed.
  useEffect(() => { if (m.session) setPassword(""); if (m.account) setWords(""); }, [m.session, m.account]);
  if (m.account && last) return (
    <Row last title={quiet ? "Your laptop has gone quiet" : "Phone and laptop connected"} note={quiet ? `Nothing from it since ${dayName(last, "long")}. Open Mirror there and check you're signed in.` : m.synced ? `Synced ${ago(m.synced)}` : "Not synced yet"} onPress={onManage} front={<Pals size={42} laptop={!quiet} />} />
  );
  return (
    <View style={{ gap: 16 }}>
      <Pals size={104} laptop={false} names />
      {m.account ? <>
        <View><Head size={34}>Now add your laptop</Head><Body style={{ marginTop: 3 }}>Get Mirror for Chrome or Windows from mirror071.vercel.app. Sign in there with this email and your recovery words.</Body></View>
        <Row last title={m.account.session.email} note={m.synced ? `Synced ${ago(m.synced)}` : "Not synced yet"} onPress={onManage} />
      </> : m.made ? <>
        <View><Head size={34}>Keep these six words</Head><Body style={{ marginTop: 3 }}>They open your data on your other devices. Write them down: nobody can reset them, not even us.</Body></View>
        <View style={{ backgroundColor: INK, borderRadius: 26, padding: 20 }}><Text selectable accessibilityLabel={`Recovery words: ${m.made.phrase.replace(/-/g, ", ")}`} style={{ fontFamily: FONT.head, fontSize: 30, lineHeight: 38, color: "#ffd447" }}>{m.made.phrase.replace(/-/g, " ")}</Text></View>
        <Pill title="I've written them down" disabled={m.busy} onPress={() => void m.wordsSaved()} />
      </> : m.session && m.vault ? <>
        <View><Head size={34}>Your recovery words</Head><Body style={{ marginTop: 3 }}>The ones you wrote down when you made the account.</Body></View>
        <Field name="Recovery words" value={words} onChangeText={setWords} autoCapitalize="none" autoCorrect={false} returnKeyType="go" onSubmitEditing={() => { if (words.trim() && !m.busy) void m.unlock(words); }} />
        <Pill title="Connect this phone" disabled={m.busy || !words.trim()} onPress={() => void m.unlock(words)} />
        <Pill soft title="Use another account" disabled={m.busy} onPress={() => { m.otherAccount(); setWords(""); }} />
      </> : <>
        <View><Head size={34}>Connect your laptop</Head><Body style={{ marginTop: 3 }}>Make one account here, then sign in with it in Mirror on your laptop, and both count together. It's optional, and your totals are locked before they leave this phone.</Body></View>
        <Field name="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => pass.current?.focus()} />
        <Field ref={pass} name="Password, 8 characters or more" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
        <Two><Pill flex title="Create account" disabled={m.busy || !ready} onPress={() => void m.signIn(email, password, true)} /><Pill flex soft title="Sign in" disabled={m.busy || !ready} onPress={() => void m.signIn(email, password, false)} /></Two>
      </>}
      <Rule />
    </View>
  );
}
const NOTHING: never[] = [];
const Pals = ({ size, laptop, names }: { size: number; laptop: boolean; names?: boolean }) => <View accessible={!!names} importantForAccessibility={names ? "yes" : "no-hide-descendants"} accessibilityLabel={laptop ? "Phone and laptop connected" : "This phone is counting, your laptop not yet"} style={{ flexDirection: "row", gap: names ? 14 : 5, justifyContent: "center" }}><Pal size={size} open name={names ? "Phone" : ""} /><Pal size={size} open={laptop} name={names ? "Laptop, not yet" : ""} /></View>;
function Pal({ size, open, name }: { size: number; open: boolean; name: string }) {
  const s = useSkin(), lid = skinFor("rest", false);
  return (
    <View style={{ alignItems: "center", gap: 6 }}>
      <View style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: open ? (s.dark ? "#3a2d4c" : "#ffffff") : lid.lid }}>
        {open ? <Iris size={size * 0.78} pieces={NOTHING} upto={144} pupil={size * 0.17} every={size > 80 ? 3 : 6} hairs={size > 80 ? undefined : 5} /> : <Icon name="shut" size={size * 0.72} color={INK} width={1.5} />}
        {open ? <View style={{ position: "absolute", top: size * 0.27, right: size * 0.27, width: size * 0.12, height: size * 0.12, borderRadius: size, backgroundColor: "#ffffff" }} /> : null}
      </View>
      {name ? <Note>{name}</Note> : null}
    </View>
  );
}

/** Everything Mirror may look at, whether it's allowed, and the way to change it. */
function useSees(m: M): { key: boolean; titles?: boolean; title: string; why: string; on: boolean; go: () => void }[] {
  const [camera, setCamera] = useState(false), [notes, setNotes] = useState(true), [battery, setBattery] = useState(true);
  useEffect(() => {
    const look = () => {
      void PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.CAMERA!).then(setCamera).catch(() => {});
      void (Number(Platform.Version) < 33 ? Promise.resolve(true) : PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS!)).then(setNotes).catch(() => {});
      setBattery(Native.batteryFree());
      void m.refresh();
    };
    look();
    const sub = AppState.addEventListener("change", (st) => { if (st === "active") look(); });
    return () => sub.remove();
  }, []);
  // Android lets an app ask for these, but only its settings can take them back, or allow them after two refusals.
  const ask = (p: string, on: boolean, done: (ok: boolean) => void) => void (on ? Linking.openSettings() : PermissionsAndroid.request(p as never).then((r) => (r === "never_ask_again" ? Linking.openSettings() : done(r === "granted")))).catch(() => {});
  return [
    { key: true, title: "Which app is open", why: "To count study and time-wasters. Mirror can't work without it.", on: m.access, go: () => Native.openUsageSettings() },
    { key: true, title: "Show a card over other apps", why: "So a reminder can't be missed. Without it, it's only a notification.", on: m.can.overlay, go: () => Native.openOverlaySettings() },
    { key: true, title: "Send notifications", why: "For reminders when the card can't show, and for praise.", on: notes, go: () => ask(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS!, notes, setNotes) },
    { key: true, title: "Keep running in the background", why: "Some phones stop apps to save battery. Then the reminders stop too.", on: battery, go: () => Native.openBatterySettings() },
    { key: false, titles: true, title: "The video playing on YouTube", why: "Its title tells a lecture from entertainment. Without it, all of YouTube counts as time-wasting. Needs notification access.", on: m.can.media, go: () => Native.openMediaSettings() },
    { key: false, title: "The front camera", why: "For posture and tired eyes, a few seconds at a time. No pictures are kept.", on: camera, go: () => ask(PermissionsAndroid.PERMISSIONS.CAMERA!, camera, setCamera) },
    ...(Native.sleepSupported() ? [{ key: false, title: "Sleep from a watch", why: m.watchSleep ? "From Health Connect, on nights a watch or ring recorded." : "Off: Mirror estimates your sleep from the time you don't touch the phone.", on: m.watchSleep, go: () => void m.setWatchSleep(!m.watchSleep) }] : []),
  ];
}

type App = Awaited<ReturnType<typeof appsToday>>[number];
const KINDS = [["study", "Study"], ["waste", "Time-waster"], ["other", "Neither"], ["auto", "It depends"]] as const;
const kindOf = (a: App) => KINDS.find(([k]) => k === a.kind)?.[1] ?? "News";
/** Today's apps, how each is counted, and buttons to correct it. Corrections stay on this phone. */
export function TeachSheet({ days, open, onClose, skin }: { days: M["days"]; open: boolean; onClose: () => void; skin: Skin }) {
  const [apps, setApps] = useState<App[] | null>(null), [busy, setBusy] = useState(""), [at, setAt] = useState(""), load = () => void appsToday().then(setApps).catch(() => setApps([]));
  useEffect(() => { if (open) load(); }, [open, days]);
  const set = async (a: App, kind: (typeof KINDS)[number][0] | null) => { setBusy(a.pkg); await saveRule(a.pkg, kind); setBusy(""); load(); AccessibilityInfo.announceForAccessibility(kind ? `${a.name} now counts as ${KINDS.find(([k]) => k === kind)![1]}` : `Your choice for ${a.name} is gone`); };
  return (
    <Sheet open={open} onClose={onClose} title={"Study or\ntime-waster?"} skin={skin}>
      <Body>The apps you used today, and how Mirror counts them. Tap one to change it. It remembers your choice, on this phone.</Body>
      {apps === null ? <Note>One moment…</Note> : !apps.length ? <Note>Nothing used for a minute or more yet today.</Note> : <View>{apps.map((a, i) => (
        <View key={a.pkg} style={{ borderBottomWidth: i === apps.length - 1 ? 0 : 1.5, borderColor: skin.line, opacity: busy === a.pkg ? 0.5 : 1 }}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: at === a.pkg }} accessibilityLabel={`${a.name}, ${spoken(a.min)}, counts as ${kindOf(a)}${a.ruled ? ", your choice" : ""}`} accessibilityHint="Change it" onPress={() => setAt(at === a.pkg ? "" : a.pkg)} style={({ pressed }) => ({ minHeight: 64, paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 10, opacity: pressed ? 0.6 : 1 })}>
            <View style={{ flex: 1 }}><Body bold size={17}>{a.name}</Body><Note>{`${kindOf(a)}${a.ruled ? ", your choice" : ""}`}</Note></View><Num size={19}>{hm(a.min)}</Num><Icon name="down" size={20} color={skin.dim} />
          </Pressable>
          {at === a.pkg ? <Chips style={{ paddingBottom: 14 }}>{KINDS.map(([k, name]) => <Chip key={k} radio title={name} on={a.kind === k} disabled={!!busy} onPress={() => void set(a, k)} />)}{a.ruled ? <Chip title="Undo my choice" onPress={() => void set(a, null)} /> : null}</Chips> : null}
        </View>))}</View>}
      <Note>Neither: counts as nothing, like messages, maps and banking.</Note>
      <Note>It depends: visits of 10 minutes or more count as time-wasting, unless you were studying within 5 minutes of them.</Note>
    </Sheet>
  );
}

function LookSheet({ m, open, onClose, skin }: { m: M; open: boolean; onClose: () => void; skin: Skin }) {
  const dim = useDim(), [pinned, setPinned] = useState<boolean | null>(null);
  return (
    <Sheet open={open} onClose={onClose} title="Look" skin={skin}>
      <Head size={22}>Night colours</Head>
      <Chips>{([["night", "In the evening"], ["always", "Always"], ["never", "Never"]] as const).map(([k, name]) => <Chip key={k} radio title={name} on={dim === k} onPress={() => setDim(k)} />)}</Chips>
      <Note>{dim === "night" ? "From 8 pm to 6 am the screen goes dark, so it doesn't keep you awake." : dim === "always" ? "Dark all day." : "Light all day, also late at night."}</Note>
      <Rule />
      <Head size={22}>On your home screen</Head>
      <Body>Today's eye as a widget, so you can see how the day is going without opening Mirror.</Body>
      {pinned === false ? <Note>Your home screen app doesn't let Mirror add it. Hold an empty spot on the home screen, tap Widgets, then Mirror.</Note> : <Pill soft title="Add the widget" onPress={() => setPinned(Native.pinWidget())} />}
      <Rule />
      <Head size={22}>The classic look</Head>
      <Body>The way Mirror looked before. Everything works the same, and you can come back from You at any time.</Body>
      {m.made ? <Note>First write down your recovery words. They are shown only once.</Note> : null}
      <Pill soft title="Use the classic look" disabled={m.busy || !!m.made} onPress={() => setLook("classic")} />
    </Sheet>
  );
}
