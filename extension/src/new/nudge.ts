// The new look's reminder: what the background knows and the page may not ask for. It goes into the card ready made.
import { allToday, buttonName, dayKey, dayStart, hourPieces, NUDGE_LINES, PIECE_MIN, plainly, skinFor, spec, type Live, type Mood } from "@mirror/shared";
import { irisMarkup, pupilOf } from "../../../ui/iris.ts";
import type { Card } from "../overlay.ts";
import { clock, current, load } from "../store.ts";
import body from "./body.woff2";
import head from "./head.woff2";
import type { EyeCard } from "./overlay.ts";
import { isDark } from "./words.ts";

/** Scrolling and the rest wear the day's own colour: butter, or tomato once you're over the limit. */
const MOOD: Record<string, Mood> = { posture: "calm", eyes: "calm", blinky: "calm", drowsy: "calm", stand: "calm", break: "rest", game: "rest", timeup: "over", limit: "over" };
/** These hang their upper lid: the eye itself looks tired. */
const TIRED = new Set(["eyes", "blinky", "drowsy"]);
/** These come from the camera, and say so: "how does it know?" is the first thing people ask. */
const SEEN = new Set(["posture", ...TIRED]);
const NONE = new Array<number>(24).fill(0), DAY = Array.from({ length: 144 }, () => ({ study: 0, waste: 0, rest: 0, other: 0 }));
export async function eyeCard(kind: string, card: Card, line?: string): Promise<EyeCard> {
  const s = await load(), t = current(s), now = clock(s), key = dayKey(now), d = t.days[key];
  const { limit = 60, dim, lockAfterBreak } = (await chrome.storage.local.get(["limit", "dim", "lockAfterBreak"])) as { limit?: number; dim?: string; lockAfterBreak?: boolean }, { others = [] } = (await chrome.storage.session.get("others")) as { others?: Live[] };
  const mine = d?.wasteMin ?? 0, used = (s.demo ? mine : allToday("browser", others, mine, key, "wasteToday")) / Math.max(1, limit);
  // The day's threads are drawn only where the day is the point: scrolling and the limit. The spiral is for being held right
  // now: these two come because the live number has just reached the threshold, which is saved only after they are shown.
  const scroll = !(kind in MOOD), held = scroll && (t.score >= spec.nudge.threshold || kind === "doom" || kind === "combined"), day = scroll || kind === "limit";
  return {
    ...card, title: plainly(card.title), text: plainly(card.text), buttons: card.buttons?.map((b) => ({ ...b, label: buttonName(b.label) })), closes: lockAfterBreak !== false, ...(NUDGE_LINES.lines.find((l) => l.id === line)?.tone === "friend" ? { lang: "hi-Latn" } : {}), tag: SEEN.has(kind) ? "Mirror's camera check" : "Mirror", head, body, droop: TIRED.has(kind) ? 0.34 : 0, skin: skinFor(MOOD[kind] ?? (used >= 1 ? "over" : "close"), isDark(dim, new Date().getHours())),
    iris: irisMarkup({ size: 300, pieces: day ? hourPieces(d?.hourlyStudy ?? NONE, d?.hourlyWaste ?? NONE) : DAY, upto: day ? Math.min(144, Math.ceil((now - dayStart(now)) / (PIECE_MIN * 60000))) : 144, pupil: pupilOf(150), hairs: 5, pulled: held }),
  };
}
