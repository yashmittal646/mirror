import { useEffect, useRef, useState } from "react";
import { PermissionsAndroid, useWindowDimensions, View } from "react-native";
import Storage from "expo-sqlite/kv-store";
import { BLINK_SEC, blinkRate, blinkTrend, faceFrame, faceState, type EyeFrame, type FaceFrame, type FaceState, type Point } from "@mirror/shared";
import { recordFace } from "../data";
import { lastAuto, type AutoResult } from "../autolook";
import { PostureCamera, type FaceLook } from "../native";
import { Body, Head, Note, Pill, Rule, Sheet, Toggle } from "./kit";
import { ago, GUTTER, type Skin } from "./theme";

interface Result extends FaceState { blinks: number | null; at: number; trend?: "low" | "high" | null }
/** The last check of your eyes and face, kept on this phone. */
export function useFace() {
  const [result, setResult] = useState<Result | null>(null);
  useEffect(() => { void Storage.getItemAsync("face").then((v) => { if (v) setResult(JSON.parse(v) as Result); }); }, []);
  const line = !result ? "A 20-second check: blinks, tiredness, focus" : `${result.drowsy ? "You looked drowsy" : result.trend === "high" ? "Blinking more than usual" : result.trend === "low" ? "Blinking less than usual" : "You looked awake"}, ${ago(result.at)}`;
  return { result, setResult, line };
}

/** Twenty seconds of the front camera, read as numbers: blinks, drowsiness, focus, restlessness, and expression if allowed. */
export function FaceSheet({ face, open, onClose, skin }: { face: ReturnType<typeof useFace>; open: boolean; onClose: () => void; skin: Skin }) {
  const { width: W } = useWindowDimensions(), width = W - 2 * GUTTER, [live, setLive] = useState(false), [left, setLeft] = useState(BLINK_SEC), [expr, setExpr] = useState(false), [error, setError] = useState(""), [seen, setSeen] = useState(true);
  const eyes = useRef<EyeFrame[]>([]), frames = useRef<(FaceFrame | null)[]>([]), started = useRef(0), r = face.result;
  useEffect(() => { void Storage.getItemAsync("expr").then((v) => setExpr(v === "1")); }, []);
  const [auto, setAuto] = useState<AutoResult | null>(null);
  useEffect(() => { if (open) void lastAuto().then(setAuto); else setLive(false); }, [open]);

  const start = async () => {
    setError("");
    if ((await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA!)) !== "granted") return setError("Allow the camera for Mirror in Android settings.");
    eyes.current = []; frames.current = []; started.current = 0; setLeft(BLINK_SEC); setLive(true);
  };
  const finish = () => {
    setLive(false);
    const state = faceState(frames.current, expr);
    if (!state) return setError("Mirror couldn't see your face for long enough. Hold the phone in front of you, with more light.");
    const blinks = blinkRate(eyes.current);
    // Compared with this phone's own earlier checks, like the laptop. Only these numbers are kept, on this phone.
    void Storage.getItemAsync("blinks").then((v) => {
      const history = [...(JSON.parse(v ?? "[]") as number[]), ...(blinks === null ? [] : [blinks])].slice(-20), next: Result = { ...state, blinks, at: Date.now(), trend: blinks === null ? null : blinkTrend(history) };
      face.setResult(next);
      void Storage.setItemAsync("blinks", JSON.stringify(history));
      void Storage.setItemAsync("face", JSON.stringify(next));
      void recordFace(state, blinks);
    });
  };
  const look = (l: FaceLook) => {
    started.current ||= l.t;
    const one = l.faces === 1 && Object.keys(l.points).length === 6, s = (k: string) => l.shapes[k] ?? 0, lm: Point[] = [];
    for (const [i, p] of Object.entries(l.points)) lm[Number(i)] = p;
    eyes.current.push({ t: l.t, shut: one ? (s("eyeBlinkLeft") + s("eyeBlinkRight")) / 2 : null });
    frames.current.push(one ? faceFrame(l.t, l.shapes, lm, l.aspect) : null);
    setSeen(one);
    const gone = (l.t - started.current) / 1000;
    setLeft(Math.max(0, Math.ceil(BLINK_SEC - gone)));
    if (gone >= BLINK_SEC) finish();
  };
  return (
    <Sheet open={open} onClose={onClose} title={live ? `Look at the phone, ${left}` : r?.drowsy ? "You looked drowsy" : r ? "You looked awake" : "Eyes and face"} skin={skin}>
      {live ? <>
        <View style={{ width, height: width, borderRadius: width / 2, overflow: "hidden", backgroundColor: "#0f0a16" }}><PostureCamera mode="face" style={{ width, height: width }} onFace={(e) => look(e.nativeEvent)} onProblem={(e) => { setError(e.nativeEvent.message); setLive(false); }} /></View>
        <View accessibilityLiveRegion="polite"><Head size={24} style={{ textAlign: "center" }}>{seen ? "Reading your face…" : "Can't see one face clearly"}</Head></View>
        <Pill soft title="Stop" onPress={() => setLive(false)} />
      </> : <>
        {r ? <>
          <Body>{[r.drowsy ? `Your eyes kept closing${r.yawns ? " and you yawned" : ""}. A short break, water or fresh air may help; if it's late, sleep.` : r.trend || r.blinks === null ? "" : "Nothing unusual about your blinking.", r.focus < 0.5 ? "You looked away for much of the check." : r.focus >= 0.8 ? "You kept your face to the screen." : "", r.restless ? "You moved about a lot." : "", r.expression ? `Your expression was ${r.expression}.` : ""].filter(Boolean).join(" ")}</Body>
          {r.trend === "high" ? <Body bold>You're blinking much more than usual: often a sign of tired or irritated eyes. Rest them and look far away for a few minutes. If they are also red, sore or sticky, or this keeps happening, see a doctor.</Body> : null}
          {r.trend === "low" ? <Body bold>You're blinking much less than usual, which dries the eyes. Look away from the screen and blink slowly a few times.</Body> : null}
          {r.tooClose ? <Body>You were very close to the screen. Hold it further away to rest your eyes.</Body> : null}
          <Note>{`${r.blinks === null ? "Blinks couldn't be counted this time." : `${r.blinks} blinks a minute. Most people blink less at a screen, so Mirror compares you with yourself.`} Checked ${ago(r.at)}.`}</Note>
        </> : <Body>Mirror looks for tired eyes, so it can tell you when to rest them. It takes 20 seconds with the front camera: how often you blink, whether you look drowsy, and whether you're facing the screen.</Body>}
        {auto && (auto.blinks !== null || auto.drowsy) ? <Note>{`Mirror's own last look, ${ago(auto.at)}: ${[auto.blinks !== null ? `${Math.round(auto.blinks)} blinks a minute` : "", auto.drowsy ? "you looked drowsy" : ""].filter(Boolean).join(", and ")}.`}</Note> : null}
        <Pill title={r ? "Check again" : "Check my eyes and face"} onPress={() => void start()} />
      </>}
      {error ? <View accessibilityRole="alert" accessibilityLiveRegion="assertive"><Body bold>{error}</Body></View> : null}
      <Rule />
      <Toggle last title="Note my expression" note="Smiling, frowning or neutral. What the face shows, not how you feel." on={expr} onChange={(v) => { setExpr(v); void Storage.setItemAsync("expr", v ? "1" : "0"); }} />
      <Note>No pictures are saved or sent. If you connect an account, only the day's counts are sent, locked so that only you can read them. Not medical advice.</Note>
    </Sheet>
  );
}
