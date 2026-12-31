import TOUR from "../tour.json" with { type: "json" };

/** The first-run tour. */
export interface TourCard { title: string; text: string }
export const TOUR_DONE = "Start using Mirror";

/** The six cards: the same titles everywhere, and what each device does in its own words. */
export const eyeTour = (device: "phone" | "browser" | "desktop"): TourCard[] => TOUR.eye.map((c) => ({ title: c.title, text: c[device] }));
