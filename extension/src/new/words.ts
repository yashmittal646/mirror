import { appName, spec, type ScoreParts } from "@mirror/shared";

/** A page's name inside a sentence: "GitHub", "reading a PDF", "YouTube, entertainment". */
const inside = (label: string): string => label.replace(/^Studying: /, "").replace(/^(\w+): /, "$1, ").replace(/^Looks like entertainment/, "something that looks like entertainment").replace(/^(A|Reading|Learning|Watching|Searching|Browsing|Messages|Shopping|Music|Random|News on)\b/, (w) => w.charAt(0).toLowerCase() + w.slice(1));
/** The page in front, as the background sorts it now. `host`: its site, when it has one. */
export interface Front { kind: string; label: string; host?: string }
/** A count of minutes as words: "25 minutes", "1 hour", "1h 23m". */
export const spoken = (min: number): string => { const m = Math.round(min), h = Math.floor(m / 60), r = m % 60; return h && r ? `${h}h\u00a0${r}m` : h ? `${h} hour${h > 1 ? "s" : ""}` : `${r} minute${r === 1 ? "" : "s"}`; };
/**
 * What the page in front counts as, in one sentence. `min`: how long this stretch of time-wasters has been. `pulled`: it has
 * you, by Mirror's live 0 to 100. `unknown`: Mirror can't sort the page, so it asks.
 */
export function pageWords(front: Front | null, min: number, score: number | null): { text: string; pulled: boolean; unknown: boolean } {
  const quiet = { pulled: false, unknown: false };
  if (!front || (!front.label && !front.host)) return { text: "Nothing open that counts right now.", ...quiet };
  if (front.kind === "other" && !front.label) return { text: `Mirror doesn't know ${front.host}. What is it for you?`, pulled: false, unknown: true };
  // Your own choice comes as "This site (your rule)", not as a name.
  const ruled = / \(your rule\)$/.test(front.label), name = ruled ? front.host ?? "this channel" : inside(front.label || front.host!), yours = ruled ? ", as you chose" : "";
  if (front.kind === "study") return { text: `Right now: ${name}. Counts as study${yours}.`, ...quiet };
  if (front.kind !== "waste") return { text: `Right now: ${name}. Counts as neither${yours}.`, ...quiet };
  if (score !== null && score >= spec.nudge.threshold && min >= 1) return { text: `You've been on ${ruled ? name : appName(front.label)} for ${spoken(min)}.`, pulled: true, unknown: false };
  return { text: `Right now: ${name}${min >= 1 ? `, ${spoken(min)}` : ""}. Counts as time-wasting${yours}.`, ...quiet };
}
/** Why the live number is what it is. */
export function pullWhy(parts: ScoreParts, min: number): string {
  const why = [parts.content >= 1 ? (min >= 1 ? `${spoken(min)} on a time-waster` : "a time-waster") : "", parts.lateNight >= 1 ? "late at night" : "", parts.switching >= 4 ? "jumping between tabs" : "", parts.slouch >= 1 ? "slouching" : ""].filter(Boolean).join(", ");
  return why ? why.charAt(0).toUpperCase() + why.slice(1) : "Nothing is holding you right now";
}
/** Why a reminder wasn't shown, from the background's own notes, as the end of a sentence. */
const QUIET: Record<string, string> = {
  "another nudge under 2 minutes ago": "another had just come", "another device nudged you just now": "another device had just shown one", "three nudges in the last hour": "three had come within the hour",
  "muted for an hour": "you'd asked for an hour without it", "playing a game": "you were in a game", "on a break": "you were on a break", "Not now, a few minutes ago": "you'd said not now",
};
export const quietWhy = (why: string): string => QUIET[why] ?? why;
/** What stands on Mirror's icon in Chrome's toolbar, four letters at most: what's left of today's limit, or how far over. */
export function iconText(waste: number, limit: number): string {
  const left = Math.round(limit - waste), m = Math.abs(left), t = m < 60 ? `${m}m` : m % 60 && left >= 0 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}` : `${Math.floor(m / 60)}h`;
  return left > 0 ? t : m ? `+${t}` : "0m";
}
/** Dark from 8 pm to 6 am, unless you chose always or never. */
export const isDark = (dim: unknown, hour: number): boolean => dim === "always" || (dim !== "never" && (hour >= 20 || hour < 6));
