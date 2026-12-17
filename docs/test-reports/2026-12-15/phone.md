# Phone (Android app 0.2.9, Galaxy A56) end-to-end report

Method: code trace of every file in the brief, `cd app && npx tsc --noEmit` (exit 0), Kotlin unit tests
`:mirror-native:testDebugUnitTest` (BUILD SUCCESSFUL, 26 tests in 9 classes, 0 failures; daemon stopped after),
read-only adb (`dumpsys package/appwidget/activity services`, `logcat -d`). No taps, installs or starts.
Installed build on the phone: 0.2.9 (code 11), last updated 2026-12-15 14:07. I could not tell whether it contains the
uncommitted widget layout.

## Feature table

| Feature | How tested | Works? |
|---|---|---|
| Usage tracking + per-visit tags (#game #study #waste #break #visit) | Read Usage.sorted -> Sort.tag -> Sort.visits -> Breaks.tag; SortTest/AppsTest/BreaksTest pass | yes |
| Games: ask on open, quiet during play, time's up, all games locked COOL_MS (1 h), "5 more minutes" once | Read Games.kt phases; no unit test of Games itself (needs Context) | yes by trace |
| Scroll nudge card (words, buttons Back to / Close this app / break / This is study) | Read Card.kt + WatchService.nudge | partly (see bug 1) |
| Card.leftApp hides a card once you leave | Read switchCheck | partly: also hides it on YouTube / "Depends" apps (bug 1) |
| "Not now" removed from scroll cards and notification | grep: only Games' "Not now" (game question, intended) and a log string remain | yes |
| Break wheel 1-30, 60 at once on streaming, longer breaks from home | Read Card.wheel/choose, offer(), Breaks.now/cap, BREAK_CHOICES in Main | yes |
| Notification break button ("I'm on a break (N min)") | Read nudge() | yes |
| Break-away (ends after 2 min with no time-waster on any device) | Read Breaks.away/idle; BreaksTest | yes, but surprising for breaks started from the app (UX 2) |
| Break lock (home + 25 min lock, relock on reopen, notification without overlay, You-tab switch frees it) | Read breakOver, switchCheck, Breaks.lockedPkg/lockOn | partly: never fires for YouTube / "Depends" apps (bug 1); without overlay permission the notification says "closed" although Android blocks the home jump (bug 4, untestable here) |
| "This is study" one visit (VISIT_GAP 2 min, "#visit") | Read markStudy, Sort.visits, studying() | yes |
| Ask about unsorted apps used 15+ min | Read data.ts unsorted(), Main band | yes (see UX 6) |
| Phone camera checks + posture (autolook.ts, CameraCheck.kt) | Read; tsc | yes by trace; camera untestable. On the phone now the service has FGS type special-use only (0x40000000), so camera checks are probably paused (bug 3) |
| Off-screen study + evening phone-free question | Read OffStudy.kt, Main UI, evening(); OffStudyTest passes | yes |
| Sleep from screen on/off | Read readSleep/estimateSleep | yes (confound, see bug 5) |
| Nights card + sleepCost | Read summary.ts sleepCost/Text and Report.tsx | partly (bug 5: circular with phone-estimated sleep) |
| Home "Your day" / top 3 / nudges | Read Main.tsx | yes |
| Widget all-device totals (Cloud.read -> MirrorWidget.learn) | Read learn/refresh/draw; compared with allToday() | yes. Layout views (LinearLayout, FrameLayout, TextView, ProgressBar) are all RemoteViews-allowed; dumpsys shows widget id 22 on the Samsung launcher with views attached, no inflate error in logcat. Stale when watcher is off (bug 6) |
| WhatsApp report hidden | config.gen.json bot = "" so REPORTS_READY false; WeeklyAsk.ON = false; Main hides button/row/text; the 19:00 Sunday "Your week" notification (praise channel) still runs, which is separate and fine | yes |
| Sync / token refresh only in Cloud.fresh | Grep: JS goes through freshAccount -> Native.freshSession; Cloud.set keeps the newer session | yes |
| SyncTask / Restart | Read; Restart.revive also called from MediaWatch.onListenerConnected | yes |
| Daily-limit card, praise, streak note | Read | partly (bug 1: never over YouTube) |
| MirrorNativeModule wipe | stopWatch(true) clears prefs, clearAccount clears cloud prefs | yes |

## Bugs (ranked by user impact)

1. **A time-waster judged by title or by tag is not recognised by the "is it a time-waster now" checks, so on YouTube (and "Depends" apps) the card vanishes, the daily-limit card and the break lock never happen.**
   WatchService.kt:421 (`a.kind(cur.pkg, null).kind != "waste"` -> `Card.leftApp`), :150 (`check()`), :456 (`limitCheck`), :495 area (`breakOver`: `apps()?.kind(pkg, null)`), WeeklyAsk card path too.
   Apps.kt `kind()` returns `Act("other","YouTube")` for the video app when the title is null, and `Act("other","")` for rule "auto" without a tag. The switch nudge itself does pass the playing title (switchCheck), so the card is shown on YouTube, and 5 s later the next switchCheck calls leftApp with a null title, finds "other" and hides it. Without notification access, YouTube is counted as waste via tags but never nudged at all.
   Reproduce: grant notification access, open a non-study YouTube video for 25 s: card appears, gone within 5 s. Let a 15 min break run out while in YouTube: no "closed for 25 min", only a "Break's over" card.
   Fix: one helper `kindNow(pkg)` that passes `MediaWatch.title` for the video app and applies the visit tag, used by all of these checks (as tellOthers already does).

2. **Nudge budget is spent before the nudge is held back.** WatchService.kt `nudge()`: `budget(c)` records the time, then `nudgedElsewhere` can still return. Each held nudge uses one of the 3 an hour. Low impact. Fix: record only after the last hold-back check.

3. **Ongoing notification claims camera checks that are not running.** WatchService.kt onStartCommand builds the text from the setting only ("Camera checks every 1 min while the screen is on. Nothing is recorded.") before `cameraReady` is known. After a reboot/update, Restart or MediaWatch.revive starts the service from the background, Android refuses the camera type and posture/eye checks stop until Mirror is opened. The phone right now shows FGS type 0x40000000 only. The only hint is one line in the Sitting card. Fix: use `cameraReady` in the text ("Camera checks wait until you open Mirror").

4. **Break lock without overlay permission says the app is closed when it may not be.** WatchService.lockCard falls back to a notification "X is closed until HH:MM" plus `Card.sendHome`, but Android 10+ blocks a background activity start without the overlay permission, so the app stays open. Not testable here (overlay is granted). Fix: only say "closed" when `Card.allowed`, otherwise "X is locked until HH:MM, please close it".

5. **sleepCost compares late phone time-wasting with sleep that is estimated from the phone's own screen-off time.** summary.ts `sleepCost` (used on the Nights card and in the weekly PDF): late phone use shortens estimated sleep by construction, so "you slept 1h 10m less on nights with 20+ min on time-wasters after 23:00" is partly circular. The text only says "an association, not proof", not the mechanical reason CLAUDE.md says to keep stating. Also `LATE_HOURS` includes 22 while "late" is after 23:00. Fix: add the caveat to the text when the night's sleep `from` is "phone", or only compare nights from a watch or typed in.

6. **Widget goes stale when the watcher is off.** MirrorWidget.onUpdate only redraws the saved numbers; refresh (which recounts) is called only from WatchService's tick. With "Live nudges" off the widget keeps yesterday's minutes with no "as of" time. Fix: `onUpdate` -> `refresh(c, force = true)`.

7. Minor: `Card.show` still takes a dead `onNotNow` parameter (all callers pass `{ }`); Breaks.tag turns a `#game` span on a break into "On a break", so game time during a break is not counted as time-wasting (CLAUDE.md says games count and keep their own timer); `#visit` on an app with no name gives label "Studying: this app", which reaches the laptop as "(this app)".

## User's view (what a student sees)

1. Scrolling Reels/Shorts on YouTube: a yellow "SCROLLING" card flashes and disappears in a few seconds, with no button pressed. Looks like a glitch, and the user never gets the break/lock options there.
2. Starting "30 min" or "2 hours" from Today's "Take a break" card and going to Instagram 3 minutes later: the break has already ended (no time-waster in front for 2 min), the app still says "No nudges, and nothing counts as wasted, on all your devices. N min left today". The 2-min rule is the user's choice (2026-12-15) but the copy does not say it. Suggest: "Ends if you stay away from time-wasters for 2 minutes."
3. Break running out with the screen off gives a notification "Break's over / Hope that helped. Time-wasters count again from now." while the phone is on the desk; the lock cannot apply.
4. Scroll notification text is `"<text> <title>"`, e.g. "You've been on Instagram for 12 min. Taking a break?": works, but the title reads as a tail.
5. Scroll card has no dismiss: with no study app in the recent past and today's breaks used up, the only buttons are "Close this app" (and "This is study" if the front app is known). By design since "Not now" was removed.
6. The Today tab asks "<App>: 20 min today. What is it for you?" for any unlisted app used 15+ min (a browser, a bank app), with four buttons and no "Ask me later"; "Neither" is the way to dismiss. It comes back on every refresh until answered.
7. "Syncs by itself every 15 minutes and when you put the phone down" matches SyncTask (15 min, 5 min when the screen goes off).
8. Widget: tomato card, big number "min on time-wasters", bar of study share, "N min studying" or "Open Mirror to start". Total is all devices as intended.

## Could NOT test

- Anything needing taps or a live phone: cards, wheel, lock, camera, widget drawing after the new layout (not sure it is installed).
- Cloud.read / publish / refresh (no network writes allowed); Health Connect; WhatsApp flow (hidden); Games and WatchService behaviour (need Android Context; no unit tests exist for them).
- Whether the installed APK includes the uncommitted widget layout.
- Overlay-denied behaviour (permission is granted on the phone).
- App prefs on the device (release build, no run-as), so camera-paused and break state were inferred.
