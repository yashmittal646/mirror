// A reminder: what the background knows and the page may not ask for. It goes into the card ready made.
import { allToday, buttonName, dayKey, dayStart, plainly, spec, type Live } from "@mirror/shared";
import { isDark } from "../../../ui/parts.ts";
import { eyeOf } from "../../../ui/remind.ts";
import type { Card, EyeCard } from "../../../ui/reminder.ts";
import { clock, current, load } from "../store.ts";

const NONE = new Array<number>(24).fill(0);
export async function eyeCard(kind: string, card: Card, line?: string): Promise<EyeCard> {
  const s = await load(), t = current(s), now = clock(s), key = dayKey(now), d = t.days[key];
  const { limit = 60, dim, lockAfterBreak } = (await chrome.storage.local.get(["limit", "dim", "lockAfterBreak"])) as { limit?: number; dim?: string; lockAfterBreak?: boolean }, { others = [] } = (await chrome.storage.session.get("others")) as { others?: Live[] };
  const mine = d?.wasteMin ?? 0, used = (s.demo ? mine : allToday("browser", others, mine, key, "wasteToday")) / Math.max(1, limit);
  return {
    ...card, title: plainly(card.title), text: plainly(card.text), buttons: card.buttons?.map((b) => ({ ...b, label: buttonName(b.label) })), closes: lockAfterBreak !== false ? "When the time is up, this tab closes." : "",
    // These two come because the live number has just reached the threshold, which is saved only after they are shown.
    ...eyeOf(kind, { used, study: d?.hourlyStudy ?? NONE, waste: d?.hourlyWaste ?? NONE, since: now - dayStart(now), dark: isDark(dim, new Date().getHours()), held: t.score >= spec.nudge.threshold || kind === "doom" || kind === "combined", line }),
  };
}
