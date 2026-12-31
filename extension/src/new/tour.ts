// Opened once on install (and from settings). The tab closes at the end.
import { eyeTour } from "@mirror/shared";
import { dress } from "../../../ui/parts.ts";
import { startTour } from "../../../ui/tour.ts";

dress();
const cards = eyeTour("browser"), last = cards.at(-1)!;
last.text += " To keep Mirror in view, click the puzzle piece at the top right of Chrome, then the pin next to Mirror.";
startTour(cards, () => { void chrome.storage.local.set({ tourSeen: true }).finally(() => window.close()); }, (mood) => { document.body.dataset.mood = mood; });
