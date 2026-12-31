// How a reminder looks: which eye, which colours, who is speaking. The same in Chrome and on Windows.
import { hourPieces, NUDGE_LINES, PIECE_MIN, skinFor, type Mood, type Skin } from "@mirror/shared";
import { irisMarkup, pupilOf } from "./iris.ts";
import body from "./body.woff2";
import head from "./head.woff2";

/** Scrolling and the rest wear the day's own colour: butter, or tomato once you're over the limit. */
const MOOD: Record<string, Mood> = { posture: "calm", eyes: "calm", blinky: "calm", drowsy: "calm", stand: "calm", study: "calm", break: "rest", game: "rest", timeup: "over", limit: "over" };
/** These hang their upper lid: the eye itself looks tired. */
const TIRED = new Set(["eyes", "blinky", "drowsy"]);
/** These come from the camera, and say so: "how does it know?" is the first thing people ask. */
const SEEN = new Set(["posture", ...TIRED]);
const DAY = Array.from({ length: 144 }, () => ({ study: 0, waste: 0, rest: 0, other: 0 }));
/** Whether this reminder is about scrolling, rather than about you, a game or a break. */
export const aboutScroll = (kind: string): boolean => !(kind in MOOD);

/** `used`: the share of today's limit. `since`: milliseconds since the day began. `held`: a time-waster has you right now, so the spiral. `line`: which of the nudge lines it says. */
export function eyeOf(kind: string, o: { used: number; study: number[]; waste: number[]; since: number; dark: boolean; held: boolean; line?: string }): { tag: string; head: string; body: string; droop: number; skin: Skin; iris: string; lang?: string } {
  // The day's threads are drawn only where the day is the point: scrolling and the limit.
  const day = aboutScroll(kind) || kind === "limit";
  return {
    ...(NUDGE_LINES.lines.find((l) => l.id === o.line)?.tone === "friend" ? { lang: "hi-Latn" } : {}), tag: SEEN.has(kind) ? "Mirror's camera check" : "Mirror", head, body, droop: TIRED.has(kind) ? 0.34 : 0,
    skin: skinFor(MOOD[kind] ?? (o.used >= 1 ? "over" : "close"), o.dark),
    iris: irisMarkup({ size: 300, pieces: day ? hourPieces(o.study, o.waste) : DAY, upto: day ? Math.min(144, Math.ceil(o.since / (PIECE_MIN * 60000))) : 144, pupil: pupilOf(150), hairs: 5, pulled: o.held && aboutScroll(kind) }),
  };
}
