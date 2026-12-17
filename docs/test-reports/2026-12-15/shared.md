# E2E report: shared (rules every device uses)

Tested 2026-12-15, read-only. `npm test -w shared`: 156/156 pass (TZ Asia/Kolkata; also pass in New_York, Auckland, London, Kathmandu; 1 fails in UTC, see bug 6).
Scratch drivers (npx-less `node x.ts` against shared/src): e2e/shared/{a..j}.ts

## Feature table
| feature | how tested | works? |
|---|---|---|
| activity.ts site/title judging (Instagram, YouTube Edu/Shorts, Netflix, localhost, GitHub trending, PDFs, messages, rules) | node driver, ~30 URLs | yes, one false positive (bug 1) |
| judgeTitle strictness (study words / 2 topics / waste words) | 20+ titles + shared vectors | yes |
| judgeVideo category/length rules | driver | partly (bug 1: long Gaming video "explained" = study) |
| judgePage / unknownPage / showTitle | driver | yes |
| episode / nextEpisode / episodeStep (binge only) | driver: 25 min watch, 5 min, absent, 16 min gap | yes; going back an episode also asks (bug 8) |
| desktopActivity (Windows title sorting) | driver, 30 exe/title pairs | yes; title keyword false positives (bug 5) |
| summary.ts: week, weeklyText, goalStreak, desk, phoneUse, sleepSummary, clock | 14-day student dataset | yes |
| sleepCost / sleepCostText | dataset with 7 late/7 calm nights; <4 nights -> null | yes (needs 3+ per side, "association, not proof" text present) |
| weekly.ts weeklyModel / reportWeek (Monday rule) / challenge pick | dataset, empty data | yes |
| breaks.ts: start/end/merge/breakLeft/2 h cap/breakOffer/breakNow 60/breakAway/lock | driver incl. 0/neg/NaN, 04:00 boundary | yes (minor edges, bug 7) |
| sessions.ts: phase ask/play/timeup, COOL_MS lock 1 h, extend once, nudgeBudget 3/h | driver | yes |
| posture.ts: judge (80% / 2/3), HOLD 0.8, postureStep 3 hits/30 s/3 min, postureCoach unclear@10 / moved@30 / remind@5 min, postureGapMs 15/15/30/60, addReading | driver with synthetic poses | yes, matches CLAUDE.md |
| nudgetext.ts + nudge-lines.json: plain/blunt/friend, voiceOf, rotation, stats ranking | all 3 voices x 18 fact sets | works; friend voice drops most facts (bug 2) |
| offstudy.ts: offState, offTrack, offCredit, canAdd, validOff, offWords | driver: 2 h session, gaps, break, stale device, overnight, camera | yes |
| live.ts: validLive clamping, allToday, limitReached, crossContext, welcomeBack, liveLines | driver | yes; cosmetic text issues (bug 4) |
| phonesleep.ts estimateSleep | normal night, 1 am scroll, 5 am scroll, night shift, empty | yes (caller guards empty log) |
| syncplan.ts | driver | yes |
| time.ts dayKey/dayStart 04:00 | 03:59 vs 04:00; tests in 5 time zones | yes |
| Kotlin parity vectors (judge / nudge / offstudy) | read test wiring only | partly: wired in AppsTest/NudgeTextTest/OffStudyTest + TS tests; Kotlin not executed (see below) |

## Bugs (ranked by user impact)
1. Long videos in fun categories count as study. shared/src/activity.ts judgeVideo (~line 40): `judgeTitle(title, boost)` boosts on `len >= 10 min` for ANY category, so one generic topic word ("explained", "history") is enough. Repro: `judgeVideo("Dark Souls lore explained",{category:"Gaming",lengthSec:1500})` -> study "Learning on YouTube (Gaming)"; `{category:"People & Blogs",lengthSec:600}` + "How to get rich explained" -> study. CLAUDE.md says "how to get rich explained is not studying". Fix: only apply the length boost when category is not in FUN (or require cat null/Education/Science).
2. Friend voice never shows personal facts. nudgetext.ts nudgeText: `friendAny` (needs {}) always fits, so `own` is never empty and every plain fact line (waste today, limit close, last night's sleep, "you were studying on your phone", studyAgo) is unreachable in friend voice. Repro: friend voice, wasteToday 130 / limit 60 used 52 / elsewhere set -> "Ek second ruk / Sach mein Instagram chahiye abhi, ya bas haath chala gaya?". Also only 5 friend lines, so rotation alternates 2 lines. Fix: friend lines win only when the line's id class matches (or let friendAny be a fallback used only when no plain line with needs beyond `small` fits).
3. Blunt/tough-love lines contradict the file's own header "Facts only, never shaming": "That's a bad deal, and you know it.", "It was the one promise you made to yourself today, and Instagram is winning.", "This is exactly the habit you installed Mirror to break." Opt-in, but at 1 am they will read as scolding. Fix: product call; at minimum drop "you know it"/"winning".
4. Text glitches: "1 minutes" (limitReached with limit/total 1; praiseText "after 1 minutes"; nudge lines "{left} minutes left today", "{over} minutes over", "{minutesHere} minutes on"); nested parens in crossContext: "You were studying on your laptop 2 min ago (Learning on YouTube (Education))."; limit 0 would fire "0 minutes ... limit of 0 minutes" at once (limit has no UI yet, so unreachable today). Fix: plural helper; strip "Learning on YouTube " paren in crossContext.
5. Windows title matching false positives (desktop.ts WASTE_TITLES run on the whole title): "Netflix Engineering blog: system design - Google Chrome" (Edge/Firefox, no extension) -> waste "Netflix in Chrome" streaming; an "Instagram Graph API docs" page would count as Instagram. Study titles only checked for a fixed site list first. Fix: match the site name only at the end of the page title (" - Netflix", "| Instagram") or require pageTitle suffix pattern.
6. shared/test/offstudy.test.ts vectors test depends on the machine time zone (vectors are IST): fails under TZ=UTC (askAt/dayEnd). Passes on the dev laptop; will fail in any UTC CI. Fix: set `process.env.TZ="Asia/Kolkata"` at the top of the test (Kotlin test already does `TimeZone.setDefault`).
7. Breaks, minor: (a) a break started 03:50 for 60 min counts fully against the previous day, so after 04:00 the 2 h cap resets while it still runs (up to 3 h in a row possible); (b) two devices starting breaks at slightly different times (different `a` keys in mergeBreaks) both count towards the 2 h cap, so 30 min can cost 60; (c) lockText/lockedText/timeUpText use `toLocaleTimeString([],{hour12:false})` (locale digits e.g. Arabic) while Kotlin uses Locale.ROOT "HH:mm": a phone and laptop can word the same time differently. Output in en-US/en-IN/de/hi is correct ("00:10", no "24:10").
8. nextEpisode fires when you go BACK an episode ("Show S01E05" -> "S01E04": "That was episode 5. Watch another, or stop here?") and for any two titles named just "Episode N" (show = ""). Fix: require b.n === a.n+1 (or > a.n) and non-empty show.
9. sleepCost/sleepCostText say "20+ minutes on time-wasters after 23:00" but use lateDoomMin / hourlyDoom (doom-score minutes), not waste minutes (packets carry no hourly waste). Close, not identical to what the report shows elsewhere as "time-wasters". Wording caveat only.
10. canAdd(NaN,...) returns NaN (offstudy.ts). Not reachable from the UI picker; add `Number.isFinite` guard if it ever takes typed input.

## User's view (exact text a student sees)
Scenario run: study 2 h, Instagram 40 min, 30 min break, Netflix at 1 am.
- Instagram first open, nothing known (plain): "Taking a break? / Close Instagram for ten minutes. If you still want it after, it'll still be there." The title "Taking a break?" sits on a card that also has "I'm on a break": mildly confusing wording.
- Back from a 40-min lecture: "Back to your lecture on YouTube? / You were 40 minutes into your lecture on YouTube. A few minutes of Instagram usually turns into twenty." Good.
- Netflix at 01:07 after 5h40 sleep (plain): "It's 01:07 / Last night you slept 5h 40m. Every minute of Netflix now comes out of tonight." Good. Friend voice at the same moment: "01:07 baj gaye! ... Kal subah ki neend abhi bacha le." (sleep fact lost).
- Limit: "Daily limit reached / 1 h 05 min on time-wasters today across your devices: that's your daily limit of 1 h 00 min. Anything more is over it."
- Break end lock: "Break's over / Instagram is closed until 00:10. Time-wasters count again from now."
- Game: "Time's up / Your 60 minutes of Valorant are over. Close it now, or take 5 more minutes to finish up." then "All games are locked until 00:40."
- Posture: "Checked a few times to be sure: your head has dropped, you're leaning in towards the screen and you're tilted to one side. Sit back, shoulders down, head over your shoulders." Clear. "Did your camera move?" and "Can't see you clearly" texts are clear and actionable.
- Off-screen timer: after 90 min with no answer it ends at the ask time and says "Ended: no answer to "Still studying?"" (minutes counted up to the ask: 90). Overnight session started 23:30 ends 01:00 unanswered; reasonable.
- Weekly text: "10h 10m on time-wasters (down 6% on last week), 16h 20m studying. Sleep: 6h 39m a night. Best day: Wednesday (1h 10m). Worst: Monday (1h 50m)." Good. Sleep line: "On the 7 nights with 20+ minutes on time-wasters after 23:00, you slept 2h 00m less on average (5h 30m) than on the other 7 nights (7h 30m). That's an association, not proof." Good.
- Study wrongly counted: a 25-min Gaming "lore explained" video shows "Learning on YouTube (Gaming)" (bug 1).

## Not tested and why
- Kotlin side (AppsTest, NudgeTextTest, OffStudyTest, BreaksTest etc.) not executed: Java 21 exists but gradle would write build dirs inside the repo (read-only rule). Checked by reading that each vector file is loaded by its Kotlin test, and compared constants in Breaks.kt/Games.kt (DAY_MS 120 min, AWAY 2 min, NOTE_LATE 3 min, COOL 60 min, EXTRA 5 min) to the TS: they match. Vector coverage is thin: judge-vectors 20 titles + 4 phone cases; nudge-vectors 21 cases (only 2 friend, 1 plain-voice, no stats-ranking case); no vectors at all for breaks, sessions, posture, live (Kotlin Breaks.away/merge duplicated by hand).
- Real Chrome / Electron `toLocaleTimeString` in odd locales (only Node 24's ICU tried).
- Real DST transitions (only TZ-run of existing tests, plus 04:00 boundary checks).
- Camera, notifications, cards, phone/Windows UI (other testers' areas).
