import { PIECE_MIN, PIECES, type Piece } from "./phone.ts";

/**
 * The day drawn as an iris, for the phone and the extension: a 24-hour dial (noon up, midnight down) where every tuft of
 * threads is ten minutes. Its colour is what those minutes went to, its length how much of the ten was used. Time-wasters
 * also end in a round tip, so the colours can be told apart by people who can't see them, and on a phone gone grey for the night.
 */
export type Strand = "study" | "waste" | "rest" | "other";
const ORDER: Strand[] = ["other", "study", "waste", "rest"];

/** Radians clockwise from the top for an hour of the day (24 is midnight). */
export const dayAngle = (hour: number): number => ((hour - 12) / 24) * 2 * Math.PI;
const SLOT = (2 * Math.PI) / PIECES;
/** The piece under a point, measured from the middle of the iris. */
export const pieceAt = (x: number, y: number): number => Math.floor((((Math.atan2(x, -y) - dayAngle(4)) / SLOT) % PIECES + PIECES) % PIECES);
/** "1:10 pm", when a piece starts. */
export function pieceTime(i: number): string {
  const min = (4 * 60 + i * PIECE_MIN) % 1440, h = Math.floor(min / 60);
  return `${h % 12 || 12}:${String(min % 60).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}
/** "23:00" and "00:54" inside a sentence, as people say them: 11 pm, 12:54 am. A time never breaks across two lines. */
export const said = (text: string): string => text.replace(/\b([01]\d|2[0-3]):([0-5]\d)\b(?![ \u00a0]?[ap]m\b)/g, (_, h: string, m: string) => `${Number(h) % 12 || 12}${m === "00" ? "" : `:${m}`} ${Number(h) < 12 ? "am" : "pm"}`)
  .replace(/(\d) ([ap]m)\b/g, "$1\u00a0$2");

/**
 * Cards, notes and findings are written once, for the Windows app too. These are the phone's and Chrome's words for them: what readers stumbled
 * over ("nudge", "1 h 05 min", why an app is shut, whether a limit locks anything). Kotlin: Iris.kt, held to iris-vectors.json.
 */
const PLAIN: [RegExp, string][] = [
  [/^(?:Taking a break|Doom-scrolling)\?$/, "Still scrolling?"],
  [/^You've been scrolling for a while\.(?: Taking a break\?)?$/, "You've been on this for a while. Close it here, or take a break on purpose."],
  [/^Hunched and scrolling$/, "Time to stretch?"],
  [/^You've been hunched and scrolling\. Quick reset\?$/, "You've been slouching over a feed for a while. Sit back, or stop here?"],
  [/^Daily limit reached$/, "That's your limit for today"],
  [/^Still locked$/, "Still closed"],
  [/^1 day in a row$/, "Within your limit yesterday"],
  [/^Yesterday you stayed within your daily limit\. Keep it going today\.$/, "Keep it going today."],
  [/^Welcome back$/, "While you were away"],
  [/^Welcome back\. You spent (.+) while you were away\.$/, "You spent $1. This would add to it."],
  [/^Studied off-screen today\?$/, "Did you study from books today?"],
  [/^Your off-screen study timer has run (\d+) minutes\. With no answer in 10 minutes it stops at this point\./, "$1 minutes on the study timer so far. If you don't answer in 10 minutes it stops here, and those minutes are kept."],
  [/^Your off-screen study timer stopped at (\d+) minutes, because nobody answered\. Press Still studying to count the time since\./, "The study timer stopped at $1 minutes, because nobody answered. If you studied on, press “Still studying” and the time since counts too."],
  [/^Your off-screen study stopped after a 20-minute pause \((\d+) min counted\)\. Start it again (?:in Mirror|from Mirror's button) when you're back\.$/, "The study timer stopped after a 20-minute pause, with $1 min counted. Start it again in Mirror when you're back."],
  [/ Open Mirror → How are you sitting → Set my good posture again, or press "I'm sitting fine"\.$/, " Open Mirror, then You, then How you're sitting. Or press “I'm sitting fine”."],
  [/^(.+) is closed until (.+)\. Time-wasters count again from now\.$/, "Your break ran out with $1 open, so it's shut until $2. You can turn this off in Mirror, under Reminders."],
  [/^(.+) is locked until (.+)\. Please close it\.$/, "Your break ran out with $1 open. Please close it, and leave it closed until $2. You can turn this off in Mirror, under Reminders."],
  [/^(.+) opens again at (.+)\.$/, "Your break ran out while $1 was open, so it stays shut until $2. You can turn this off in Mirror, under Reminders."],
  [/^(.+) on time-wasters today across your devices: that's (?:over )?your daily limit of (.+)\. Anything more is over it\.$/, "$1 on time-wasters today, on all your devices. Your limit is $2. Nothing is locked: you decide."],
  [/^(.+) on time-wasters today: that's (?:over )?your daily limit of (.+)\. Anything more is over it\.$/, "$1 on time-wasters today. Your limit is $2. Nothing is locked: you decide."],
  [/^How long do you want to play\? .+$/, "How long do you want to play? No reminders until then. When time's up, games stay shut for an hour."],
  [/, or take 5 more minutes to finish up\.$/, ", or take 5 more minutes to finish up. Either way, games then stay shut for an hour."],
  [/\bare locked until\b/g, "stay shut until"],
  [/\bdoom-scrolling\b/g, "long scrolling"],
  [/\bwas associated with\b/g, "was linked with"],
  [/\bThat's an association, not proof\b/g, "That's a link, not proof"],
  [/\bnudge/g, "reminder"],
  [/\bNudge/g, "Reminder"],
  [/\b0 ?h 0?(\d+) ?m(?:in)?\b/g, "$1 min"],
  [/\b(\d+) ?h 00 ?m(?:in)?\b/g, "$1h"],
  [/\b(\d+) ?h 0?(\d+) ?m(?:in)?\b/g, "$1h $2m"],
  [/\b1 min\b/g, "1 minute"],
  [/\b(\d+) min\b/g, "$1 minutes"],
];
/** Buttons the phone and Chrome name more plainly: "This is study" didn't say that it's only about now. */
const BUTTONS: Record<string, string> = { "This is study": "I'm studying", "Not for an hour": "Mute for an hour" };
export const buttonName = (label: string): string => BUTTONS[label] ?? label;
export const plainly = (text: string): string => said(PLAIN.reduce((t, [from, to]) => t.replace(from, to), text));
/** A pattern from the report (insights.ts) in the phone's and Chrome's words: an hour or more in hours, and a share of desk time as minutes in an hour. */
export const pattern = (text: string): string => plainly(text)
  .replace(/the share of your desk time spent slouching was about (\d+) percentage points (lower|higher)/, (_, p: string, way: string) => { const m = Math.max(1, Math.round(Number(p) * 0.6)); return `you slouched about ${m} minute${m === 1 ? "" : "s"} ${way === "higher" ? "more" : "less"} in every hour at the desk`; })
  .replace(/\b(\d+) minutes\b/g, (t, m: string) => { const min = Number(m); return min < 60 ? t : min % 60 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${min / 60}h`; });

/** Real irises are uneven, but the same day must always draw the same eye: chance with a fixed start. */
function chance(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const n = (v: number) => (Math.round(v * 10) / 10).toString();
const at = (r: number, a: number) => `${n(Math.sin(a) * r)} ${n(-Math.cos(a) * r)}`;
/** A round bead, as four curves (Android's copy draws it with the same pen as the threads). */
const bead = (x: number, y: number, r: number) => `M${n(x)} ${n(y - r)}Q${n(x + r)} ${n(y - r)} ${n(x + r)} ${n(y)}Q${n(x + r)} ${n(y + r)} ${n(x)} ${n(y + r)}Q${n(x - r)} ${n(y + r)} ${n(x - r)} ${n(y)}Q${n(x - r)} ${n(y - r)} ${n(x)} ${n(y - r)}Z`;
/** One thread: thin at the root, fullest two thirds of the way out, drawn to a point. `twist` drags its tip round the eye. */
function thread(from: number, to: number, a: number, wide: number, bend: number, twist: number, span: number): string {
  if (!twist) {
    const m = from + (to - from) * 0.68;
    return `M${at(from, a - wide * 0.28)}Q${at(m, a - wide * 0.75 + bend)} ${at(to, a + bend * 0.6)}Q${at(m, a + wide * 0.75 + bend)} ${at(from, a + wide * 0.28)}Z`;
  }
  let out = "", back = "";
  for (let i = 0; i <= 4; i++) {
    const t = i / 4, r = from + (to - from) * t, h = wide * (t < 0.65 ? 0.28 + t * 0.35 : (0.5 * (1 - t)) / 0.35 + 0.02), c = a + twist * Math.pow(Math.max(0, (r - from) / span), 1.25);
    out += `${i ? "L" : "M"}${at(r, c - h)}`;
    back = `L${at(r, c + h)}${back}`;
  }
  return `${out}${back}Z`;
}

export interface Threads { /** One soft shape under each tuft. */ under: string; /** The threads, spread over three shades. */ tones: [string, string, string] }
export type IrisPaths = Record<Strand, Threads> & { /** A round tip on every tuft of time-wasters. */ tips: string; /** Faint threads where the device wasn't used. */ idle: string; /** The short hairs round the pupil. */ ring: string };
/**
 * Paths around 0,0 between two radii. Nothing after `upto` pieces: the rest of the day isn't drawn yet.
 * `every`: pieces per tuft and `hairs`: threads per tuft, for small eyes. `twist`: degrees the tips are dragged round
 * (0 calm, about 90 pulled in).
 */
export function irisPaths({ pieces, upto, inner, outer, every = 1, hairs = 7, twist = 0 }: { pieces: Piece[]; upto: number; inner: number; outer: number; every?: number; hairs?: number; twist?: number }): IrisPaths {
  const kind = (): Threads => ({ under: "", tones: ["", "", ""] }), out: IrisPaths = { study: kind(), waste: kind(), rest: kind(), other: kind(), tips: "", idle: "", ring: "" };
  const span = outer - inner, slot = SLOT * every, turn = (twist * Math.PI) / 180, faint = every > 1 ? 1 : 3;
  for (let i = 0; i < Math.min(upto, PIECES); i += every) {
    const dice = chance(i * 97 + 11), start = dayAngle(4 + i / 6), p = { study: 0, waste: 0, rest: 0, other: 0 };
    for (const x of pieces.slice(i, i + every)) for (const k of ORDER) p[k] += x[k];
    for (let j = 0; j < faint; j++) out.idle += thread(inner, inner + span * (0.6 + dice() * 0.38), start + (slot * (j + dice())) / faint, SLOT * (every > 1 ? 0.35 : 0.09), (dice() - 0.5) * 0.028, turn, span);
    const used = p.study + p.waste + p.rest + p.other;
    if (used < 0.2) continue;
    // Whole when all the minutes were used, and never too short to see.
    const full = Math.max(0.16, Math.min(1, used / (PIECE_MIN * every))), mix: Strand[] = [];
    for (const k of ORDER) if (p[k] > 0) for (let q = Math.max(1, Math.round((hairs * p[k]) / used)); q > 0; q--) mix.push(k);
    const w = slot / mix.length;
    mix.forEach((k, j) => {
      const reach = span * Math.min(1, full * (full > 0.95 ? 0.86 + dice() * 0.14 : 0.92 + dice() * 0.13)), a = start + w * (j + 0.5) + (dice() - 0.5) * w * 0.5;
      out[k].tones[Math.floor(dice() * 2.999)]! += thread(inner, inner + reach, a, w * (1.15 + dice() * 0.6), (dice() - 0.5) * 0.02, turn, span);
      if (mix[j - 1] !== k) {
        const last = mix.lastIndexOf(k), mid = start + w * (j + last + 1) * 0.5;
        out[k].under += thread(inner, inner + span * full * 0.86, mid, w * (last - j + 1) * 1.05, 0, turn, span);
        if (k === "waste") { const r = inner + span * full * 0.94, c = mid + turn * Math.pow((r - inner) / span, 1.25); out.tips += bead(Math.sin(c) * r, -Math.cos(c) * r, Math.min(span * 0.034, slot * r * 0.4)); }
      }
    });
  }
  const dice = chance(7), ring = every > 1 ? 54 : 132;
  for (let i = 0; i < ring; i++) out.ring += thread(inner * 0.96, inner + span * (0.03 + dice() * dice() * 0.17), ((i + dice()) / ring) * 2 * Math.PI, ((2 * Math.PI) / ring) * (0.5 + dice() * 0.5), 0, turn * 0.15, span);
  return out;
}

/** A tuft on its own, root at the bottom: the legend beside a total. `tip`: its round end, for time-wasters. */
export function tuft(w: number, h: number): { hairs: string; tip: string } {
  const dice = chance(w * 9 + h), out = { hairs: "", tip: "" };
  for (let i = 0; i < 9; i++) {
    const t = (i - 4) / 4, a = t * 0.3 + (dice() - 0.5) * 0.05, len = h * (0.8 + dice() * 0.2), x0 = w / 2 + t * w * 0.17, x1 = x0 + Math.sin(a) * len, y1 = h - Math.cos(a) * len, mx = x0 + (x1 - x0) * 0.66, my = h + (y1 - h) * 0.66, k = w / 16;
    out.hairs += `M${n(x0 - 0.5)} ${n(h)}Q${n(mx - k)} ${n(my)} ${n(x1)} ${n(y1)}Q${n(mx + k)} ${n(my)} ${n(x0 + 0.5)} ${n(h)}Z`;
    if (i === 4) out.tip = bead(w / 2, h * 0.17, h * 0.13);
  }
  return out;
}

// ---- Colours: the lids wear how it's going, one colour at a time -----------------------------------------
export type Mood = "calm" | "close" | "over" | "rest" | "plain";
export interface Skin {
  dark: boolean;
  /** The lids (and so the whole page), their crease, and a softer tone for quiet buttons. */
  lid: string; crease: string; soft: string;
  /** Words on the lid, quieter words, and hairlines. */
  text: string; dim: string; line: string;
  /** The white of the eye, and the shade the upper lid drops on it. */
  white: string; shade: string;
}
const INK = "#17101f";
const day = (lid: string, crease: string, soft: string, dim: string, line: string, shade = crease): Skin => ({ dark: false, lid, crease, soft, text: INK, dim, line: `rgba(23,16,31,${line})`, white: "#ffffff", shade });
const DAY: Record<Mood, Skin> = {
  calm: day("#bfeccb", "#86d39d", "#dff6e5", "#3d4a45", ".16"),
  close: day("#ffd447", "#f0a93c", "#ffe68a", "#4a3a1f", ".16"),
  over: day("#ff4a26", "#d63614", "#ff7d61", "#3a1216", ".24", "#ff9c85"),
  rest: day("#ffb0d0", "#f0699f", "#ffd3e5", "#5a2a40", ".16"),
  plain: day("#ffe1ec", "#ffb0d0", "#ffffff", "#5b4352", ".14"),
};
const GLOW: Record<Mood, string> = { calm: "#bfeccb", close: "#ffd447", over: "#ff6b4d", rest: "#ffb0d0", plain: "#ffb0d0" };
/** By day a flat colour with ink on it. At night the lids are ink, with the mood in the words and the crease. */
export const skinFor = (m: Mood, dark: boolean): Skin => (dark ? { dark, lid: INK, crease: GLOW[m], soft: "#342846", text: GLOW[m], dim: "#b9a9c9", line: "rgba(255,176,208,.18)", white: "#2a2036", shade: "#0b0710" } : DAY[m]);
/** How today is going against the limit. */
export const moodFor = (waste: number, limit: number): Mood => (waste >= limit ? "over" : waste >= limit * 0.6 ? "close" : "calm");
/**
 * The same in a few words, on the phone, its widget and Chrome alike. Yellow starts at 60 %, but "close" is said only when
 * little is left: with half an hour to go it wasn't true. `hour`: of the clock, for the morning.
 */
export function headline(waste: number, study: number, limit: number, hour: number): string {
  const used = waste / Math.max(1, limit);
  if (used >= 1) return used >= 1.5 ? "Far past your limit" : "Past your limit";
  if (used >= 0.6) return used >= 0.85 ? "Close to your limit" : "Most of your limit used";
  if (waste < 1) return study >= 30 ? "A clear day so far" : hour >= 4 && hour < 12 ? "Good morning" : "Nothing wasted yet";
  return study >= 30 && study > waste * 2 ? "A good day so far" : "Doing fine";
}
