import { memo, useEffect, useMemo, useRef } from "react";
import { Animated, Pressable, Text, View, type GestureResponderEvent } from "react-native";
import Svg, { Circle, Defs, G, Path, RadialGradient, Stop, Text as SvgText } from "react-native-svg";
import { dayAngle, irisPaths, pieceAt, type Piece, type Strand } from "@mirror/shared";
import { FONT, MARK, motion, OUT, type Skin } from "./theme";

const RIM = "#120b1f";
/** Three shades of each colour, so a tuft looks like threads and not like a bar. */
const TONES: Record<Strand, [string, string, string]> = {
  study: ["#6f7dff", "#8f9aff", "#b8c0ff"], waste: ["#ff4a26", "#ff6b4d", "#ff9a7c"], rest: ["#4fc98a", "#7fe0a8", "#b9f2d0"], other: ["#8a78a6", "#a08bb5", "#bfaed0"],
};
/** The round tips of time-wasters: light, so they show without any colour too. */
export const TIP = "#ffd9cc";
const HOURS = [[6, "6 am"], [12, "noon"], [18, "6 pm"], [24, "midnight"]] as const;
const spot = (h: number, r: number) => ({ x: Math.sin(dayAngle(h)) * r, y: -Math.cos(dayAngle(h)) * r });
let ids = 0;

/** The iris: a day drawn as threads (shared/src/iris.ts) on dark glass. `upto`: how many ten-minute pieces have passed. `words`: the hours round its rim. */
export const Iris = memo(function Iris({ size, pieces, upto, pupil, words, every = 1, hairs }: { size: number; pieces: Piece[]; upto: number; pupil: number; words?: boolean; every?: number; hairs?: number }) {
  const R = size / 2, id = useRef(`iris${++ids}`).current, rim = R * (words ? 0.1 : 0.05), out = R - rim;
  const s = useMemo(() => irisPaths({ pieces, upto, inner: pupil + R * 0.02, outer: out, every, ...(hairs ? { hairs } : {}) }), [pieces, upto, pupil, out, every, hairs, R]);
  return (
    <Svg width={size} height={size} viewBox={`${-R} ${-R} ${size} ${size}`}>
      <Defs>
        <RadialGradient id={`${id}a`} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={out}><Stop offset={pupil / out} stopColor="#352a69" /><Stop offset="1" stopColor="#231a4a" /></RadialGradient>
        <RadialGradient id={`${id}b`} gradientUnits="userSpaceOnUse" cx={0} cy={0} r={out + 1}><Stop offset="0.84" stopColor={RIM} stopOpacity={0} /><Stop offset="1" stopColor={RIM} stopOpacity={0.85} /></RadialGradient>
      </Defs>
      <Circle r={R} fill={RIM} />
      <Circle r={out} fill={`url(#${id}a)`} />
      <Path d={s.idle} fill="#9d92d8" opacity={0.42} />
      {(["other", "rest", "study", "waste"] as const).map((k) => (s[k].under ? <G key={k} opacity={k === "other" ? 0.5 : 1}>
        <Path d={s[k].under} fill={TONES[k][0]} opacity={0.45} />{s[k].tones.map((d, i) => (d ? <Path key={i} d={d} fill={TONES[k][i]} /> : null))}
      </G> : null))}
      <Path d={s.ring} fill="#d6ccf5" opacity={0.62} />
      <Circle r={out + 0.5} fill={`url(#${id}b)`} />
      {s.tips ? <Path d={s.tips} fill={TIP} /> : null}
      {words ? Array.from({ length: 24 }, (_, h) => h).filter((h) => h % 6).map((h) => { const c = spot(h, R - rim / 2); return <Circle key={h} cx={c.x} cy={c.y} r={h % 3 ? 1.1 : 2} fill="#e9d9f2" opacity={h % 3 ? 0.5 : 0.85} />; }) : null}
      {words ? HOURS.map(([h, t]) => { const c = spot(h, R - rim / 2), deg = ((((h - 12) / 24) * 360) + 360) % 360, flip = deg > 95 && deg < 265; return <SvgText key={h} transform={`translate(${c.x} ${c.y}) rotate(${flip ? deg - 180 : deg})`} textAnchor="middle" dy={R * 0.025} fontSize={R * 0.078} fontFamily={FONT.bold} fill="#e9d9f2">{t}</SvgText>; }) : null}
      <Circle r={pupil} fill="#0b0712" />
    </Svg>
  );
});
/** How wide the black middle is: room for the number, its words and the bar under them. */
export const pupilOf = (R: number): number => Math.round(R * 0.46);

/** The daily limit as a bar: red is used, white is left. `used`: 1 is all of it. */
export function Left({ used, width, height = 7 }: { used: number; width: number; height?: number }) {
  const u = Math.max(0, Math.min(1, used)), red = u >= 0.995 ? 1 : u > 0 ? Math.max(0.06, Math.min(0.94, u)) : 0, bar = { height, borderRadius: height / 2 };
  return <View style={{ flexDirection: "row", gap: 2, width, height }}>{red ? <View style={{ ...bar, flex: red, backgroundColor: MARK.waste }} /> : null}{red < 1 ? <View style={{ ...bar, flex: 1 - red, backgroundColor: "#ffffff" }} /> : null}</View>;
}

export interface EyeProps {
  width: number; height: number;
  /** Where the lids part: the highest point of the upper edge and the lowest of the lower one, from the top. */
  top: number; bottom: number;
  skin: Skin; pieces: Piece[]; upto: number;
  /** How much of the daily limit is used (1 is all of it), for the bar under the number; left out, there's no bar. */
  used?: number;
  /** 0 wide open, a little when it's late, 1 asleep (on a break). */
  closed?: number;
  /** Asleep: how many lashes. On a break each one is five minutes left. */
  lashes?: number;
  /** The thin fold above the upper lid; off where words need the room. */
  fold?: boolean;
  value: string; label: string; color?: string;
  /** Write "now" beside the clock's hand. */
  now?: boolean;
  /** Touching a strand: its piece of the day. */
  onProbe?: (piece: number) => void;
  probing?: number | null;
  onScrub?: (on: boolean) => void;
  /** The same day as a list: what a screen reader opens, since it can't point at a strand. */
  onList?: () => void;
  accessibilityLabel: string;
}

/** The whole screen is one eye: lids above and below, and the day in the iris. */
export function Eye(p: EyeProps) {
  const { width: W, height: H, top, bottom, skin } = p;
  const R = Math.min((W - 32) / 2, (bottom - top - 34) / 2), cx = W / 2, cy = top + 21 + R, pupil = pupilOf(R), arch = Math.min(74, W * 0.17);
  // Lids: 0 open, 1 shut. Each is a tall piece of lid whose edge travels to the middle.
  const lid = useRef(new Animated.Value(1)).current, look = useRef(new Animated.ValueXY()).current, hand = useRef(new Animated.Value(-120)).current, wake = useRef(new Animated.Value(motion.still ? 1 : 0)).current;
  const rest = p.closed ?? 0, shut = rest === 1, touching = p.probing ?? null;
  useEffect(() => {
    if (motion.still) { lid.setValue(rest); return; }
    Animated.spring(lid, { toValue: rest, useNativeDriver: true, stiffness: 90, damping: 16, mass: 1 }).start();
  }, [lid, rest]);
  useEffect(() => { if (!motion.still) Animated.timing(wake, { toValue: 1, duration: 1100, easing: OUT, useNativeDriver: true }).start(); }, [wake]);
  // It wakes up: a glance, two blinks, and then it holds still, so nothing keeps moving beside what you're reading. Asleep, one breath.
  useEffect(() => {
    if (motion.still) return;
    const glance = (x: number, y: number) => Animated.spring(look, { toValue: { x, y }, useNativeDriver: true, stiffness: 120, damping: 14 }).start();
    if (shut) { const a = Animated.sequence([Animated.timing(look, { toValue: { x: 0, y: 5 }, duration: 2200, useNativeDriver: true }), Animated.timing(look, { toValue: { x: 0, y: 0 }, duration: 2200, useNativeDriver: true })]); a.start(); return () => a.stop(); }
    const blink = () => Animated.sequence([Animated.timing(lid, { toValue: 1, duration: 90, useNativeDriver: true }), Animated.timing(lid, { toValue: rest, duration: 170, easing: OUT, useNativeDriver: true })]).start();
    const all = ([[1500, () => glance(-7, 3)], [2300, blink], [2900, () => glance(6, -4)], [4200, () => glance(0, 0)], [4500, blink]] as const).map(([t, f]) => setTimeout(f, t));
    return () => all.forEach(clearTimeout);
  }, [lid, look, rest, shut]);
  // It looks where you touch.
  useEffect(() => {
    if (motion.still || shut) return;
    const a = touching === null ? 0 : dayAngle(4 + (touching + 0.5) / 6), by = touching === null ? 0 : 6;
    Animated.spring(look, { toValue: { x: Math.sin(a) * by, y: -Math.cos(a) * by }, useNativeDriver: true, stiffness: 160, damping: 16 }).start();
  }, [look, touching, shut]);
  // The glint is the clock's hand: at now, or at the moment you touch.
  const angle = dayAngle(4 + (touching === null ? p.upto + 0.4 : touching + 0.5) / 6), deg = (angle * 180) / Math.PI, last = useRef(-120);
  useEffect(() => {
    let to = deg; while (to - last.current > 180) to -= 360; while (to - last.current < -180) to += 360;
    // The first time it walks the whole way from 4 am.
    const first = last.current === -120; if (first) to = deg; last.current = to;
    if (motion.still) hand.setValue(to); else if (first) Animated.timing(hand, { toValue: to, duration: 1300, easing: OUT, useNativeDriver: true }).start(); else Animated.spring(hand, { toValue: to, useNativeDriver: true, stiffness: 220, damping: 22 }).start();
  }, [deg, hand]);

  const scrubbing = useRef(false), box = useRef({ x: 0, y: 0 });
  const piece = (x: number, y: number) => Math.min(p.upto - 1, pieceAt(x - R, y - R));
  // While scrubbing, the finger may leave the circle: measured from where the iris is on the screen.
  const move = (e: GestureResponderEvent) => { if (scrubbing.current) p.onProbe?.(piece(e.nativeEvent.pageX - box.current.x, e.nativeEvent.pageY - box.current.y)); };
  const end = () => { if (scrubbing.current) { scrubbing.current = false; p.onScrub?.(false); } };

  // Asleep, the lids meet low, as in a real eye: the upper one does the travelling.
  const travelBottom = (bottom - cy) * 0.42, travelTop = bottom - travelBottom - top + arch * 0.6, n = Math.max(1, Math.min(24, p.lashes ?? 9)), glint = Math.max(9, R * 0.085);
  const lashes = Array.from({ length: n }, (_, i) => { const t = 0.12 + (0.76 * (i + 0.5)) / n, x = -6 + t * (W + 12), y = 7 + 4 * t * (1 - t) * (1 + arch), lean = (t - 0.5) * 40, L = 25 - Math.abs(lean) * 0.25; return `M${(x - 3).toFixed(1)} ${y.toFixed(1)}Q${(x + lean * 0.2).toFixed(1)} ${(y + L * 0.6).toFixed(1)} ${(x + lean).toFixed(1)} ${(y + L).toFixed(1)}Q${(x + lean * 0.2 + 6).toFixed(1)} ${(y + L * 0.5).toFixed(1)} ${(x + 3).toFixed(1)} ${y.toFixed(1)}Z`; }).join("");
  const edge = H + top, up = (dy: number, d = 0) => `M-20 ${edge + arch + dy}Q${cx} ${edge - arch + dy - d} ${W + 20} ${edge + arch + dy}`;
  // "now" stands on the empty side of the hand, while there's room for it there.
  const nowW = 28, nowH = 16, r = (pupil + R * 0.9) / 2, off = (Math.abs(Math.cos(angle)) * nowW + Math.abs(Math.sin(angle)) * nowH) / 2 + 5, showNow = !!p.now && touching === null && !shut && R >= 100 && p.upto <= 134;
  const small = Math.max(12, Math.min(16, pupil * 0.2));
  return (
    <View style={{ width: W, height: H, backgroundColor: skin.white, overflow: "hidden" }} onTouchMove={move} onTouchEnd={end} onTouchCancel={end}>
      <Animated.View style={{ position: "absolute", left: cx - R, top: cy - R, width: 2 * R, height: 2 * R, opacity: wake.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }), transform: [{ translateX: look.x }, { translateY: look.y }, { scale: wake.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1] }) }] }}>
        <Iris words={R >= 124} size={2 * R} pieces={p.pieces} upto={p.upto} pupil={pupil} />
        <Animated.View pointerEvents="none" style={{ position: "absolute", width: 2 * R, height: 2 * R, transform: [{ rotate: hand.interpolate({ inputRange: [-3600, 3600], outputRange: ["-3600deg", "3600deg"] }) }] }}>
          <View style={{ position: "absolute", left: R - glint, top: R - pupil - 1.9 * glint, width: 2 * glint, height: 2 * glint, borderRadius: glint, backgroundColor: "#ffffff" }} />
          <View style={{ position: "absolute", left: R - 1, top: R * 0.11, width: 2, height: R * 0.89 - pupil, borderRadius: 1, backgroundColor: "#ffffff", opacity: 0.85 }} />
        </Animated.View>
        {showNow ? <Animated.View pointerEvents="none" style={{ position: "absolute", left: R + Math.sin(angle) * r + Math.cos(angle) * off - nowW / 2, top: R - Math.cos(angle) * r + Math.sin(angle) * off - nowH / 2, width: nowW, height: nowH, alignItems: "center", justifyContent: "center", opacity: wake.interpolate({ inputRange: [0, 0.9, 1], outputRange: [0, 0, 1] }) }}><Text maxFontSizeMultiplier={1} style={{ fontFamily: FONT.bold, fontSize: 13, lineHeight: 16, color: "#ffffff" }}>now</Text></Animated.View> : null}
        <View pointerEvents="none" style={{ position: "absolute", left: R - pupil, top: R - pupil, width: 2 * pupil, height: 2 * pupil, alignItems: "center", justifyContent: "center" }}>
          {p.value ? <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1} style={{ width: pupil * 1.66, textAlign: "center", fontFamily: FONT.num, fontSize: pupil * 0.7, lineHeight: pupil * 0.78, color: p.color ?? "#ffffff", includeFontPadding: false }}>{p.value}</Text> : null}
          {p.label ? <Text numberOfLines={2} maxFontSizeMultiplier={1.1} style={{ maxWidth: pupil * 1.56, fontFamily: FONT.bold, fontSize: small, lineHeight: small * 1.26, textAlign: "center", color: p.color ?? "#ffffff" }}>{p.label.replace(/h (?=\d)/g, "h\u00a0")}</Text> : null}
          {p.used === undefined ? null : <View style={{ marginTop: pupil * 0.1 }}><Left used={p.used} width={pupil * 1.05} height={Math.max(6, pupil * 0.1)} /></View>}
        </View>
        {p.onProbe ? <Pressable accessible accessibilityRole="imagebutton" accessibilityLabel={p.accessibilityLabel} style={{ position: "absolute", width: 2 * R, height: 2 * R, borderRadius: R }}
          accessibilityActions={[{ name: "activate", label: "open your day as a list" }]} onAccessibilityAction={() => p.onList?.()}
          onPress={(e) => { const { locationX: x, locationY: y } = e.nativeEvent; if (Number.isFinite(x) && Number.isFinite(y)) p.onProbe?.(piece(x, y)); else p.onList?.(); }} delayLongPress={180}
          onLongPress={(e) => { const { locationX: x, locationY: y, pageX, pageY } = e.nativeEvent; if (!Number.isFinite(x) || !Number.isFinite(y)) return p.onList?.(); box.current = { x: pageX - x, y: pageY - y }; scrubbing.current = true; p.onScrub?.(true); p.onProbe?.(piece(x, y)); }} /> : <View accessible accessibilityRole="image" accessibilityLabel={p.accessibilityLabel} style={{ position: "absolute", width: 2 * R, height: 2 * R }} />}
      </Animated.View>

      <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, top: -H, width: W, height: edge + arch + 40, transform: [{ translateY: lid.interpolate({ inputRange: [0, 1], outputRange: [0, travelTop] }) }] }}>
        <Svg width={W} height={edge + arch + 40}>
          <Path d={`${up(20)}V0H-20Z`} fill={skin.dark ? "#0b0712" : skin.shade} opacity={skin.dark ? 0.45 : 0.6} />
          <Path d={`${up(0)}V0H-20Z`} fill={skin.lid} />
          <Path d={up(1)} fill="none" stroke={skin.crease} strokeWidth={8} />
          {p.fold === false ? null : <Path d={`M${W * 0.06} ${edge + arch * 0.62 - 26}Q${cx} ${edge - arch * 0.82 - 22} ${W * 0.94} ${edge + arch * 0.62 - 26}`} fill="none" stroke={skin.crease} strokeWidth={3} strokeLinecap="round" opacity={0.8} />}
        </Svg>
      </Animated.View>
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, top: bottom - arch - 8, width: W, height: H + arch, transform: [{ translateY: lid.interpolate({ inputRange: [0, 1], outputRange: [0, -travelBottom] }) }] }}>
        <Svg width={W} height={H + arch}><Path d={`M0 ${H + arch}H${W}V8Q${cx} ${8 + 2 * arch} 0 8Z`} fill={skin.lid} /><Path d={`M-6 6Q${cx} ${8 + 2 * arch} ${W + 6} 6`} fill="none" stroke={skin.crease} strokeWidth={6} /></Svg>
        <Animated.View style={{ position: "absolute", opacity: lid.interpolate({ inputRange: [0.96, 1], outputRange: [0, shut ? 1 : 0], extrapolate: "clamp" }) }}><Svg width={W} height={arch * 2 + 50}><Path d={`M-6 6Q${cx} ${8 + 2 * arch} ${W + 6} 6`} fill="none" stroke={skin.text} strokeWidth={6} /><Path d={lashes} fill={skin.text} /></Svg></Animated.View>
      </Animated.View>
    </View>
  );
}
