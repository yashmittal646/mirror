import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { AccessibilityInfo, Animated, Modal, Pressable, ScrollView, Text, useWindowDimensions, View, type StyleProp, type TextInstance, type TextStyle, type ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { tuft, type Strand } from "@mirror/shared";
import { FONT, GUTTER, INK, MARK, motion, OUT, SkinContext, useSkin, type Skin } from "./theme";

// ---- Words -----------------------------------------------------------------------------------------------
/** Big words are big already: with large text they grow less than small ones, which may double. */
const grow = (size: number) => (size <= 20 ? 2 : size <= 26 ? 1.6 : 1.25);
export function Head({ children, size = 30, color, style, lines, ref }: { children: ReactNode; size?: number; color?: string; style?: StyleProp<TextStyle>; lines?: number; ref?: Ref<TextInstance> }) {
  const s = useSkin();
  return <Text ref={ref} accessibilityRole="header" numberOfLines={lines} maxFontSizeMultiplier={grow(size)} style={[{ fontFamily: FONT.head, fontSize: size, lineHeight: Math.round(size * 1.04), color: color ?? s.text }, style]}>{children}</Text>;
}
export function Body({ children, bold, color, style, size = 16 }: { children: ReactNode; bold?: boolean; color?: string; style?: StyleProp<TextStyle>; size?: number }) {
  const s = useSkin();
  return <Text style={[{ fontFamily: bold ? FONT.bold : FONT.body, fontSize: size, lineHeight: Math.round(size * 1.42), color: color ?? s.text }, style]}>{children}</Text>;
}
/** Quieter words: explanations, times. */
export function Note({ children, style, color }: { children: ReactNode; style?: StyleProp<TextStyle>; color?: string }) {
  const s = useSkin();
  return <Text style={[{ fontFamily: FONT.body, fontSize: 14, lineHeight: 20, color: color ?? s.dim }, style]}>{children}</Text>;
}
export function Num({ children, size = 30, color, style }: { children: ReactNode; size?: number; color?: string; style?: StyleProp<TextStyle> }) {
  const s = useSkin();
  return <Text maxFontSizeMultiplier={grow(size)} style={[{ fontFamily: FONT.head, fontSize: size, lineHeight: Math.round(size * 1.06), color: color ?? s.text }, style]}>{children}</Text>;
}
/** Widths of columns follow the size of the words in them. */
export const useWide = () => { const { fontScale } = useWindowDimensions(); return (w: number) => Math.round(w * Math.min(2, Math.max(1, fontScale))); };

// ---- Things to press ---------------------------------------------------------------------------------------
/** Two buttons share a line; with large words, or on a very narrow phone, each gets its own. */
const Stacked = createContext(false);
export function Two({ children, gap = 10 }: { children: ReactNode; gap?: number }) {
  const { fontScale, width } = useWindowDimensions(), stacked = fontScale > 1.3 || width < 330;
  return <Stacked.Provider value={stacked}><View style={{ flexDirection: stacked ? "column" : "row", gap }}>{children}</View></Stacked.Provider>;
}
/** A soft press: the button gives a little, like an eyelid. */
function Press({ children, onPress, style, disabled, label, role = "button", selected, checked, hint, flex }: { children: ReactNode; onPress: () => void; style: ViewStyle; disabled?: boolean; label?: string; role?: "button" | "switch" | "radio" | "tab"; selected?: boolean; checked?: boolean; hint?: string; flex?: boolean }) {
  const v = useRef(new Animated.Value(0)).current, stacked = useContext(Stacked);
  const to = (x: number) => { if (!motion.still) Animated.spring(v, { toValue: x, useNativeDriver: true, stiffness: 420, damping: 16, mass: 0.5 }).start(); };
  return (
    <Animated.View style={{ flex: flex && !stacked ? 1 : undefined, opacity: disabled ? 0.45 : 1, transform: [{ scaleX: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.97] }) }, { scaleY: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.9] }) }] }}>
      <Pressable accessibilityRole={role} accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ disabled: !!disabled, ...(selected === undefined ? {} : { selected }), ...(checked === undefined ? {} : { checked }) }} disabled={disabled} onPress={onPress} onPressIn={() => to(1)} onPressOut={() => to(0)} style={style}>{children}</Pressable>
    </Animated.View>
  );
}
/** The main button, and its quiet twin (`soft`). `note`: a second line saying what it's for. */
export function Pill({ title, note, onPress, soft, disabled, flex, danger, icon, label }: { title: string; note?: string; onPress: () => void; soft?: boolean; disabled?: boolean; flex?: boolean; danger?: boolean; icon?: ReactNode; label?: string }) {
  const s = useSkin(), bg = danger ? "#b81f05" : soft ? s.soft : s.text, fg = danger ? "#ffffff" : soft ? s.text : s.dark ? INK : s.lid, { width } = useWindowDimensions();
  return (
    <Press flex={flex} disabled={disabled} onPress={onPress} label={label ?? (note ? `${title}, ${note}` : title)} style={{ minHeight: 58, borderRadius: 29, paddingHorizontal: flex ? 11 : 18, paddingVertical: 8, backgroundColor: bg, flexDirection: "row", gap: 7, alignItems: "center", justifyContent: "center" }}>
      {width < 380 ? null : icon}<View style={{ flexShrink: 1 }}><Text style={{ fontFamily: FONT.bold, fontSize: 17, lineHeight: 22, color: fg, textAlign: note ? "left" : "center" }}>{title}</Text>{note ? <Text style={{ fontFamily: FONT.body, fontSize: 13, lineHeight: 16, color: fg }}>{note}</Text> : null}</View>
    </Press>
  );
}
/** One of a few choices. */
export function Chip({ title, on, onPress, disabled, radio, label }: { title: string; on?: boolean; onPress: () => void; disabled?: boolean; radio?: boolean; label?: string }) {
  const s = useSkin();
  return (
    <Press disabled={disabled} onPress={onPress} label={label ?? title} role={radio ? "radio" : "button"} checked={radio ? !!on : undefined} selected={radio ? undefined : on} style={{ minHeight: 48, minWidth: 52, borderRadius: 24, paddingHorizontal: 16, paddingVertical: 6, alignItems: "center", justifyContent: "center", backgroundColor: on ? s.text : s.soft }}>
      <Text style={{ fontFamily: FONT.bold, fontSize: 15, lineHeight: 20, textAlign: "center", color: on ? (s.dark ? INK : s.lid) : s.text }}>{title}</Text>
    </Press>
  );
}
export const Chips = ({ children, style }: { children: ReactNode; style?: ViewStyle }) => <View style={[{ flexDirection: "row", flexWrap: "wrap", gap: 8 }, style]}>{children}</View>;

const line = (s: Skin, last?: boolean): ViewStyle => ({ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 66, paddingVertical: 13, borderBottomWidth: last ? 0 : 1.5, borderColor: s.line });
/** A setting that's on or off. The whole line is the switch, and the switch is a little eye: open is on, shut is off. */
export function Toggle({ title, note, on, onChange, disabled, last }: { title: string; note?: string; on: boolean; onChange: (v: boolean) => void; disabled?: boolean; last?: boolean }) {
  const s = useSkin(), v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => { if (motion.still) v.setValue(on ? 1 : 0); else Animated.spring(v, { toValue: on ? 1 : 0, useNativeDriver: true, stiffness: 260, damping: 20 }).start(); }, [on, v]);
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={title} accessibilityHint={note} accessibilityState={{ checked: on, disabled: !!disabled }} disabled={disabled} onPress={() => onChange(!on)} style={({ pressed }) => [line(s, last), { opacity: disabled ? 0.45 : pressed ? 0.6 : 1 }]}>
      <View style={{ flex: 1, gap: 1 }}><Body bold size={17}>{title}</Body>{note ? <Note>{note}</Note> : null}</View>
      <View style={{ width: 62, height: 34, borderRadius: 17, overflow: "hidden", backgroundColor: on ? "#ffffff" : s.soft, borderWidth: 2.5, borderColor: s.text, justifyContent: "center" }}>
        <Animated.View style={{ position: "absolute", left: 4, width: 21, height: 21, borderRadius: 11, backgroundColor: "#2536e8", alignItems: "center", justifyContent: "center", opacity: v, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, 28] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }}>
          <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: INK }} /><View style={{ position: "absolute", top: 4, right: 4, width: 5, height: 5, borderRadius: 3, backgroundColor: "#ffffff" }} />
        </Animated.View>
        <Animated.View style={{ position: "absolute", left: 0, right: 0, alignItems: "center", opacity: v.interpolate({ inputRange: [0, 0.5], outputRange: [1, 0], extrapolate: "clamp" }) }}><Svg width={34} height={16} viewBox="0 0 34 16"><Path d="M3 4Q17 17 31 4" fill="none" stroke={s.text} strokeWidth={3} strokeLinecap="round" /></Svg></Animated.View>
      </View>
    </Pressable>
  );
}
/** One of a few answers that need a word of explanation: a line each, with a ring that fills when it's the one. */
export function Option({ title, note, on, onPress, disabled, last }: { title: string; note?: string; on: boolean; onPress: () => void; disabled?: boolean; last?: boolean }) {
  const s = useSkin();
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={title} accessibilityHint={note} accessibilityState={{ checked: on, disabled: !!disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [line(s, last), { opacity: disabled ? 0.45 : pressed ? 0.6 : 1 }]}>
      <View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 2.5, borderColor: s.text, alignItems: "center", justifyContent: "center" }}>{on ? <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: s.text }} /> : null}</View>
      <View style={{ flex: 1, gap: 1 }}><Body bold size={17}>{title}</Body>{note ? <Note>{note}</Note> : null}</View>
    </Pressable>
  );
}

const ICONS = {
  right: "M9 5l7 7-7 7", down: "M5 9l7 7 7-7", close: "M6 6l12 12M18 6L6 18", check: "M5 12.5l4.5 4.5L19 7.5", plus: "M12 5v14M5 12h14", minus: "M5 12h14", play: "M7 4.5v15l12-7.5z", stop: "M6 6h12v12H6z", back: "M9.5 5.5L4 11l5.5 5.5M4.5 11H14a5.5 5.5 0 010 11h-2.5", ask: "M8.2 8.4a4 4 0 117 2.7c-1.3 1.3-3.1 1.7-3.1 3.9M12.1 19.4v.1", shut: "M3 12.5Q12 18.5 21 12.5M6.3 14.4L5.2 16.6M10 15.6L9.5 18M14 15.6L14.5 18M17.7 14.4L18.8 16.6",
};
export function Icon({ name, size = 22, color, width = 2.6, fill }: { name: keyof typeof ICONS; size?: number; color?: string; width?: number; fill?: boolean }) {
  const s = useSkin();
  return <Svg width={size} height={size} viewBox="0 0 24 24"><Path d={ICONS[name]} fill={fill ? color ?? s.text : "none"} stroke={color ?? s.text} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" /></Svg>;
}
/** A round button with only a picture on it. */
export function RoundButton({ icon, label, onPress, disabled, size = 48 }: { icon: keyof typeof ICONS; label: string; onPress: () => void; disabled?: boolean; size?: number }) {
  const s = useSkin();
  return <Press onPress={onPress} disabled={disabled} label={label} style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: s.soft }}><Icon name={icon} size={size > 48 ? 26 : 22} /></Press>;
}

/** The bullet of every legend: a tiny eye in that colour. */
export const Dot = ({ color, size = 16 }: { color: string; size?: number }) => <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: INK, alignItems: "center", justifyContent: "center" }}><View style={{ width: size * 0.62, height: size * 0.62, borderRadius: size, backgroundColor: color }} /></View>;

/** A few threads as they are in the eye; time-wasters have their round tip here too. */
export const Tuft = ({ kind, size = 34 }: { kind: Strand; size?: number }) => { const t = tuft(size * 0.76, size); return <Svg width={size * 0.76} height={size}><Path d={t.hairs} fill={MARK[kind]} />{kind === "waste" ? <Path d={t.tip} fill="#ffd9cc" /> : null}</Svg>; };

// ---- Lines and blocks ----------------------------------------------------------------------------------------
export const Rule = () => <View style={{ height: 1.5, backgroundColor: useSkin().line }} />;
/** A line with something to read. With `onPress` the whole line opens something; without, it's read out in one go. */
export function Row({ title, note, front, onPress, last, value, spoken }: { title: string; note?: string; /** A picture before the words. */ front?: ReactNode; onPress?: () => void; last?: boolean; value?: string; /** The value for a screen reader, when "1h 6m" would be spelled out. */ spoken?: string }) {
  const s = useSkin(), label = [title, spoken ?? value, note].filter(Boolean).join(". ");
  const inside = <>
    {front}<View style={{ flex: 1, gap: 1 }}><Body bold size={17}>{title}</Body>{note ? <Note>{note}</Note> : null}</View>
    {value ? <Num size={20}>{value}</Num> : null}{onPress ? <Icon name="right" size={20} color={s.dim} /> : null}
  </>;
  return onPress ? <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [line(s, last), { opacity: pressed ? 0.6 : 1 }]}>{inside}</Pressable> : <View accessible accessibilityLabel={label} style={line(s, last)}>{inside}</View>;
}
/** Charts sit behind dark glass, like the iris, so their colours never change meaning. */
export function Glass({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const s = useSkin();
  return <View style={[{ backgroundColor: s.dark ? "#241a33" : INK, borderRadius: 30, padding: 20, gap: 14 }, style]}>{children}</View>;
}

/** What went wrong last, "" when nothing. An open sheet covers the strip above the tabs, so it says it itself. */
export const Trouble = createContext("");
/**
 * A panel that comes up from below like the lower eyelid, its edge dipping in the middle. Back, the shade and the
 * button all close it.
 */
export function Sheet({ open, onClose, title, children, skin }: { open: boolean; onClose: () => void; title: string; children: ReactNode; skin?: Skin }) {
  const own = useSkin(), s = skin ?? own, { width: W, height: H } = useWindowDimensions(), inset = useSafeAreaInsets(), [shown, setShown] = useState(open), v = useRef(new Animated.Value(0)).current, head = useRef<TextInstance>(null);
  useEffect(() => {
    if (open) setShown(true);
    if (motion.still) { v.setValue(open ? 1 : 0); if (!open) setShown(false); return; }
    const a = open ? Animated.spring(v, { toValue: 1, useNativeDriver: true, stiffness: 170, damping: 22 }) : Animated.timing(v, { toValue: 0, duration: 200, easing: OUT, useNativeDriver: true });
    a.start(({ finished }) => { if (finished && !open) setShown(false); });
    return () => a.stop();
  }, [open, v]);
  // A screen reader starts at the title, not at the shade behind.
  useEffect(() => { if (!open || !shown) return; const t = setTimeout(() => { if (head.current) AccessibilityInfo.sendAccessibilityEvent?.(head.current as never, "focus"); }, 450); return () => clearTimeout(t); }, [open, shown]);
  // Only what goes wrong while it's open.
  const trouble = useContext(Trouble), [old, setOld] = useState(trouble);
  useEffect(() => { if (!open || !trouble) setOld(trouble); }, [open, trouble]);
  if (!shown) return null;
  const dip = 34;
  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <SkinContext.Provider value={s}>
        <Animated.View accessible={false} importantForAccessibility="no-hide-descendants" style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, backgroundColor: "rgba(15,10,22,.66)", opacity: v }}><Pressable onPress={onClose} style={{ flex: 1 }} /></Animated.View>
        <Animated.View accessibilityViewIsModal style={{ position: "absolute", left: 0, right: 0, bottom: 0, maxHeight: H * 0.88, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [H * 0.88, 0] }) }] }}>
          <View style={{ height: dip + 8 }}><Svg width={W} height={dip * 2 + 4} style={{ position: "absolute" }}><Path d={`M0 6Q${W / 2} ${dip * 2} ${W} 6V${dip * 2 + 4}H0Z`} fill={s.lid} /><Path d={`M-6 4Q${W / 2} ${dip * 2} ${W + 6} 4`} fill="none" stroke={s.crease} strokeWidth={6} /></Svg></View>
          <View style={{ backgroundColor: s.lid, flexShrink: 1 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: GUTTER, paddingTop: 6, paddingBottom: 12 }}><Head ref={head} size={30} style={{ flex: 1 }}>{title}</Head><RoundButton icon="close" label="Close" onPress={onClose} /></View>
            {trouble && trouble !== old ? <View accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ backgroundColor: s.dark ? "#342846" : INK, borderRadius: 18, padding: 14, marginHorizontal: GUTTER, marginBottom: 14 }}><Body bold size={15} color={s.dark ? s.text : s.lid}>{trouble}</Body></View> : null}
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: GUTTER, paddingBottom: Math.max(inset.bottom, 20) + 20, gap: 14 }}>{children}</ScrollView>
          </View>
        </Animated.View>
      </SkinContext.Provider>
    </Modal>
  );
}

/** A share of the biggest one, as a plain bar in the words' colour. */
export function Share({ of, value }: { of: number; value: number }) {
  const s = useSkin();
  return <View style={{ height: 6, borderRadius: 3, backgroundColor: s.line }}><View style={{ height: 6, borderRadius: 3, width: `${Math.max(3, (100 * value) / Math.max(1, of))}%`, backgroundColor: s.text }} /></View>;
}
