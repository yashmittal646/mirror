// The first-run tour, in the Windows app.
import { tourCards, TOUR_DONE } from "@mirror/shared";

/** Shows the six cards inside `root` (emptied first). `onEnd` runs once, on Skip, Esc or the last button. */
export function showTour(root: HTMLElement, onEnd: () => void): void {
  const cards = tourCards();
  let i = 0, ended = false;
  const end = (): void => { if (ended) return; ended = true; document.removeEventListener("keydown", key); onEnd(); };
  const go = (n: number): void => { i = Math.max(0, Math.min(cards.length - 1, n)); draw(); };
  const next = (): void => { if (i === cards.length - 1) end(); else go(i + 1); };
  const key = (e: KeyboardEvent): void => {
    if (e.key === "Escape") end();
    else if (e.key === "ArrowRight" || (e.key === "Enter" && !(e.target instanceof HTMLButtonElement))) next();
    else if (e.key === "ArrowLeft") go(i - 1);
  };
  document.addEventListener("keydown", key);
  const el = (tag: string, cls: string, text = ""): HTMLElement => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
  function draw(): void {
    const c = cards[i]!, box = el("div", "tour-card");
    box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Mirror tour");
    const count = el("p", "tour-count", `${i + 1} of ${cards.length}`); count.setAttribute("aria-live", "polite");
    const dots = el("div", "tour-dots"); dots.setAttribute("aria-hidden", "true");
    cards.forEach((_, n) => dots.append(el("i", n === i ? "on" : "")));
    const h = el("h2", "tour-title", c.title);
    const row = el("div", "tour-row"), skip = el("button", "tour-skip", "Skip"), on = el("button", "tour-next", i === cards.length - 1 ? TOUR_DONE : "Next");
    skip.onclick = end; on.onclick = next;
    if (i < cards.length - 1) row.append(skip); row.append(on);
    box.append(count, h);
    if (i === 1) box.append(mini()); // the nudge card, drawn small
    box.append(el("p", "tour-text", c.text), dots, row);
    root.replaceChildren(box);
    on.focus();
  }
  function mini(): HTMLElement {
    const m = el("div", "tour-mini"); m.setAttribute("aria-hidden", "true");
    m.append(el("b", "", "25 minutes on Instagram today"));
    for (const t of ["Close it", "I'm on a break", "This is study"]) m.append(el("span", "", t));
    return m;
  }
  draw();
}
