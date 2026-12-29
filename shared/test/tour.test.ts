import { test } from "node:test";
import assert from "node:assert/strict";
import { eyeTour, tourCards, TOUR_DONE } from "../src/tour.ts";

test("six cards, same titles on every device", () => {
  for (const d of ["phone", "browser", "desktop"] as const) assert.deepEqual(tourCards(d).map((c) => c.title), ["Mirror watches the clock, not you", "A nudge looks like this", "Breaks are yours", "Games and films", "Studying from books?", "Private by design"]);
  assert.equal(TOUR_DONE, "Start using Mirror");
});
test("the close line fits the device and nothing is left unfilled", () => {
  assert.match(tourCards("phone")[1]!.text, /Close: it sends you to the home screen\./);
  assert.match(tourCards("browser")[1]!.text, /Close: it closes the tab\./);
  assert.match(tourCards("desktop")[1]!.text, /Close: it closes the window \(browsers are minimised\)\./);
  for (const d of ["phone", "browser", "desktop"] as const) for (const c of tourCards(d)) assert.doesNotMatch(c.title + c.text, /[{}]/);
});
test("the new look's cards: the same six on the phone and in Chrome, short and in its own words", () => {
  const phone = eyeTour("phone"), browser = eyeTour("browser");
  assert.deepEqual(phone.map((c) => c.title), browser.map((c) => c.title));
  assert.equal(phone.length, 6);
  assert.match(phone[1]!.text, /“Close this app” takes you to the home screen\./);
  assert.match(browser[1]!.text, /“Close this tab” does just that\./);
  for (const c of [...phone, ...browser]) {
    // The new look says "reminder" and "time-waster", never "nudge", "doom" or "hooked", and keeps to short sentences.
    assert.doesNotMatch(c.title + c.text, /nudge|doom|hooked|[{}]| {2}/i);
    for (const s of c.text.split(/(?<=[.?])\s/)) assert.ok(s.split(/\s+/).length <= 24, s);
  }
});
