import { test } from "node:test";
import assert from "node:assert/strict";
import { eyeTour, tourCards, TOUR_DONE } from "../src/tour.ts";

test("the Windows app's six cards", () => {
  assert.deepEqual(tourCards().map((c) => c.title), ["Mirror watches the clock, not you", "A nudge looks like this", "Breaks are yours", "Games and films", "Studying from books?", "Private by design"]);
  assert.equal(TOUR_DONE, "Start using Mirror");
});
test("the close line says what Windows does, and nothing is left unfilled", () => {
  assert.match(tourCards()[1]!.text, /Close: it closes the window \(browsers are minimised\)\./);
  for (const c of tourCards()) assert.doesNotMatch(c.title + c.text, /[{}]/);
});
test("the phone's and Chrome's cards: the same six on the phone and in Chrome, short and in its own words", () => {
  const phone = eyeTour("phone"), browser = eyeTour("browser");
  assert.deepEqual(phone.map((c) => c.title), browser.map((c) => c.title));
  assert.equal(phone.length, 6);
  assert.match(phone[1]!.text, /“Close this app” takes you to the home screen\./);
  assert.match(browser[1]!.text, /“Close this tab” does just that\./);
  for (const c of [...phone, ...browser]) {
    // They say "reminder" and "time-waster", never "nudge", "doom" or "hooked", and keeps to short sentences.
    assert.doesNotMatch(c.title + c.text, /nudge|doom|hooked|[{}]| {2}/i);
    for (const s of c.text.split(/(?<=[.?])\s/)) assert.ok(s.split(/\s+/).length <= 24, s);
  }
});
