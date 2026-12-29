// Small pieces the new look's pages share.
import { tuft } from "@mirror/shared";
import { isDark } from "./words.ts";

const NS = "http://www.w3.org/2000/svg";
const svg = (w: number, h: number, box: string, d: string, attrs: Record<string, string>): SVGSVGElement => {
  const s = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path");
  s.setAttribute("width", String(w)); s.setAttribute("height", String(h)); s.setAttribute("viewBox", box); s.setAttribute("aria-hidden", "true");
  p.setAttribute("d", d); for (const [k, v] of Object.entries(attrs)) p.setAttribute(k, v);
  s.append(p); return s;
};
const ICONS = { close: "M6 6l12 12M18 6L6 18", minus: "M5 12h14", plus: "M12 5v14M5 12h14", right: "M9 5l7 7-7 7", back: "M15 5l-7 7 7 7" };
export const icon = (name: keyof typeof ICONS): SVGSVGElement => { const s = svg(22, 22, "0 0 24 24", ICONS[name], {}); s.classList.add("i"); return s; };
/** A tuft of the eye's threads, for a legend. Time-wasters have a round tip, so colour isn't the only sign. */
function threads(kind: string, h: number): SVGSVGElement {
  const w = Math.round(h * 0.76), { hairs, tip } = tuft(w, h), s = svg(w, h, `0 0 ${w} ${h}`, hairs, { fill: `var(--${kind})` });
  if (kind === "waste") { const t = document.createElementNS(NS, "path"); t.setAttribute("d", tip); t.setAttribute("fill", "#ffd9cc"); s.append(t); }
  return s;
}
/** Fills in the drawings the pages only name: threads beside a total, closing crosses, arrows. */
export function dress(root: ParentNode = document): void {
  for (const e of root.querySelectorAll<HTMLElement>("[data-tuft]")) e.replaceChildren(threads(e.dataset.tuft!, "small" in e.dataset ? 21 : 25));
  for (const e of root.querySelectorAll("[data-close]")) e.replaceChildren(icon("close"));
  for (const e of root.querySelectorAll("[data-go]")) e.replaceChildren(icon("right"));
  // A panel's top edge is the lower lid, dipping in the middle.
  for (const e of root.querySelectorAll(".sheet")) {
    const s = svg(360, 34, "0 0 360 34", "M0 5Q180 58 360 5V35H0Z", { class: "fill-lid" }), line = document.createElementNS(NS, "path");
    line.setAttribute("d", "M-6 3Q180 58 366 3"); line.setAttribute("class", "line-crease"); line.setAttribute("stroke-width", "5"); s.append(line); e.prepend(s);
  }
}
/** One out of a few, as pills (`.pick` in new.css). Returns how to show which one is chosen. */
export function choices<T extends string>(id: string, all: readonly (readonly [T, string])[], pick: (v: T) => void): (v: T) => void {
  const inputs = all.map(([v, text]) => { const label = document.createElement("label"), i = document.createElement("input"), name = document.createElement("span"); i.type = "radio"; i.name = id; i.value = v; i.onchange = () => pick(v); name.textContent = text; label.append(i, name); document.getElementById(id)!.append(label); return i; });
  return (v) => { for (const i of inputs) i.checked = i.value === v; };
}
/** 45m or 1h 6m. */
export const hm = (min: number): string => { const m = Math.round(min); return m < 60 ? `${m}m` : m % 60 ? `${Math.floor(m / 60)}h\u00a0${m % 60}m` : `${m / 60}h`; };
export const clock = (t: number): string => { const d = new Date(t), h = d.getHours(); return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`; };
export type Dim = "night" | "always" | "never";
/** Kept in two places: here so a page knows before it is painted, and in chrome.storage for the background's nudges. */
export const dimNow = (): Dim => { const v = localStorage.getItem("dim"); return v === "always" || v === "never" ? v : "night"; };
export function setDim(d: Dim): void { localStorage.setItem("dim", d); void chrome.storage.local.set({ dim: d }); document.documentElement.toggleAttribute("data-dark", isDark(d, new Date().getHours())); }
