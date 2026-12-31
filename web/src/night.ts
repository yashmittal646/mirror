/** A night as a pink bar, against eight hours. */
import { hm, spoken } from "../../ui/parts.ts";
import { dateName, dayName } from "../../ui/stalks.ts";
export interface Night { date: string; sleepMin: number | null }
const FULL = 600; // the bar's top: ten hours
export function nightBars(box: HTMLElement, nights: Night[], pick: string | null, onPick: (date: string) => void): void {
  const focused = box.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.night : null, first = !box.childElementCount;
  box.replaceChildren(...nights.map((n) => {
    const b = document.createElement("button"), v = document.createElement("span"), well = document.createElement("span"), bar = document.createElement(n.sleepMin === null ? "em" : "i"), d = document.createElement("span");
    b.dataset.night = n.date; b.setAttribute("aria-pressed", String(n.date === pick));
    b.setAttribute("aria-label", `${dayName(n.date, "long")}, ${dateName(n.date)}: ${n.sleepMin === null ? "sleep not measured" : `slept ${spoken(n.sleepMin)}`}`);
    v.textContent = n.sleepMin === null ? "" : hm(n.sleepMin); d.textContent = dateName(n.date); well.className = "well";
    if (n.sleepMin === null) bar.textContent = "–"; else bar.style.height = `${Math.min(100, (n.sleepMin / FULL) * 100)}%`;
    well.append(bar); b.append(v, well, d); b.onclick = () => onPick(n.date);
    return b;
  }));
  if (first) box.scrollLeft = box.scrollWidth;
  if (focused) box.querySelector<HTMLElement>(`[data-night="${focused}"]`)?.focus();
}
