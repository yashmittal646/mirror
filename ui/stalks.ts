// The week, as on the phone: each day a little eye on a stalk. The higher it sits, the more time went to time-wasters.
// With a limit, the yellow line is that limit, and lids and colours say the same again: sleepy and green within it, wide open and red past it.
import { skinFor } from "@mirror/shared";
import { hm, spoken } from "./parts.ts";

export interface StalkDay { date: string; waste: number | null; study: number | null; today: boolean }
const NS = "http://www.w3.org/2000/svg";
export const dayName = (date: string, weekday: "short" | "long" = "short"): string => new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", { weekday });
export const dateName = (date: string): string => new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
export function stalks(box: HTMLElement, days: StalkDay[], limit: number | null, pick: string, onPick: (date: string) => void): void {
  const W = box.clientWidth, H = 230, col = W / days.length, r = Math.min(20, col / 2 - 3), floor = H - r - 2, ceil = 38 + r;
  if (!W) return;
  const top = Math.max((limit ?? 0) * 1.15, 30, ...days.map((d) => d.waste ?? 0)), y = (m: number) => floor - (m / top) * (floor - ceil), focused = (document.activeElement as HTMLElement | null)?.dataset.day;
  const root = document.createElementNS(NS, "svg"); root.setAttribute("width", String(W)); root.setAttribute("height", String(H)); root.setAttribute("aria-hidden", "true");
  const eye = (d: StalkDay, i: number): string => {
    const x = col * (i + 0.5), cy = y(d.waste ?? 0), past = limit !== null && (d.waste ?? 0) > limit, s = skinFor(limit === null ? "plain" : past ? "over" : "calm", false), shut = limit === null ? 0.4 : past ? 0.18 : 0.86;
    if (d.waste === null) return `<path d="M${x - r * 0.7} ${H - r * 0.9}q${r * 0.7} ${r * 0.8} ${r * 1.4} 0" fill="none" stroke="#b9a9c9" stroke-width="2.4" stroke-linecap="round"/>`;
    return `<path d="M${x} ${H}V${cy}" stroke="#ff6b4d" stroke-width="${r * 0.75}" stroke-linecap="round"${d.today ? ' opacity=".55"' : ""}/><clipPath id="st${i}"><circle cx="${x}" cy="${cy}" r="${r}"/></clipPath><g clip-path="url(#st${i})"><circle cx="${x}" cy="${cy}" r="${r}" fill="#fff"/><circle cx="${x}" cy="${cy}" r="${r * 0.6}" fill="#2536e8"/><circle cx="${x}" cy="${cy}" r="${r * 0.32}" fill="#0b0712"/><circle cx="${x + r * 0.22}" cy="${cy - r * 0.2}" r="${r * 0.15}" fill="#fff"/><path d="M${x - r - 1} ${cy - r - 2}h${2 * r + 2}V${cy - r + r * shut}Q${x} ${cy - r + r * shut * 0.45} ${x - r - 1} ${cy - r + r * shut}Z" fill="${s.lid}"/></g><circle cx="${x}" cy="${cy}" r="${r}" fill="none" stroke="${s.lid}" stroke-width="2.5"/>`;
  };
  const line = limit === null ? "" : `<path d="M0 ${y(limit)}H${W}" stroke="#17101f" stroke-width="6"/><path d="M0 ${y(limit)}H${W}" stroke="#ffd447" stroke-width="2.5"/>`, at = days.findIndex((d) => d.date === pick);
  // Only numbers and dates of its own making go in here, never words from elsewhere.
  root.innerHTML = `${at < 0 ? "" : `<rect x="${col * at + 1}" width="${col - 2}" height="${H}" rx="14" fill="#33264b"/>`}<path d="M0 ${H - 0.75}H${W}" stroke="#6b5a86" stroke-width="1.5"/>${line}${days.map(eye).join("")}`;
  const names = document.createElement("div"), over: HTMLElement[] = []; names.className = "names";
  for (const [i, d] of days.entries()) {
    const n = document.createElement("span"), b = document.createElement("button");
    n.textContent = d.today ? "Today" : dayName(d.date); n.setAttribute("aria-hidden", "true"); names.append(n);
    if (d.waste !== null) { const v = document.createElement("span"); const t = document.createElement("b"), at = y(d.waste) - r - 21; v.className = "over"; t.textContent = hm(d.waste); if (limit !== null && y(limit) > at - 3 && y(limit) < at + 19) t.className = "on-line"; v.append(t); v.setAttribute("aria-hidden", "true"); v.style.left = `${col * i}px`; v.style.width = `${col}px`; v.style.top = `${at}px`; over.push(v); }
    b.dataset.day = d.date; b.style.left = `${col * i}px`; b.style.width = `${col}px`; b.setAttribute("aria-pressed", String(d.date === pick));
    b.setAttribute("aria-label", `${d.today ? "Today so far" : dayName(d.date, "long")}: ${d.waste === null ? "not measured" : `${spoken(d.waste)} on time-wasters${limit === null ? "" : `, ${d.waste > limit ? "over" : "within"} your limit`}`}${d.study !== null ? `, ${spoken(d.study)} studied` : ""}`);
    b.onclick = () => onPick(d.date);
    names.append(b);
  }
  box.replaceChildren(root, ...over, names);
  if (focused) box.querySelector<HTMLElement>(`[data-day="${focused}"]`)?.focus();
}
