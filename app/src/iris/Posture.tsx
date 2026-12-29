import { useEffect, useRef, useState } from "react";
import { PermissionsAndroid, Text, useWindowDimensions, View } from "react-native";
import Svg, { Circle, Line } from "react-native-svg";
import { dayKey, nearest, pose, reasons, smooth, usable, type Point, type Pose } from "@mirror/shared";
import type { M } from "../state";
import { saveSitting, setAutoCamera } from "../data";
import { lastAuto, type AutoResult } from "../autolook";
import { Native, PostureCamera, type Look } from "../native";
import { Body, Glass, Head, Note, Pill, Rule, Sheet, Toggle } from "./kit";
import { ago, dateName, FONT, GUTTER, MARK, SkinContext, skinFor, type Skin } from "./theme";

type Job = { kind: "base" | "add" | "check"; looks: (Pose | null)[]; need: number };
const BASE_LOOKS = 15, CHECK_LOOKS = 25; // about 6 and 10 seconds

/** One line for Today, the verdict first: what the last check saw, or what's missing. `used`: you've set it up. */
export function usePosture(m: M): { line: string; auto: AutoResult | null; used: boolean } {
  const [auto, setAuto] = useState<AutoResult | null>(null);
  useEffect(() => { const look = () => void lastAuto().then(setAuto); look(); const t = setInterval(look, 30000); return () => clearInterval(t); }, [m.sitting]);
  const on = Native.cameraEvery() > 0, mine = m.sitting.log.at(-1), line = !usable(m.sitting.base) ? "Show Mirror how you sit well, once" : !on || !auto ? (mine ? `${mine.slouch >= 50 ? "Slouching" : "Sitting well"} most of the time, ${ago(mine.at)}` : "Mirror isn't checking by itself")
    : `${!auto.present ? "Nobody in view" : auto.slouching === null ? "Couldn't see your shoulders" : auto.slouching ? "Slouching" : "Sitting well"}, ${ago(auto.at)}`;
  return { line, auto, used: !!m.sitting.base || on };
}

/** The live camera with what Mirror sees drawn on top, and one good posture to compare with. Nothing is recorded. */
export function PostureSheet({ m, open, onClose, skin, auto: last }: { m: M; open: boolean; onClose: () => void; skin: Skin; auto: AutoResult | null }) {
  const { width: W } = useWindowDimensions(), width = W - 2 * GUTTER, [live, setLive] = useState(false), [look, setLook] = useState<Look | null>(null), [error, setError] = useState(""), [left, setLeft] = useState(0), [every, setEvery] = useState(Math.max(0, Native.cameraEvery())), [done, setDone] = useState(false);
  const job = useRef<Job | null>(null), recent = useRef<Pose[]>([]), sitting = m.sitting;
  const turn = async (min: number) => { if (await setAutoCamera(min)) { setEvery(min); void m.refresh(); } else setError("Allow the camera and notifications for Mirror to check by itself."); };
  const base = usable(sitting.base) ? sitting.base : null, check = sitting.log.at(-1), off = () => { job.current = null; setLive(false); setLook(null); };
  const now = look && pose(look.points, look.aspect) ? smooth(recent.current) : null, bases = base ? [base, ...(sitting.more ?? [])] : null, why = now && bases ? reasons(now, nearest(now, bases)) : [];
  // A good posture saved before automatic checks existed: start them once, without asking again. Off stays off.
  useEffect(() => { if (base && Native.cameraEvery() < 0) void turn(1); }, [base !== null]);
  useEffect(() => { if (!open) { off(); setDone(false); } }, [open]);

  const start = async () => {
    setError("");
    if ((await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA!)) !== "granted") return setError("Allow the camera for Mirror in Android settings.");
    setLive(true);
  };
  const run = (kind: Job["kind"]) => { setError(""); setDone(false); job.current = { kind, looks: [], need: kind === "check" ? CHECK_LOOKS : BASE_LOOKS }; setLeft(kind === "check" ? 10 : 6); };
  const seen = (l: Look) => {
    const p = pose(l.points, l.aspect);
    recent.current = p ? [...recent.current, p].slice(-5) : [];
    setLook(l);
    const j = job.current;
    if (!j) return;
    j.looks.push(p);
    setLeft(Math.ceil((j.need - j.looks.length) * 0.4));
    if (j.looks.length < j.need) return;
    job.current = null;
    void saveSitting(j.kind, j.looks).then((s) => {
      m.setSitting(s);
      setDone(j.kind === "check");
      // Your good posture is set once; from then on the phone checks by itself, like the laptop.
      if (j.kind === "base" && Native.cameraEvery() <= 0) { void turn(1); off(); }
    }, (e: Error) => setError(e.message));
  };
  // The preview is mirrored; the points are not.
  const h = Math.min(width * 1.15, look ? width / look.aspect : width * 1.15), scale = look ? Math.max(width, h * look.aspect) : width, tall = look ? scale / look.aspect : h;
  const at = (p: Point | undefined) => (p && (p.visibility ?? 0) > 0.5 ? { x: (1 - p.x) * scale - (scale - width) / 2, y: p.y * tall - (tall - h) / 2 } : null);
  const busy = job.current !== null, colour = why.length ? MARK.waste : MARK.rest;
  const status = !look ? "Opening the camera…" : !now ? (look.people > 1 ? "Only you, please" : "Can't see both ears. Face the phone") : !base ? "Ready. Sit well, then press the button" : why.length ? `Slouching: ${why.join(", ")}` : "Sitting well";
  const steady = useSteady(live ? (busy ? "Hold still" : status) : "");
  /** What your own last check found: at once under the camera, and here the next time you look. */
  const result = check ? <SkinContext.Provider value={skinFor("plain", true)}><Glass>
    <View accessibilityLiveRegion="polite"><Head size={26}>{check.slouch >= 50 ? "Mostly slouching" : "Mostly sitting well"}</Head><Note>{`${check.slouch < 5 ? "You sat well for the whole" : check.slouch >= 95 ? "You slouched for the whole" : `You slouched for about ${Math.round(check.slouch / 10)} of the`} 10 seconds. Checked ${ago(check.at)}.`}</Note></View>
    {check.slouch >= 50 ? <Body>{`${check.lean >= 50 ? "You leaned in for most of it. " : ""}Sit back, shoulders down, head over your shoulders, and hold the phone higher.`}</Body> : null}
    {sitting.log.length > 1 && !live ? <View style={{ gap: 6, borderTopWidth: 1.5, borderColor: "#33264b", paddingTop: 14 }}>
      <Body bold>How much you slouched in your last checks</Body><Note>Lower is better. Red is mostly slouching.</Note>
      <View accessible accessibilityLabel={sitting.log.slice(-7).map((l) => `${dateName(dayKey(l.at))}: ${l.slouch} per cent`).join(", ")} style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, marginTop: 4 }}>{sitting.log.slice(-7).map((l) => <View key={l.at} style={{ flex: 1, alignItems: "center", justifyContent: "flex-end", gap: 4 }}><Text maxFontSizeMultiplier={1.2} style={{ fontFamily: FONT.bold, fontSize: 13, color: "#ffffff" }}>{`${l.slouch}%`}</Text><View style={{ alignSelf: "stretch", height: Math.max(4, l.slouch * 0.7), borderRadius: 6, backgroundColor: l.slouch >= 50 ? MARK.waste : MARK.rest }} /><Text maxFontSizeMultiplier={1.1} numberOfLines={1} style={{ fontFamily: FONT.body, fontSize: 12, lineHeight: 15, color: "#d8c9e6" }}>{dateName(dayKey(l.at))}</Text></View>)}</View>
    </View> : null}
  </Glass></SkinContext.Provider> : null;
  return (
    <Sheet open={open} onClose={onClose} title={busy ? `Hold still, ${left}` : "How are you sitting?"} skin={skin}>
      {live ? <>
        <View style={{ width, height: h, borderRadius: 28, overflow: "hidden", backgroundColor: "#0f0a16" }}>
          <PostureCamera style={{ width, height: h }} onLook={(e) => seen(e.nativeEvent)} onProblem={(e) => { setError(e.nativeEvent.message); off(); }} />
          {look ? <Svg width={width} height={h} style={{ position: "absolute" }} pointerEvents="none">
            {([[7, 8], [11, 12], [7, 11], [8, 12]] as const).map(([a, b]) => { const p = at(look.points[a]), q = at(look.points[b]); return p && q ? <Line key={`${a}${b}`} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={colour} strokeWidth={5} strokeLinecap="round" /> : null; })}
            {[0, 7, 8, 11, 12].map((i) => { const p = at(look.points[i]); return p ? <Circle key={i} cx={p.x} cy={p.y} r={9} fill={colour} /> : null; })}
          </Svg> : null}
        </View>
        {done ? result : null}
        <Head size={24}>{status}</Head><View accessibilityLiveRegion="polite" accessible accessibilityLabel={steady} style={{ position: "absolute", width: 1, height: 1 }} />
        {!base ? <Body>Back against the chair, shoulders loose, head straight above them. Hold the phone the way you usually do. You only do this once.</Body> : null}
        <Pill title={base ? "Check for 10 seconds" : "This is my good posture"} disabled={busy || !now} onPress={() => run(base ? "check" : "base")} />
        {base ? <><Pill soft title="Add another good posture" disabled={busy || !now} onPress={() => run("add")} /><Pill soft title="Set my good posture again" disabled={busy || !now} onPress={() => run("base")} /></> : null}
        <Pill soft title="Close the camera" onPress={off} />
      </> : <>
        {last && every > 0 ? <Body>{`Last look ${ago(last.at)}: ${!last.present ? "nobody in view" : last.slouching === null ? "couldn't see your shoulders" : last.slouching ? "slouching" : "sitting well"}.`}</Body> : null}
        {sitting.base && !base ? <Body bold>Mirror measures posture differently now. Please show it your good posture again.</Body> : null}
        <Body>{base ? (sitting.more?.length ? `It knows ${sitting.more.length + 1} of your good postures and compares each look with the closest one.` : "It knows your good posture and compares every look with it.") : "Sit well once, and Mirror remembers it. From then on it tells you when you slouch."}</Body>
        <Pill title={base ? "Open the camera" : "Show my good posture"} onPress={() => void start()} />
        {result}
      </>}
      {error ? <View accessibilityRole="alert" accessibilityLiveRegion="assertive"><Body bold>{error}</Body></View> : null}
      <Rule />
      <Toggle last title="Check without me asking" note={every && !m.live ? "Waiting: it only looks while reminders are on. You turn them on under You, Reminders." : every ? `About 8 seconds every ${every === 1 ? "minute" : `${every} minutes`} while the screen is on, and 20 seconds every 20 minutes to count blinks. Android's green camera dot shows each time.` : `Off. The camera only opens when you press the button here.${m.live ? "" : " Turning this on turns reminders on too."}`} on={every > 0} onChange={(v) => void turn(v ? 1 : 0)} />
      {every > 0 && !base ? <Note>Until you show Mirror your good posture, it checks only your eyes and face.</Note> : null}
      {every > 0 && Native.cameraPaused() ? <Body bold>The checks start again the next time you open Mirror. Android only lets the camera start from here.</Body> : null}
      <Note>No pictures are saved or sent, only the result. Not medical advice.</Note>
    </Sheet>
  );
}

/** The same words, but only once they've held for two seconds. */
function useSteady(now: string): string {
  const [held, setHeld] = useState(now);
  useEffect(() => { const t = setTimeout(() => setHeld(now), 2000); return () => clearTimeout(t); }, [now]);
  return held;
}
