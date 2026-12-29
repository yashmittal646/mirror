// Opened once on install (and from settings): how to read the eye, then what Mirror does. The tab closes at the end.
import { eyeTour, TOUR_DONE, type Piece } from "@mirror/shared";
import { bigEye, type EyeState } from "../../../ui/iris.ts";
import { $, el } from "../dom.ts";
import { dress } from "./ui.ts";

/** An ordinary day, for showing how the eye works before there's a real one. */
const SAMPLE: Piece[] = Array.from({ length: 144 }, () => ({ study: 0, waste: 0, rest: 0, other: 0 }));
for (const [from, n, kind, min] of [[18, 1, "waste", 9], [28, 3, "study", 10], [32, 5, "study", 10], [39, 4, "study", 10], [44, 1, "waste", 8], [55, 2, "waste", 9], [60, 4, "study", 10], [74, 3, "study", 10], [82, 1, "waste", 9], [94, 2, "waste", 7]] as const) for (let i = 0; i < n; i++) SAMPLE[from + i]![kind] = min;
const eye = (s: Partial<EyeState> = {}): EyeState => ({ pieces: SAMPLE, upto: 106, value: "", label: "", ...s });
const SCENES: [string, EyeState][] = [["calm", eye({ value: "36m", label: "left of 1h 15m", used: 0.52 })], ["close", eye()], ["rest", eye({ closed: 1 })], ["close", eye({ closed: 0.1 })], ["calm", eye({ closed: 0.3 })], ["rest", eye({ closed: 0.62 })]];

dress();
const cards = eyeTour("browser"), face = bigEye($("stage"));
let i = 0;
const end = () => { void chrome.storage.local.set({ tourSeen: true }).finally(() => window.close()); };
const go = (n: number) => { if (n >= cards.length) return end(); i = Math.max(0, n); draw(); };
function draw(): void {
  const c = cards[i]!, [mood, scene] = SCENES[i]!, last = i === cards.length - 1;
  $("tour").dataset.mood = mood; document.body.dataset.mood = mood;
  const skip = el("button", "Skip"); skip.className = "link"; skip.onclick = end;
  $("bars").replaceChildren(...cards.map((_, n) => { const b = el("i", ""); b.classList.toggle("on", n <= i); return b; }), ...(last ? [] : [skip]));
  $("title").textContent = c.title; $("text").textContent = c.text + (last ? " To keep Mirror in view, click the puzzle piece at the top right of Chrome, then the pin next to Mirror." : ""); $("keys").hidden = i > 0; $("mini").hidden = i !== 1; $("next").textContent = last ? TOUR_DONE : "Next";
  face.show(scene);
  $("next").focus({ preventScroll: true });
}
$("next").onclick = () => go(i + 1);
document.addEventListener("keydown", (e) => { if (e.key === "Escape") end(); else if (e.key === "ArrowRight") go(i + 1); else if (e.key === "ArrowLeft") go(i - 1); });
draw();
