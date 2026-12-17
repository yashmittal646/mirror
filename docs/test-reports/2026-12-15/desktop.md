# Desktop (Windows app 0.1.11) end-to-end report

Method: read all of desktop/src, static/*.html, shared/src (desktop.ts, breaks.ts, live.ts, posture.ts, activity.ts, tracker.ts, sessions.ts, summary.ts).
`npx tsc -p tsconfig.json --noEmit` is clean; `npm test -w shared` is 156/156 pass. Scratch scripts (probe.mts, week.mts) in e2e/desktop/ drove desktopActivity and the week maths.
MIRROR_REPLAY+MIRROR_PROFILE NOT used: main.ts always calls showMain() (unless --hidden, which then shows the widget), creates widget/card windows and Notifications, and posture checks open a camera window. So it is not windowless. Everything else was traced from code.

## Feature table
| Feature | How tested | Works? |
|---|---|---|
| Window judging: exe/title/idle/sound, 15 browsers, page-title stripping | desktopActivity probe (40 titles) + shared tests | partly (false positives, see bugs 4, 11) |
| Chrome left to extension (covered), your rule overrides | probe | yes |
| Game exes, launchers, yearly FC/FIFA, game-library folder flag (`game:true`, no path sent) | probe + watch.ps1 read | yes (library-folder match is a fixed list) |
| Helper: foreground exe/title/idle/sound, focus/min/close commands | read watch.ps1 | partly (stale PID cache, bug 2) |
| Today: Your day by hour (band), top 3 time-wasters, nudges today, all-device study total | traced app.ts/main.ts push() | yes, with inconsistencies (bugs 9, 10) |
| This week: 7 bars, change vs last week, streak, worst hours | week.mts with 14 synthetic days: -50% waste, +125% study, streak 7, bars OK | yes (worst-hours uses doom minutes, bug 10) |
| Posture page: slouching by hour, up to 5 postures, live preview | traced posture.ts, app.ts | partly (camera stays on, bug 1) |
| "I'm sitting fine" saves nudge pose, keeps last 5 | traced main.ts:420 | yes |
| Posture check each minute, 30 s follow-up, postureCoach (unclear/moved/remind), gap 15/15/30/60 | traced main.ts:563-604 + shared | yes |
| Camera checks skipped on break/game/lock screen/live preview | traced | yes |
| Scroll nudges only if time-waster in front now (tick + switchAlert) | traced main.ts:193, 142 | yes |
| cardScroll closes when you leave to non-waste | traced main.ts:144 | yes |
| "Not now" removed from scroll cards; Esc does nothing | card.ts has no Not now in choices(), no key handler for Esc anywhere | yes |
| Break wheel 1..min(30,left), default 15; 60 at once on streaming; breaks 30-120 from Today/tray | traced card.ts/main.ts, breaks.ts | yes |
| Break away (2 min no time-waster on any device), others' wasteAt +3 min grace | traced awayCheck/breakAway | yes (needs extension signed in for Chrome) |
| Break lock: close window / minimise browsers, 25 min, re-close with 5 s guard, setting off frees it | traced breakEnded + see() + lockAction probe (Comet/Edge/Brave minimise; others close) | yes |
| "This is study" one visit (2 min gap), moves minutes to study | traced thisIsStudy/visitOf | yes (top-3 list not corrected) |
| Games: ask / total quiet / Time's up / WM_CLOSE via helper | traced game() + watch.ps1 | yes |
| "Another episode?" binge rule | shared episodeStep tests + traced episodeCheck | yes |
| Daily limit card once a day, all devices, only over a time-waster | traced limitCheck + limitReached | yes |
| "Welcome back" only on a time-waster | traced tellOthers | partly (bug 5) |
| Off-screen study: session, gaps, credit, Still studying?, add afterwards, camera Ask/Start/Off, auto-reject backoff | traced main.ts:445-557 | yes |
| Nudge voices plain/blunt/friend, old "poet" shows as Plain | traced app.ts:57-58 | yes |
| Sync moments (lock/suspend/unlock/resume, 5 min timer, away, new day) | traced | yes |
| Auto-update (packaged only, 30 s after start then 6 h; latest.yml 0.1.11 present) | traced update() | yes (listener leak, bug 12) |
| Real run of Today/week/cards, camera, helper, installer update | not run | untestable here |

Counts: 25 works, 5 partly, 0 fully broken in code paths exercised, 1 untestable group (live UI).

## Bugs (ranked by user impact)
1. **Webcam stays on, auto posture checks stop, when the main window is closed on the Posture page.** desktop/src/posture.ts:56-58 stops the camera only on p-close, p-off, error, a side-link click, or `pagehide`. main.ts:277 hides (does not destroy) the window on close, so `pagehide` never fires. `liveView` stays true (main.ts:565) so no automatic check runs until restart, and the preview model keeps running on CPU. Repro: Posture > Turn on the camera > close the window with X. Fix: also stop on `document.visibilitychange` (hidden) or send `posture-live:false` from mainWin 'hide'.
2. **Wrong program after a PID is reused.** desktop/src/watch.ps1:55-61 caches exe name and game flag per PID forever. Windows reuses PIDs, so a new window can be reported as an old process (Notepad shown as Roblox gives a "How long do you want to play?" card, or the reverse). Fix: key the cache on PID + process StartTime, or drop entries older than ~60 s.
3. **Study with sound but no input is dropped.** main.ts:121 demotes any study window to "other" after 90 s idle unless the label mentions YouTube/lecture file/study video. Coursera, NPTEL, Udemy, Khan Academy lectures in Edge/Firefox/Brave (label "Studying: Coursera") are demoted even with the lecture audibly playing, and `listening` (line 124) is computed after the demotion. Meanwhile an idle Instagram window with Spotify playing keeps counting as waste (the sound check is system-wide). Repro: replay `{exe:"msedge.exe",title:"Lecture 4 | NPTEL - Microsoft Edge",idle:300,sound:true}`. Fix: skip the demotion when `look.sound` or lastSound < 30 s.
4. **Docs and tutorials are judged as time-wasters.** shared/src/desktop.ts WASTE_TITLES: `\bThreads\b`, `\bReddit\b`, `\bTwitter\b`. Probe results: "Java Threads Tutorial - Baeldung" -> waste/social "Threads in Edge"; "Reddit API documentation" -> waste "Reddit in Edge"; "Twitter threads on physics" -> waste "X in Edge". A student reading these gets a nudge and loses study minutes. Fix: require a site-style title (e.g. start/end with the name or "/ X") or run a study-word check first.
5. **"Welcome back" has two faults.** (a) main.ts:393-395: card() calls `tellOthers` again before the first call has set `wasActive`/cleared `liveAtLeave` (main.ts:224-227). The nested call then reads `liveAtLeave.notes` after it became null (main.ts:222), so a TypeError is thrown in an unawaited promise (unhandled rejection in the main process; severity in Electron not confirmed by running). (b) Chrome time under the extension counts as "away" on the desktop (covered => act null), and the extension's note is another "laptop" device, so after 10+ min in Chrome and then a desktop time-waster the card can say "Welcome back. You spent 14 min on time-wasters on your laptop while you were away", which is this same PC. Fix: pass a "from welcome" flag to skip the re-entry, and ignore the browser note on the same computer (or treat covered Chrome as present).
6. **Nudges are counted even when they are not shown.** shared/src/tracker.ts:96 increments `d.nudges` inside `step`, and main.ts:255-256 does it again in switchAlert, before `card()` may return early (three-an-hour budget, "another device nudged you just now", main.ts:391-392). "Nudges today", the packet `nudges`, and the "sent you back" ratio are inflated; `nudgedAt` is also set so a return to study within 3 min is credited to a nudge nobody saw. Fix: count in card() after the hold-back checks.
7. **Scroll-card behaviour that annoys.** (a) The card steals focus and its main button is focused, so Enter/Space while you are typing minimises your window (the only Esc/click-away exits are gone by design). (b) With study and the time-waster in the same browser window (common: tabs), `back` is null, so the only main choice is "Minimise this window", which hides the study tabs too. (c) "Back to X" can point at a window closed hours ago (lastStudy never expires); the click then does nothing. (d) "Welcome back" is drawn as a scroll card (tag "Mirror · Scrolling") with Minimise / break / This is study buttons and uses up one of the 3 hourly nudges and tells other devices you were nudged. The "Try a nudge" button does the same.
8. **Game question: "Not now" closes the game.** main.ts:373 maps "Not now" to action `close` (WM_CLOSE). Probably intended, but the label reads like "ask me later".
9. **Today headline and limit line count this computer only; the limit card counts all devices.** app.ts:41-43 uses `today.waste`, main.ts:175 uses `limitReached` with the other devices. The page can say "25 min left of your 60-minute limit" right after "Daily limit reached". Study already uses allToday; waste does not.
10. **Same day, different numbers.** Today tile "min studying" = fractional seconds counter (`saved.kinds`); "Your day" bars and the week/report = whole minutes where the majority of ≥30 active seconds counted (tracker.step). "Worst hours" (This week) is built from `hourlyDoom` (score-based) while "Your day" uses hourlyWaste, so a day of waste without doom shows no worst-hour fact. `This is study` also moves minutes at the current hour only (reclaim) and leaves the top-3 list unchanged.
11. **Coding sites not study in non-Chrome browsers.** Vercel, Supabase, Colab, Kaggle, ChatGPT, localhost titles all return other/neutral (STUDY_TITLES lacks them), unlike the 2026-12-13 rule for Chrome/phone. Only titles are visible here, so list a few title words.
12. Minor: `update()` adds a new `update-downloaded` listener every 6 h (main.ts:758); `push()` recomputes weekInfo/programList every second (toPacket over every stored day); tray "Pause nudges" has no state shown; "Take a break" buttons 90/120 min stay visible when fewer minutes are left and silently shorten.

## User's view (exact texts)
- Scroll nudge on Edge Instagram with study in the same window: buttons "Minimise this window", "I'm on a break", "This is study". No way to say "later", by decision.
- Reading a Java threads tutorial: card title from nudge lines about Threads, then minutes added to time-wasters.
- Coursera lecture playing, no clicks for 90 s: Today stops counting study; "Study window open, but no activity".
- Come back from Chrome to a Netflix window: "Welcome back. You spent 14 min on time-wasters on your laptop while you were away." (laptop = this PC).
- Today: "25 min left of your 60-minute limit" while the card said "70 minutes on time-wasters today across your devices: that's your daily limit".
- Game ask: "Not now" closes the game.
- Break lock: "Break's over / Instagram in Edge is closed until 18:25. Time-wasters count again from now." then "Still locked / ... opens again at 18:25." every ~5 s if you restore the window.

## Not tested
Live UI (windows, cards, camera, MediaPipe model, helper via real PowerShell), the installed app's auto-update against GitHub, real PID reuse timing, Electron's behaviour on the unhandled rejection in bug 5, packet upload and cloud (no network writes). MIRROR_REPLAY mode skipped because it shows windows.
