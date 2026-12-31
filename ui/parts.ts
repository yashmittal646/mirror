// Small pieces every Mirror page shares: Chrome, Windows and the website.
import { tuft } from "@mirror/shared";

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
/** A small eye for a menu: open where you are, shut elsewhere. */
export function menuEye(open: boolean): SVGSVGElement {
  const s = svg(30, 20, "0 0 30 20", open ? "M2 10Q15 -4 28 10Q15 24 2 10Z" : "M3 6Q15 17 27 6M9 11.5l-2.5 4M15 12.5v4.5M21 11.5l2.5 4", open ? { fill: "#fff", stroke: "currentColor", "stroke-width": "2.4", "stroke-linejoin": "round" } : { fill: "none", stroke: "currentColor", "stroke-width": "2.4", "stroke-linecap": "round" });
  if (open) for (const [r, fill] of [[5, "#2536e8"], [2.4, "#0b0712"]] as const) { const c = document.createElementNS(NS, "circle"); c.setAttribute("cx", "15"); c.setAttribute("cy", "10"); c.setAttribute("r", String(r)); c.setAttribute("fill", fill); s.append(c); }
  return s;
}
/** One out of a few, as pills (`.pick` in iris.css). Returns how to show which one is chosen. */
export function choices<T extends string>(id: string, all: readonly (readonly [T, string])[], pick: (v: T) => void): (v: T) => void {
  const inputs = all.map(([v, text]) => { const label = document.createElement("label"), i = document.createElement("input"), name = document.createElement("span"); i.type = "radio"; i.name = id; i.value = v; i.onchange = () => pick(v); name.textContent = text; label.append(i, name); document.getElementById(id)!.append(label); return i; });
  return (v) => { for (const i of inputs) i.checked = i.value === v; };
}
/** 45m or 1h 6m. */
export const hm = (min: number): string => { const m = Math.round(min); return m < 60 ? `${m}m` : m % 60 ? `${Math.floor(m / 60)}h\u00a0${m % 60}m` : `${m / 60}h`; };
export const clock = (t: number): string => { const d = new Date(t), h = d.getHours(); return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`; };
export type Dim = "night" | "always" | "never";
export const DIMS: [Dim, string][] = [["night", "8 pm to 6 am"], ["always", "Always"], ["never", "Never"]];
/** Dark from 8 pm to 6 am, unless you chose always or never. */
export const isDark = (dim: unknown, hour: number): boolean => dim === "always" || (dim !== "never" && (hour >= 20 || hour < 6));
export const dimNow = (): Dim => { let v: string | null = null; try { v = localStorage.getItem("dim"); } catch { /* storage blocked */ } return v === "always" || v === "never" ? v : "night"; };
export function setDim(d: Dim): void { try { localStorage.setItem("dim", d); } catch { /* storage blocked: for this visit only */ } wearDim(d); }
/** Puts the page in its day or night colours. */
export const wearDim = (d: unknown): void => { document.documentElement.toggleAttribute("data-dark", isDark(d, new Date().getHours())); };
/** A count of minutes as words: "25 minutes", "1 hour", "1h 23m". */
export const spoken = (min: number): string => { const m = Math.round(min), h = Math.floor(m / 60), r = m % 60; return h && r ? `${h}h\u00a0${r}m` : h ? `${h} hour${h > 1 ? "s" : ""}` : `${r} minute${r === 1 ? "" : "s"}`; };
/** An hour of the clock: "7 am", "noon". */
export const hourName = (h: number): string => (h === 12 ? "noon" : h === 0 ? "midnight" : `${h % 12} ${h < 12 ? "am" : "pm"}`);
