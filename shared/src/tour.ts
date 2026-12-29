import TOUR from "../tour.json" with { type: "json" };

/** The first-run tour: the same six cards on every device; only the nudge card's "Close" line differs. */
export type TourDevice = "phone" | "browser" | "desktop";
export interface TourCard { title: string; text: string }
export const TOUR_DONE = "Start using Mirror";

export function tourCards(device: TourDevice): TourCard[] {
  return TOUR.cards.map((c) => ({ title: c.title, text: c.text.replace("{close}", TOUR.close[device]) }));
}

/** The new look's own six cards, on the phone and in Chrome (the Windows app keeps the ones above). */
export const eyeTour = (device: "phone" | "browser"): TourCard[] => TOUR.eye.map((c) => ({ title: c.title, text: c[device] }));
