// The eye for web pages (the Chrome extension): the day drawn as an iris, between two lids.
// The phone draws the same eye from the same threads (shared/src/iris.ts, app/src/iris/Eye.tsx).
import { dayAngle, irisPaths, type Piece, type Strand } from "@mirror/shared";

const NS = "http://www.w3.org/2000/svg", RIM = "#120b1f", TIP = "#ffd9cc";
const TONES: Record<Strand, [string, string, string]> = {
  study: ["#6f7dff", "#8f9aff", "#b8c0ff"], waste: ["#ff4a26", "#ff6b4d", "#ff9a7c"], rest: ["#4fc98a", "#7fe0a8", "#b9f2d0"], other: ["#8a78a6", "#a08bb5", "#bfaed0"],
};
const HOURS = [[6, "6 am"], [12, "noon"], [18, "6 pm"], [24, "midnight"]] as const;
let ids = 0;
function el(parent: Element | null, tag: string, a: Record<string, string | number> = {}): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v));
  parent?.append(e);
  return e;
}
/** The yellow and black spiral: Mirror's sign that a time-waster has you right now. */
export function spiral(r: number): string {
  let d = "";
  for (let i = 0; i <= 340; i++) { const a = i * 0.1, q = (i / 340) * r; d += `${i ? "L" : "M"}${(Math.cos(a) * q).toFixed(1)} ${(Math.sin(a) * q).toFixed(1)}`; }
  return d;
}

export interface IrisOptions { size: number; pieces: Piece[]; upto: number; pupil: number; /** Write the hours round the rim. */ words?: boolean; every?: number; hairs?: number; /** The spiral instead of the day. */ pulled?: boolean }
/** The iris as SVG text, centred on 0,0: plain text, so the background worker can send it along with a card. */
export function irisMarkup({ size, pieces, upto, pupil, words, every = 1, hairs, pulled }: IrisOptions): string {
  // The hours need 12-pixel letters, so a smaller eye gets a wider rim for them.
  const R = size / 2, id = `ir${++ids}`, letters = Math.max(12, R * 0.078), rim = words ? Math.max(R * 0.1, letters + 3) : R * 0.05, out = R - rim, f = (v: number) => (Math.round(v * 100) / 100).toString(), q = R - rim / 2;
  const s = irisPaths({ pieces, upto, inner: pupil + R * 0.02, outer: out, every, ...(hairs ? { hairs } : {}) });
  const threads = (["other", "rest", "study", "waste"] as const).map((k) => (s[k].under ? `<g${k === "other" ? ' opacity=".5"' : ""}><path d="${s[k].under}" fill="${TONES[k][0]}" opacity=".45"/>${s[k].tones.map((d, i) => (d ? `<path d="${d}" fill="${TONES[k][i]}"/>` : "")).join("")}</g>` : "")).join("");
  const dots = words ? Array.from({ length: 24 }, (_, h) => h).filter((h) => h % 6).map((h) => { const a = dayAngle(h); return `<circle cx="${f(Math.sin(a) * q)}" cy="${f(-Math.cos(a) * q)}" r="${h % 3 ? 1 : 1.8}" fill="#e9d9f2" opacity="${h % 3 ? 0.5 : 0.85}"/>`; }).join("") : "";
  const names = words ? HOURS.map(([h, t]) => { const a = dayAngle(h), deg = (((a * 180) / Math.PI) + 360) % 360, flip = deg > 95 && deg < 265; return `<text transform="translate(${f(Math.sin(a) * q)} ${f(-Math.cos(a) * q)}) rotate(${f(flip ? deg - 180 : deg)})" text-anchor="middle" dy=".34em" font-size="${f(letters)}" font-weight="700" font-family="Schibsted" fill="#e9d9f2">${t}</text>`; }).join("") : "";
  return `<svg xmlns="${NS}" width="${size}" height="${size}" viewBox="${-R} ${-R} ${size} ${size}" aria-hidden="true"><defs><radialGradient id="${id}a" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="${f(out)}"><stop offset="${f(pupil / out)}" stop-color="#352a69"/><stop offset="1" stop-color="#231a4a"/></radialGradient><radialGradient id="${id}b" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="${f(out + 1)}"><stop offset=".84" stop-color="${RIM}" stop-opacity="0"/><stop offset="1" stop-color="${RIM}" stop-opacity=".85"/></radialGradient></defs>`
    + `<circle r="${R}" fill="${RIM}"/><circle r="${f(out)}" fill="url(#${id}a)"/><path d="${s.idle}" fill="#9d92d8" opacity=".42"/>${threads}<path d="${s.ring}" fill="#d6ccf5" opacity=".62"/><circle r="${f(out + 0.5)}" fill="url(#${id}b)"/>${s.tips ? `<path d="${s.tips}" fill="${TIP}"/>` : ""}${dots}${names}`
    + (pulled ? `<clipPath id="${id}c"><circle r="${f(out)}"/></clipPath><circle r="${f(out)}" fill="#ffd447"/><g clip-path="url(#${id}c)"><path class="spin" d="${spiral(out * 1.16)}" fill="none" stroke="#17101f" stroke-width="${f(out * 0.115)}"/></g>` : "") + `<circle r="${f(pupil)}" fill="#0b0712"/></svg>`;
}
export function iris(o: IrisOptions): SVGSVGElement { const t = document.createElement("template"); t.innerHTML = irisMarkup(o); return t.content.firstElementChild as SVGSVGElement; }
/** How wide the black middle is: room for the number, its words and the bar under them. The same share as on the phone. */
export const pupilOf = (R: number): number => Math.round(R * 0.46);

export interface EyeState {
  pieces: Piece[]; upto: number;
  /** How much of the daily limit is used (1 is all of it), for the bar under the number; left out, there's no bar. */
  used?: number;
  value: string; label: string;
  /** A time-waster has you right now: the spiral instead of the day. */
  pulled?: boolean;
  /** 0 wide open to 1 asleep, with this many lashes (on a break, one for every five minutes left). */
  closed?: number; lashes?: number;
}
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * An eye that fills its box: the lids are the box's own colour (--lid, --crease, --text, --white, --shade), so whatever
 * is written above and below sits on them. Call `show` whenever something changed.
 */
export function bigEye(box: HTMLElement, o: { words?: boolean } = {}): { show: (s: EyeState) => void } {
  let last: EyeState | null = null, eye = draw(box, o), size = `${box.clientWidth}x${box.clientHeight}`;
  // Drawn for the size of its box, so again when that changes.
  new ResizeObserver(() => { const now = `${box.clientWidth}x${box.clientHeight}`; if (now === size || !box.clientHeight) return; size = now; box.replaceChildren(); eye = draw(box, o); if (last) eye.show(last, true); }).observe(box);
  addEventListener("pointermove", (e) => { if (!still()) eye.aim(e.clientX, e.clientY); }, { passive: true });
  // It wakes up with two blinks, and then holds still, so nothing keeps moving beside what you're reading.
  if (!still()) for (const t of [2300, 4500]) setTimeout(() => { if (!document.hidden) eye.blink(); }, t);
  return { show: (s) => { eye.show(s, !!last && (last.closed ?? 0) === (s.closed ?? 0)); last = s; } };
}
function draw(box: HTMLElement, { words = true }: { words?: boolean }): { show: (s: EyeState, still?: boolean) => void; aim: (x: number, y: number) => void; blink: () => void } {
  const W = box.clientWidth, H = box.clientHeight, arch = Math.min(74, W * 0.17), R = Math.max(20, Math.min((W - 28) / 2, (H - 30) / 2)), cx = W / 2, cy = 17 + R, pupil = pupilOf(R);
  box.classList.add("bigeye");
  // Spans, so the eye can also be a button.
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = "") => { const e = document.createElement(tag); e.className = cls; return e; };
  const layer = (cls: string) => { const d = make("span", cls); d.setAttribute("aria-hidden", "true"); box.append(d); return d; };
  const ball = layer("ball"), upper = layer("upper"), lower = layer("lower");
  ball.style.cssText = `left:${cx - R}px;top:${cy - R}px;width:${2 * R}px;height:${2 * R}px`;
  const disc = make("span", "disc"), hand = make("span", "hand"), now = make("span", "nowword"), read = make("span", "read"), number = make("b"), name = make("span"), bar = make("i", "left"), red = make("u"), white = make("u");
  now.textContent = "now"; bar.append(red, white); read.append(number, name, bar); ball.append(disc, hand, now, read);
  read.style.width = read.style.height = `${2 * pupil}px`; hand.style.setProperty("--pupil", `${pupil}px`);
  // Asleep, the number is on the shut lid instead.
  const nap = layer("nap"), napNumber = make("b"), napName = make("span"); nap.append(napNumber, napName);
  // Lids: tall pieces whose edges travel to the middle. The upper one does most of the way, as in a real eye.
  const up = (dy: number) => `M-20 ${H + arch + dy}Q${cx} ${H - arch + dy} ${W + 20} ${H + arch + dy}`, u = el(null, "svg", { width: W, height: H + arch + 40 });
  // It starts above its own box, because in a low window the lid travels further than its height.
  u.style.overflow = "visible";
  el(u, "path", { d: `${up(16)}V-80H-20Z`, class: "fill-shade" }); el(u, "path", { d: `${up(0)}V-80H-20Z`, class: "fill-lid" }); el(u, "path", { d: up(1), class: "line-crease", "stroke-width": 7 });
  upper.style.cssText = `top:${-H}px;height:${H + arch + 40}px`; upper.append(u);
  const l = el(null, "svg", { width: W, height: H + arch });
  el(l, "path", { d: `M0 ${H + arch}H${W}V6Q${cx} ${6 + 2 * arch} 0 6Z`, class: "fill-lid" }); el(l, "path", { d: `M-6 5Q${cx} ${6 + 2 * arch} ${W + 6} 5`, class: "line-crease", "stroke-width": 5 });
  const lash = el(l, "g", { class: "lashes" });
  lower.style.cssText = `top:${H - arch - 6}px;height:${H + arch}px`; lower.append(l);
  const travelLow = (H - cy) * 0.34, travelUp = H - travelLow + arch * 0.62;
  const lids = (closed: number) => { upper.style.transform = `translateY(${travelUp * closed}px)`; lower.style.transform = `translateY(${-travelLow * closed}px)`; };
  let shut = 0, key = "";
  lids(1);
  /** `stay`: the lids are already where they should be, so they don't travel. */
  const show = (s: EyeState, stay = false): void => {
    const closed = s.closed ?? 0, k = JSON.stringify([s.pieces.map((p) => [p.study, p.waste]), s.upto, s.pulled]);
    if (k !== key) { key = k; disc.replaceChildren(iris({ size: 2 * R, pieces: s.pieces, upto: s.upto, pupil, words: words && R >= 100 && !s.pulled, pulled: s.pulled })); }
    const angle = dayAngle(4 + (s.upto + 0.4) / 6), at = (pupil + R * 0.84) / 2, off = (Math.abs(Math.cos(angle)) * 28 + Math.abs(Math.sin(angle)) * 16) / 2 + 5;
    hand.style.transform = `rotate(${(angle * 180) / Math.PI}deg)`;
    now.hidden = R < 100 || closed === 1 || s.upto > 134;
    now.style.left = `${R + Math.sin(angle) * at + Math.cos(angle) * off}px`; now.style.top = `${R - Math.cos(angle) * at + Math.sin(angle) * off}px`;
    // A small eye has room for one word: "left" or "over".
    number.textContent = napNumber.textContent = s.value; napName.textContent = s.label; name.textContent = R < 92 ? s.label.split(" ")[0]! : s.label;
    nap.style.height = `${H - travelLow - arch * 0.2}px`;
    number.style.fontSize = `${Math.min(pupil * 0.7, (pupil * 3) / Math.max(3, s.value.length * 0.98))}px`;
    // Red is used, white is left. A little always shows of both until it's all gone.
    const used = Math.max(0, Math.min(1, s.used ?? 0)), share = used >= 0.995 ? 1 : used > 0 ? Math.max(0.06, Math.min(0.94, used)) : 0;
    bar.hidden = s.used === undefined; red.hidden = !share; white.hidden = share === 1; red.style.flexGrow = String(share); white.style.flexGrow = String(1 - share);
    box.classList.toggle("asleep", closed === 1); box.classList.toggle("pulled", !!s.pulled);
    if (closed === 1) {
      const n = Math.max(1, Math.min(24, s.lashes ?? 9));
      lash.replaceChildren(el(null, "path", { d: `M-6 5Q${cx} ${6 + 2 * arch} ${W + 6} 5`, class: "line-text", "stroke-width": 5 }), el(null, "path", { class: "fill-text", d: Array.from({ length: n }, (_, i) => { const t = 0.12 + (0.76 * (i + 0.5)) / n, x = -6 + t * (W + 12), y = 6 + 4 * t * (1 - t) * arch, lean = (t - 0.5) * 36, L = 21 - Math.abs(lean) * 0.25; return `M${x - 2.6} ${y}Q${x + lean * 0.2} ${y + L * 0.6} ${x + lean} ${y + L}Q${x + lean * 0.2 + 5} ${y + L * 0.5} ${x + 2.6} ${y}Z`; }).join("") }));
    }
    shut = closed;
    if (stay) lids(closed); else requestAnimationFrame(() => requestAnimationFrame(() => lids(closed)));
  };
  /** It follows the pointer, a little. */
  const aim = (x: number, y: number) => { const b = ball.getBoundingClientRect(), dx = x - (b.left + b.width / 2), dy = y - (b.top + b.height / 2), far = Math.hypot(dx, dy) || 1, by = Math.min(1, far / b.width) * R * 0.03; ball.style.transform = `translate(${(dx / far) * by}px,${(dy / far) * by}px)`; };
  const blink = () => { if (shut === 1) return; box.classList.add("blink"); lids(1); setTimeout(() => { lids(shut); setTimeout(() => box.classList.remove("blink"), 200); }, 110); };
  return { show, aim, blink };
}
/** A small eye on its own: open (with threads) or asleep. */
export function pal(size: number, open: boolean): SVGSVGElement {
  if (open) { const root = el(null, "svg", { width: size, height: size, viewBox: "-50 -50 100 100", "aria-hidden": "true" }) as SVGSVGElement; el(root, "circle", { r: 49, class: "fill-white" }); const i = iris({ size: 78, pieces: [], upto: 144, pupil: 17, every: 3 }); i.setAttribute("x", "-39"); i.setAttribute("y", "-39"); root.append(i); el(root, "circle", { cx: 17, cy: -17, r: 6.5, fill: "#fff" }); return root; }
  const root = el(null, "svg", { width: size, height: size, viewBox: "-50 -50 100 100", "aria-hidden": "true" }) as SVGSVGElement;
  el(root, "circle", { r: 49, fill: "#ffb0d0" }); el(root, "path", { d: "M-27 -2Q0 22 27 -2M-17 6l-5 10M-6 10.5l-2 11M6 10.5l2 11M17 6l5 10", fill: "none", stroke: "#17101f", "stroke-width": 5, "stroke-linecap": "round" });
  return root;
}
