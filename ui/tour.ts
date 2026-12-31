// How to read the eye, then what Mirror does: six cards, over a sample day. Chrome has it in a tab, Windows over its window.
// The page holds the parts, by id: tour, bars, stage, tour-card, title, text, keys, next.
import { TOUR_DONE, type Piece, type TourCard } from "@mirror/shared";
import { bigEye, type EyeState } from "./iris.ts";

/** An ordinary day, for showing how the eye works before there's a real one. */
const SAMPLE: Piece[] = Array.from({ length: 144 }, () => ({ study: 0, waste: 0, rest: 0, other: 0 }));
for (const [from, n, kind, min] of [[18, 1, "waste", 9], [28, 3, "study", 10], [32, 5, "study", 10], [39, 4, "study", 10], [44, 1, "waste", 8], [55, 2, "waste", 9], [60, 4, "study", 10], [74, 3, "study", 10], [82, 1, "waste", 9], [94, 2, "waste", 7]] as const) for (let i = 0; i < n; i++) SAMPLE[from + i]![kind] = min;
const eye = (s: Partial<EyeState> = {}): EyeState => ({ pieces: SAMPLE, upto: 106, value: "", label: "", ...s });
const SCENES: [string, EyeState][] = [["calm", eye({ value: "36m", label: "left of 1h 15m", used: 0.52 })], ["close", eye()], ["rest", eye({ closed: 1 })], ["close", eye({ closed: 0.1 })], ["calm", eye({ closed: 0.3 })], ["rest", eye({ closed: 0.62 })]];
const $ = (id: string) => document.getElementById(id)!;

/** `wear`: told each card's mood. `onEnd`: skipped, or read to the end. */
export function startTour(cards: TourCard[], onEnd: () => void, wear: (mood: string) => void = () => {}): void {
  $("stage").replaceChildren();
  const face = bigEye($("stage"));
  let i = 0;
  const end = () => { document.removeEventListener("keydown", keys); onEnd(); };
  const go = (n: number) => { if (n >= cards.length) return end(); i = Math.max(0, n); draw(); };
  const keys = (e: KeyboardEvent) => { if (e.key === "Escape") end(); else if (e.key === "ArrowRight") go(i + 1); else if (e.key === "ArrowLeft") go(i - 1); };
  function draw(): void {
    const c = cards[i]!, [mood, scene] = SCENES[i]!, last = i === cards.length - 1, skip = document.createElement("button");
    $("tour").dataset.mood = mood; wear(mood);
    skip.textContent = "Skip"; skip.className = "link"; skip.onclick = end;
    $("bars").replaceChildren(...cards.map((_, n) => { const b = document.createElement("i"); b.classList.toggle("on", n <= i); return b; }), ...(last ? [] : [skip]));
    $("title").textContent = c.title; $("text").textContent = c.text; $("keys").hidden = i > 0; $("tour-card").hidden = i !== 1; $("next").textContent = last ? TOUR_DONE : "Next";
    face.show(scene);
    $("next").focus({ preventScroll: true });
  }
  $("next").onclick = () => go(i + 1);
  document.addEventListener("keydown", keys);
  draw();
}
