import { test } from "node:test";
import assert from "node:assert/strict";
import { eyeTour, TOUR_DONE } from "../src/tour.ts";

test("the same six cards on the phone, in Chrome and on Windows, short and in plain words", () => {
  const phone = eyeTour("phone"), browser = eyeTour("browser"), desktop = eyeTour("desktop");
  assert.equal(TOUR_DONE, "Start using Mirror");
  assert.deepEqual(desktop.map((c) => c.title), browser.map((c) => c.title));
  assert.deepEqual(phone.map((c) => c.title), browser.map((c) => c.title));
  assert.equal(phone.length, 6);
  assert.match(phone[1]!.text, /“Close this app” takes you to the home screen\./);
  assert.match(browser[1]!.text, /“Close this tab” does just that\./);
  assert.match(desktop[1]!.text, /“Minimise this window” puts it away\./);
  for (const c of [...phone, ...browser, ...desktop]) {
    // They say "reminder" and "time-waster", never "nudge", "doom" or "hooked", and keeps to short sentences.
    assert.doesNotMatch(c.title + c.text, /nudge|doom|hooked|[{}]| {2}/i);
    for (const s of c.text.split(/(?<=[.?])\s/)) assert.ok(s.split(/\s+/).length <= 24, s);
  }
});
