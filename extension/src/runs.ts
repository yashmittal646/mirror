import { appName, VISIT_GAP_MS } from "@mirror/shared";
/** What you've been doing in one go: the study run, and the stay on the time-waster in front. In this browser session only. */
export interface Runs { study?: { label: string; start: number; last: number }; waste?: { name: string; start: number; last: number } }
/** More than this without a sign of you starts a new run. A minute more than a visit's gap, because Mirror looks only once a minute. */
const GAP_MS = VISIT_GAP_MS + 60000;
export function noteRuns(r: Runs, act: { kind: string; label: string }, now: number): Runs {
  if (act.kind === "study") return { study: { label: act.label, start: r.study && now - r.study.last < GAP_MS ? r.study.start : now, last: now } };
  const study = r.study ? { study: r.study } : {}, name = appName(act.label);
  return act.kind === "waste" ? { ...study, waste: { name, start: stay(r, now, act.label) ? r.waste!.start : now, last: now } } : study;
}
/** Minutes in a row on the last time-waster, 0 once you've left it. With a label: 0 too when that's another one. */
export const stay = (r: Runs | undefined, now: number, label?: string): number => (r?.waste && (label === undefined || r.waste.name === appName(label)) && now - r.waste.last < GAP_MS ? (now - r.waste.start) / 60000 : 0);
