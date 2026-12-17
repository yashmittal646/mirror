# Extension (Chrome MV3) e2e report, 2026-12-15

Method: static trace of extension/src (background.ts 829 lines, overlay.ts, popup.ts, privacy.ts, sync.ts, store.ts), manifest + built dist/manifest.json,
shared rules driven with node (scratch: tmp/e2e/extension/t.mts), `npm test -w extension` (6/6 pass), `npm test -w shared` (156/156 pass),
`npx tsc --noEmit -p .` at repo root (clean; extension has no own tsconfig). No Chrome was launched, so card/notification rendering is traced, not seen.

## Feature table
| Feature | How tested | Works? |
|---|---|---|
| Live score + daily packet | extension tests (nudge, cooldown, night across midnight, valid packet) | yes |
| Tab title + YouTube category judging | trace currentTab/videoInfo; node `activity()` on m.youtube Lecture, Shorts, Netflix, Poki | yes |
| Optional page reading (pageInfo/judgePage) | trace; permission check, in-memory per tab map | partly: popup asks for https AND http (see bug 5) |
| Corrections + "Forget my corrections" | trace setRule/rules-clear/wipe | yes (rules-clear also resets "doing") |
| Nudge cards only on manifest hosts, only if Chrome focused, else notification | trace notify(): cardSite + getLastFocused().focused | yes |
| Scroll nudge 3/hour budget, held-back reasons in storage | trace notify/held (heldBack, last 30) | yes |
| "Not now" removed from scroll nudges | grep overlay + background | yes: card shows Back to studying / Close this tab / I'm on a break / This is study. Leftovers: dead code `card("purpose")`, `okayed()`, `okay` session key, `intent()` still reachable only in demo. Remaining "Not now": games ask card (closes the tab) and posture "camera moved" card (does nothing) |
| Break wheel 1-30, 60 at once on streaming, popup 30/60/90/120 | trace overlay + breaks.ts; node | yes |
| Break away after 2 min | node breakAway | yes, but surprising from the popup (bug 4) |
| Break lock (close tab + 25 min, www./m. same, setting frees lock) | trace breakEnded/relock/hostOf | yes. Caveat: locks the whole host (all of youtube.com, incl. lectures) |
| "This is study" one visit | trace thisIsStudy/studying | yes (2 min gap, tab+key bound) |
| Games ask / time's up / close tab | trace game()/playChoice | yes, cards only on the 4 listed game sites |
| "Another episode?" | trace episodeCheck | yes (laptop only) |
| Daily limit card once a day | trace limitCheck + live.limitReached | no (bug 2) |
| "Welcome back" only on a time-waster | trace tellOthers/greet(act.kind==="waste") | yes |
| Posture every minute, skipped if Windows app does posture | trace checkCamera/deskChecks | yes, but only if signed in (known shortcut) |
| Eyes/drowsy cards Done / Not for an hour | trace overlay care branch | yes |
| Off-screen study | trace offMinute/offSet/popup | yes (not run live) |
| Sync moments | trace onStartup, idle locked, leave-sync, 5-min alarm, new day | yes |
| Live notes (nudgedAt, wasteAt, studyToday, seenAt) | trace tellOthers | yes. nudgedAt only set when a scroll nudge was actually shown |
| Manifest vs CLAUDE.md | read static + dist manifest | mostly (below) |
| Wipe / export | trace privacy.ts + command("wipe") | partly (bug 1) |

Manifest: no content_scripts (good); CSP strict (script-src self + wasm-unsafe-eval, connect-src self + sync server only, injected at build);
host_permissions are exactly the 23 listed sites; optional_host_permissions = https://*/* AND http://*/* (CLAUDE.md says https only).

## Bugs, ranked
1. Wipe and "everything stored" are not true. extension/src/background.ts:~551 wipe removes only posture, rules, breaks, off, state, account. Left behind in chrome.storage.local:
   postureLog (times and reasons of every posture nudge), plays (names of game sites you played), heldBack, lineStats, nudgeTimes, mutedUntil, limitDay, praise, alerts/voice/lockAfterBreak, deviceId.
   privacy.ts:6 shows only {state, account} under "Everything Mirror has stored", so export hides rules, breaks, postureLog, plays too. The confirm says "Delete everything Mirror has stored in this browser?".
   Repro: do one posture nudge or play a game session, press wipe, inspect storage. Fix: wipe with `chrome.storage.local.clear()` (re-set deviceId if wanted) and dump the whole storage in privacy.ts.
2. Daily limit card ignores "wait until a time-waster is in front" (CLAUDE.md 2026-12-13). limitCheck(s) at background.ts:~690 is called every minute from tick() with no activity check, so the card (or a plain notification when the active tab is not on a card site)
   pops while you study, and burns limitDay so it never comes back when you are on a time-waster. Also returns early when this laptop's own wasteMin is 0, so a day wasted only on the phone never shows it here. Fix: pass `act` from tick, return unless act?.kind==="waste"; drop the `!day?.wasteMin` guard.
3. Nudge counts in the report are wrong. confirmSwitch (background.ts:~663) does `day.nudges++` and sets session nudgedAt after `await notify(...)` without looking at its return value, so a switch nudge held back (budget, break, game, other device) still counts and credits "nudge worked".
   Doom/combined nudges from tick() never increment day.nudges and set nudgedAt before notify. Fix: increment and set nudgedAt only if notify returned true, in both places.
4. Popup break ends by itself after 2 minutes unless a time-waster is in front. Popup says "On a break until 14:30. No nudges, and nothing counts as wasted." (popup.ts:34), but breakAway() (verified with node: true at 2 min 1 s with no waste ever) ends it, using up little of the 2 h but contradicting the text. Fix: say "ends 2 minutes after you leave time-wasters" or start the 2-minute clock only after a waste visit.
5. Privacy page text is outdated or wrong: "The current two recovery words are for the prototype" (account has 6 words since 2026-11-29); wipe confirmation line "Cloud data is deleted from the report website." reads as a fact, but wipe only unlinks locally. 
   popup.ts:~112 requests http://*/* too (Chrome warning is the same, but promise is https only; http pages would be read). Fix: ANY_SITE = https only; reword both texts.
6. Break lock covers the whole host: a break ending on youtube.com closes the tab and then closes any youtube.com tab (incl. a lecture) for 25 min (relock has no study exception). By spec ("that one site") but likely to annoy a student. Fix: skip relock when the reopened URL is judged study, or lock by the visit's channel/Shorts path.
7. Break-end card/lock only if the alarm fires within 2 min of `until` (breakEnded); after a laptop sleep the user gets neither the "Break's over" card nor the lock. Low impact.
8. Dead code: okayed()/okay/purpose/intent comment "Not now" (background.ts:373,398,743-751,653,655). Harmless, confusing.
9. Popup break buttons 90 min / 2 hours stay offered when less is left today; the break silently shortens (startBreak caps). Hide buttons above `spare`.

## User's view
- Card on Netflix etc: "Mirror · Scrolling" tag, title and line, buttons "Close this tab" (or "Back to studying" + "Close this tab"), "I'm on a break" -> wheel "1 min..30 min" + "Start break"/"Back", "This is study". Streaming: "I'm on a break (60 min)". Clear.
- Doom text "You've been scrolling for a while. Taking a break?" sits above a button literally named "I'm on a break": fine but a little confusing.
- Popup stat labels "doom min" / "late min" are jargon; "Doom-scrolling" status is blunt.
- Games ask card has "Not now" which closes the tab (a student expects it to dismiss). Posture "camera moved" card's "Not now" just dismisses.
- Sites with no card (JioCinema, SonyLIV, ZEE5, Crunchyroll, Disney+, LinkedIn, Discord, Snapchat are judged waste but absent from host_permissions) get a system notification instead; roblox and other game sites are not recognised as games at all (no ask, no time's up).
- Notification buttons: scroll nudges "I'm on a break (15 min)" and "This is study"; posture "I'm sitting fine" and "Not for an hour". Good. The daily-limit notification can arrive while studying (bug 2).
- Posture/Windows hand-off needs both signed in; otherwise both cameras run on the same laptop.

## Not tested
Real Chrome rendering of cards, notifications, wheel scroll-snap, offscreen camera/MediaPipe, YouTube getPlayerResponse, optional-permission prompt, alarms after worker sleep, cross-device live notes (no network allowed), off-screen study with other devices.
