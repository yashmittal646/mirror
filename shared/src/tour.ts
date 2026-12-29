import TOUR from "../tour.json" with { type: "json" };

/** The first-run tour. */
export interface TourCard { title: string; text: string }
export const TOUR_DONE = "Start using Mirror";

/** The six cards of the Windows app. */
export const tourCards = (): TourCard[] => TOUR.cards;

/** The six cards on the phone and in Chrome. */
export const eyeTour = (device: "phone" | "browser"): TourCard[] => TOUR.eye.map((c) => ({ title: c.title, text: c[device] }));
