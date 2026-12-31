import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { skinFor, spec, type Mood } from "@mirror/shared";
import { iconText, pageWords, pullWhy, quietWhy } from "../../ui/words.ts";
import { isDark } from "../../ui/parts.ts";

const parts = { content: 0, switching: 0, duration: 0, lateNight: 0, slouch: 0 };
test("every reason the background notes for a quiet spell has plain words", () => {
  const src = readFileSync(new URL("../src/background.ts", import.meta.url), "utf8"), noted = [...src.matchAll(/held\((?:kind|"\w+"), "([^"]+)"\)/g)].map((m) => m[1]!);
  assert.ok(noted.length >= 8);
  for (const why of noted) assert.ok(!/nudge|muted/.test(quietWhy(why)), why);
  assert.equal(quietWhy("on a break"), "you were on a break");
});
test("the page in front, in one sentence", () => {
  const says = (...a: Parameters<typeof pageWords>) => pageWords(...a).text;
  assert.equal(says({ kind: "study", label: "A lecture on YouTube" }, 0, 7), "Right now: a lecture on YouTube. Counts as study.");
  assert.equal(says({ kind: "study", label: "Studying: GitHub" }, 0, 7), "Right now: GitHub. Counts as study.");
  assert.equal(says({ kind: "waste", label: "YouTube: entertainment" }, 3, 7), "Right now: YouTube, entertainment, 3 minutes. Counts as time-wasting.");
  assert.equal(says({ kind: "news", label: "News" }, 0, 7), "Right now: News. Counts as neither.");
  assert.equal(says({ kind: "waste", label: "Instagram" }, 0, 7), "Right now: Instagram. Counts as time-wasting.");
  assert.equal(says({ kind: "waste", label: "Instagram" }, 9, 42), "Right now: Instagram, 9 minutes. Counts as time-wasting.");
  assert.equal(says({ kind: "other", label: "WhatsApp" }, 0, 3), "Right now: WhatsApp. Counts as neither.");
  // Your own choice carries no name (activity.ts, ruled): the site's address is one, a channel has none.
  assert.equal(says({ kind: "study", label: "This site (your rule)", host: "example.com" }, 0, 3), "Right now: example.com. Counts as study, as you chose.");
  assert.equal(says({ kind: "waste", label: "This site (your rule)", host: "example.com" }, 25, 90), "You've been on example.com for 25 minutes.");
  assert.equal(says({ kind: "waste", label: "This channel (your rule)" }, 9, 42), "Right now: this channel, 9 minutes. Counts as time-wasting, as you chose.");
  assert.deepEqual(pageWords({ kind: "other", label: "", host: "example.com" }, 0, 3), { text: "Mirror doesn't know example.com. What is it for you?", pulled: false, unknown: true });
  // Nothing known about what's open (a new tab, Chrome's own pages): never "undefined", and no question.
  assert.deepEqual(pageWords(null, 0, null), { text: "Nothing open that counts right now.", pulled: false, unknown: false });
  assert.deepEqual(pageWords({ kind: "other", label: "" }, 0, null), { text: "Nothing open that counts right now.", pulled: false, unknown: false });
});
test("only a time-waster in front can have you, and never by a name that isn't one", () => {
  const { nudge } = spec;
  assert.deepEqual(pageWords({ kind: "waste", label: "Instagram" }, 25, nudge.threshold), { text: "You've been on Instagram for 25 minutes.", pulled: true, unknown: false });
  assert.equal(pageWords({ kind: "waste", label: "Browsing YouTube" }, 83, 90).text, "You've been on this for 1h\u00a023m.");
  assert.equal(pageWords({ kind: "waste", label: "Instagram" }, 25, nudge.threshold - 1).pulled, false);
  // You left the feed since the last check, or said it's study: what's in front now counts, not the score from before.
  for (const kind of ["study", "other", "news"]) assert.equal(pageWords({ kind, label: "Google Docs" }, 25, 90).pulled, false);
});
test("why the live number is high", () => {
  assert.equal(pullWhy({ content: 30, switching: 7, duration: 31, lateNight: 10, slouch: 0 }, 25), "25 minutes on a time-waster, late at night, jumping between tabs");
  assert.equal(pullWhy({ ...parts, slouch: 10, content: 30 }, 0), "A time-waster, slouching");
  assert.equal(pullWhy(parts, 0), "Nothing is holding you right now");
});
test("the icon: minutes left, or over, in at most four letters", () => {
  assert.deepEqual([[0, 75], [45, 75], [74.6, 75], [75, 75], [81, 75], [160, 75], [0, 60], [0, 300], [400, 60]].map(([w, l]) => iconText(w!, l!)), ["1h15", "30m", "0m", "0m", "+6m", "+1h", "1h", "5h", "+5h"]);
  for (let w = 0; w < 700; w += 7) for (const l of [15, 60, 75, 300]) assert.ok(iconText(w, l).length <= 4, `${w}/${l}: ${iconText(w, l)}`);
});
test("night colours: in the evening by themselves, or as you chose", () => {
  assert.deepEqual([20, 23, 3, 5, 6, 14, 19].map((h) => isDark(undefined, h)), [true, true, true, true, false, false, false]);
  assert.deepEqual([isDark("always", 12), isDark("never", 23), isDark("night", 23)], [true, false, true]);
});
test("the stylesheet wears the same colours as the phone and the nudges", () => {
  const css = readFileSync(new URL("../../ui/iris.css", import.meta.url), "utf8"), hex = (v: string) => (v.length === 4 ? `#${[...v.slice(1)].map((c) => c + c).join("")}` : v);
  const rule = (sel: string) => { const at = css.indexOf(`${sel}{`); assert.ok(at >= 0, sel); return Object.fromEntries([...css.slice(at + sel.length + 1, css.indexOf("}", at)).matchAll(/--([a-z]+):([^;]+)/g)].map((m) => [m[1], hex(m[2]!)])); };
  const base = rule("body,[data-mood=plain]");
  for (const m of ["plain", "calm", "close", "over", "rest"] as Mood[]) {
    const seen = { ...base, ...(m === "plain" ? {} : rule(`[data-mood=${m}]`)) } as Record<string, string>, want = skinFor(m, false);
    for (const k of ["lid", "crease", "soft", "text", "dim", "line", "white", "shade"] as const) assert.equal(seen[k], want[k], `${m} ${k}`);
    const dark = { ...rule("html[data-dark] body,html[data-dark] [data-mood]"), ...rule(m === "plain" || m === "rest" ? "html[data-dark] body,html[data-dark] [data-mood=plain],html[data-dark] [data-mood=rest]" : `html[data-dark] [data-mood=${m}]`) } as Record<string, string>, late = skinFor(m, true);
    for (const k of ["lid", "crease", "soft", "text", "dim", "line", "white", "shade"] as const) assert.equal(dark[k], late[k], `${m} at night ${k}`);
  }
});
