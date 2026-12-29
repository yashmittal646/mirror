import { Native } from "../native";
import { useEffect, useRef, useState } from "react";
import { Animated, Linking, Pressable, Text, useWindowDimensions, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { SchibstedGrotesk_500Medium } from "@expo-google-fonts/schibsted-grotesk/500Medium";
import { SchibstedGrotesk_700Bold } from "@expo-google-fonts/schibsted-grotesk/700Bold";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { useMirror } from "../state";
import Svg, { Circle, Path } from "react-native-svg";
import { Setup, Tour, Welcome } from "./Intro";
import { Eye } from "./Eye";
import { Body, Head, Note, Pill, RoundButton, Trouble } from "./kit";
import { FONT, GUTTER, INK, motion, skinFor, SkinContext, useDark, type Skin } from "./theme";
import { moodNow, NAV, Today } from "./Today";
import { Week } from "./Week";
import { You } from "./You";

export default function Iris() { return <SafeAreaProvider><Mirror /></SafeAreaProvider>; }
type Tab = "today" | "week" | "you";

function Mirror() {
  const [fonts] = useFonts({ AnybodyHead: require("../../assets/fonts/AnybodyHead.ttf"), AnybodyNum: require("../../assets/fonts/AnybodyNum.ttf"), AnybodyWide: require("../../assets/fonts/AnybodyWide.ttf"), SchibstedGrotesk_500Medium, SchibstedGrotesk_700Bold });
  const m = useMirror(), dark = useDark(), inset = useSafeAreaInsets(), [tab, setTab] = useState<Tab>("today");
  // The clock's hand, a break's minutes and colour, "5 min ago" and the new day at 4 am move on while Mirror stays open.
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 30000); return () => clearInterval(t); }, []);
  if (!m.ready || !fonts) return <View style={{ flex: 1, backgroundColor: "#ff4a26" }} />;
  if (m.touring) return <><StatusBar style={dark ? "light" : "dark"} /><Tour dark={dark} onDone={m.endTour} /></>;
  if (!m.inside) return <><StatusBar style={dark ? "light" : "dark"} /><Welcome dark={dark} onPick={(both) => { setTab(both ? "you" : "today"); m.enter(); }} /></>;
  if (!m.setupDone) return <><StatusBar style={dark ? "light" : "dark"} /><Setup dark={dark} onDone={m.finishSetup} limit={m.limit} onLimit={m.setLimit} /></>;
  const skin = skinFor(tab === "today" ? moodNow(m) : "plain", dark);
  return (
    <Trouble.Provider value={m.error}><View style={{ flex: 1, backgroundColor: skin.lid }}>
      <StatusBar style={skin.dark ? "light" : "dark"} />
      {tab === "today" ? (m.access || !m.measured ? <Today m={m} dark={dark} /> : <Shut m={m} dark={dark} />) : tab === "week" ? <Week m={m} dark={dark} /> : <You m={m} dark={dark} />}
      <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: inset.top, backgroundColor: skin.lid }} />
      <Say m={m} dark={dark} />
      <Nav tab={tab} onTab={(t) => { m.clearError(); setTab(t); }} skin={skin} />
    </View></Trouble.Provider>
  );
}
/** What went wrong, or that there's a new version: a strip above the tabs, never in the way of the eye. */
function Say({ m, dark }: { m: ReturnType<typeof useMirror>; dark: boolean }) {
  const [gone, setGone] = useState(""), night = skinFor("close", true);
  useEffect(() => { if (!m.error) setGone(""); }, [m.error]);
  if (m.error && gone !== m.error) return <SkinContext.Provider value={night}><View accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ backgroundColor: dark ? "#342846" : INK, paddingLeft: GUTTER, paddingRight: 8, paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 8 }}><Body bold size={15} style={{ flex: 1 }}>{m.error}</Body><Pressable accessibilityRole="button" accessibilityLabel="Close this message" onPress={() => setGone(m.error)} style={{ minWidth: 56, minHeight: 48, alignItems: "center", justifyContent: "center" }}><Body bold size={15}>OK</Body></Pressable></View></SkinContext.Provider>;
  if (m.update) return <SkinContext.Provider value={night}><View style={{ backgroundColor: dark ? "#342846" : INK, paddingLeft: GUTTER, paddingRight: 14, paddingVertical: 8, flexDirection: "row", alignItems: "center", gap: 8 }}>
    <View style={{ flex: 1 }}><Body bold size={15}>{`Mirror ${m.update.version} is out`}</Body><Note>Download it, then tap Install. Your data stays.</Note></View>
    <Pill title="Download" onPress={() => void Linking.openURL(m.update!.url)} /><RoundButton icon="close" label="Not now" onPress={m.skipUpdate} />
  </View></SkinContext.Provider>;
  return null;
}
const NOTHING: never[] = [];
/** Today without permission to see which app is open: the eye is shut, and one button opens it. */
function Shut({ m, dark }: { m: ReturnType<typeof useMirror>; dark: boolean }) {
  const { width: W, height: H } = useWindowDimensions(), inset = useSafeAreaInsets(), skin = skinFor("rest", dark), h = H - NAV - inset.bottom;
  return (
    <SkinContext.Provider value={skin}><View style={{ flex: 1 }}>
      <Eye width={W} height={h} top={inset.top + 150} bottom={h - 190} skin={skin} pieces={NOTHING} upto={0} closed={1} value="" label="" accessibilityLabel="The eye is shut" />
      <View style={{ position: "absolute", top: inset.top + 10, left: GUTTER, right: GUTTER, gap: 4 }}><Head size={42}>Mirror can't count yet</Head><Body>It needs to see which app is open, to turn that into daily totals. Nobody else can see your apps, not even us.</Body></View>
      <View style={{ position: "absolute", bottom: 18, left: GUTTER, right: GUTTER }}><Pill title="Allow usage access" onPress={() => Native.openUsageSettings()} /></View>
    </View></SkinContext.Provider>
  );
}
function Nav({ tab, onTab, skin }: { tab: Tab; onTab: (t: Tab) => void; skin: Skin }) {
  const inset = useSafeAreaInsets();
  return (
    <View accessibilityRole="tablist" style={{ height: NAV + inset.bottom, paddingBottom: inset.bottom, flexDirection: "row", backgroundColor: skin.lid, borderTopWidth: 1.5, borderColor: skin.line }}>
      {([["today", "Today"], ["week", "Week"], ["you", "You"]] as const).map(([t, name]) => (
        <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: t === tab }} onPress={() => onTab(t)} style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 5 }}>
          <Glyph on={t === tab} color={t === tab ? skin.text : skin.dim} />
          <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: FONT.bold, fontSize: 13, lineHeight: 16, color: t === tab ? skin.text : skin.dim }}>{name}</Text>
        </Pressable>
      ))}
    </View>
  );
}
/** The tab you're on is the open eye; the others sleep. */
function Glyph({ on, color }: { on: boolean; color: string }) {
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => { if (motion.still) v.setValue(on ? 1 : 0); else Animated.spring(v, { toValue: on ? 1 : 0, useNativeDriver: true, stiffness: 240, damping: 17 }).start(); }, [on, v]);
  return (
    <View style={{ width: 38, height: 24, alignItems: "center", justifyContent: "center" }}>
      <Animated.View style={{ position: "absolute", opacity: v.interpolate({ inputRange: [0, 0.4], outputRange: [1, 0], extrapolate: "clamp" }) }}><Svg width={34} height={22} viewBox="0 0 34 22"><Path d="M3 7Q17 20 31 7M9.5 12.4L7.6 16.6M17 14V18.6M24.5 12.4L26.4 16.6" fill="none" stroke={color} strokeWidth={2.6} strokeLinecap="round" /></Svg></Animated.View>
      <Animated.View style={{ opacity: v.interpolate({ inputRange: [0.3, 0.6], outputRange: [0, 1], extrapolate: "clamp" }), transform: [{ scaleY: v.interpolate({ inputRange: [0, 1], outputRange: [0.1, 1] }) }] }}><Svg width={36} height={23} viewBox="0 0 36 23"><Path d="M1 11.5Q18 -8.5 35 11.5Q18 31.5 1 11.5Z" fill={color} /><Circle cx={18} cy={11.5} r={7.8} fill="#2536e8" /><Circle cx={18} cy={11.5} r={3.8} fill="#0b0712" /><Circle cx={20.8} cy={8.8} r={2.1} fill="#ffffff" /></Svg></Animated.View>
    </View>
  );
}
