// Today as an eye, for the main window and the small one: the same words, colours and numbers as in Chrome.
import { dayStart, headline, hourPieces, moodFor, PIECE_MIN, said, spec } from "@mirror/shared";
import type { EyeState } from "../../ui/iris.ts";
import { clock, dimNow, hm, setDim, spoken, wearDim, type Dim } from "../../ui/parts.ts";
import { pageWords } from "../../ui/words.ts";
import type { State } from "./state.ts";

export interface DayWords { mood: string; word: string; doing: string; eye: EyeState; aria: string; limit: number }
export function dayOf(s: State): DayWords {
  const now = Date.now(), limit = s.settings.limit ?? 60, wasted = s.today.waste, over = wasted >= limit, resting = s.rest.until > 0, left = Math.max(1, Math.ceil((s.rest.until - now) / 60000)), st = s.off.st?.running ? s.off.st : null;
  const p = pageWords(s.away ? null : { kind: s.kind, label: s.doing }, s.here, s.score), pulled = p.pulled && !resting && !s.covered && s.score >= spec.nudge.threshold;
  const doing = resting ? `Until ${clock(s.rest.until)}${s.rest.kept ? "" : ", or 2 minutes after you leave the time-wasters"}. Time-wasters don't count, and no reminders come.`
    : st ? `${hm(st.min)} so far. ${/^Counting/.test(st.words) ? "It pauses while you use an app" : said(st.words)}.`
    : s.away ? "You're away from the computer." : s.covered ? "You're in Chrome. Mirror there is counting." : s.kind === "other" && /^Study window open/.test(s.doing) ? "A study window is open, but nothing has happened in it for a while." : p.text;
  return {
    limit, doing: `${doing}${s.paused && !resting ? " Reminders are paused." : ""}`, mood: resting ? "rest" : moodFor(wasted, limit), word: resting ? "On a break" : st ? "Study timer is on" : headline(wasted, s.today.studyAll, limit, new Date(now).getHours()),
    eye: { pieces: hourPieces(s.band.study, s.band.waste), upto: Math.min(144, Math.ceil((now - dayStart(now)) / (PIECE_MIN * 60000))), ...(resting ? {} : { used: wasted / Math.max(1, limit) }), pulled, closed: resting ? 1 : 0, lashes: Math.ceil(left / 5),
      value: resting ? String(left) : hm(Math.abs(limit - wasted)), label: resting ? (left === 1 ? "minute left" : "minutes left") : over ? "over your limit" : `left of ${hm(limit)}` },
    aria: resting ? `The eye is shut: ${spoken(left)} left of your break` : `${spoken(Math.abs(limit - wasted))} ${over ? "over your limit of" : "left of"} ${spoken(limit)}`,
  };
}
/** Night colours: the setting comes with the state, and the clock moves on while a window stays open. */
export function wearNight(s: State): void { const d = (s.settings.dim ?? "night") as Dim; if (d !== dimNow()) setDim(d); else wearDim(d); }
