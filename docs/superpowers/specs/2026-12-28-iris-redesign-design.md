# Iris: the redesign of the phone app and the Chrome extension

> 2026-12-29: the user kept this design and had the classic look removed from the phone and Chrome (last seen at the tag `classic-look`). What is said below about switching between looks no longer applies.

**Why:** the user felt the screens were neither appealing nor easy to understand for a new person, and asked for something
"beautiful and astonishing", with the old version kept so they can go back.

**The idea:** Mirror looks back at you. The day is one eye, and one short panel ("How to read the eye") explains it:
- Every tuft of threads is ten minutes on this phone, laid out like a 24-hour clock (noon up, midnight down). Blue is studied; red with
  round tips is time-wasters; green is a break; quiet grey is other use; faint is unused. The rest of the day isn't drawn yet.
- The number in the middle is what is left of the daily limit. In the bar under it, white is what's left and red what's used.
- The white dot, with its thin line, is now.
- The lids are the mood: mint below 60 % of the limit, butter from there, tomato past it, pink on a break (eye shut; each lash is five
  minutes). From 8 pm to 6 am the lids go dark.
- A reminder is the same eye closing over the app and opening on you. When a feed has had you for a while, the iris is a spiral that turns
  and comes to rest. Only scrolling and the daily limit show the day in it; other cards are not about the day.
- The widget is the same eye with the time left in a wider middle, so it reads at arm's length. Wide ones add the two totals.

**Approaches:** three were drawn and judged side by side: Iris (picked: 84/100, one idea that is also the chart), a window blind (73),
and funhouse-mirror type (70).

**The classic look stays, whole**
- Phone: You > Look > "Use the classic look"; back with "Try the new one" in its settings. `app/App.tsx` loads one or the other.
- Chrome: Settings > "Use the classic look"; the classic popup has "Try the new look". Classic files stay where they were; the new ones are
  in `extension/static/new/` and `extension/src/new/`.
- Nudges, the phone's widget, the tour and the posture page follow the choice. Wiping your data keeps it.
- Rules, numbers, buttons and what they do are shared, so both looks behave the same. The phone's screens are two copies
  (`app/src/Main.tsx` and `app/src/iris/`): change behaviour in `data.ts`/`state.ts`, or in both, until one look is dropped.
- The git tag `classic-look` is the last commit before the redesign.

**Where it lives**
- `shared/src/iris.ts`: how a day becomes threads, and every colour (`skinFor`). `ui/iris.ts` draws it for web pages, `app/src/iris/Eye.tsx` for
  the app, `Iris.kt`/`EyeArt.kt` for Android's nudges and widget. `shared/iris-vectors.json` keeps them identical (tests on both sides).
- Phone nudge: `Card.kt` holds the rules and buttons; `EyeCard.kt` and the private `Classic` only draw. If the eye can't be drawn, the classic card shows.

**What needs to be there (29 Dec)**
The user was confused by the details, and asked for every item to be judged on its own merits, not trimmed on their word. Evidence: four
simulated first-time readers of all 31 screens, and four new ones after the changes (simulated people, not real ones); a list of every item (126 on the phone, 84 in Chrome) with what it really counts, checked in
the code; an accessibility audit; and 25 findings from studies of such apps. Each item had to answer a question a person really has. What came out:

| Item | Verdict | Why |
|---|---|---|
| Time left, headline, page colour | kept, reworded | Best understood of all. "Close to your limit" was said with 40 % left: now "Most of your limit used", "Close" from 85 % |
| "over 1h 15m" in the eye | now "over your limit" | Read as today's total |
| "wasted" | "on time-wasters" (short column heads keep it) | One word everywhere; names the thing, not a failing |
| "nudge" | "reminder" | 3 of 4 readers didn't know the word |
| "hooked on feeds" | "long scrolling" | Addiction words make people blame themselves; it was also a second, unexplained measure |
| Growing pupil, dashed ring | a straight bar under the number: white left, red used | At zero the pupil was already 72 % as wide as at the limit; nobody saw what the dashed ring was. Not a ring: going round already means time of day |
| Bloodshot veins past the limit | gone | A third alarm at the moment people feel worst |
| The day only as a round eye | a straight day strip right below it | Straight day charts are read faster and with fewer mistakes than round ones |
| "Instagram took the most" | the top three with minutes | What people want to know first; it was below the first screen |
| Where the time went | tap an app to correct it | Wrong counts are what people reject such apps for; correcting was three screens away |
| All-devices numbers beside this-phone eye | split shown where the number is | Looked like an error |
| Pressing a total to dim the eye | opens Your day | Nobody could know about it |
| Nudges today, app switches, after 11 pm | moved into Your day / all numbers | Rarely a question |
| Posture, eyes and face | one line each with the verdict first; off until used | "82 %" of what? |
| Week: 4 averages, per cents, 7 lids, 3 charts | one average, one chart, one finding | Answers "how was it, which day, when, am I sleeping"; the rest is one tap down |
| Average over 7 days with today in it | the 7 finished days | Every morning looked like a success |
| Finished days in three colours | two: within your limit, past it | A yellow day "within your limit" was read as a warning |
| "This is study", "Not for an hour" | "I'm studying", "Mute for an hour" | They didn't say for how long, or what stops (`buttonName`) |
| "Mirror stays quiet" | "no reminders come" | Quiet about what? |
| "About 2 hours of breaks a day is a good guide" | only once you've had them | Readers asked what the rule was for |
| "Were you studying off-screen?" | "… from books?" | Off-screen is Mirror's word, not theirs |
| "About 20 minutes or more in a row" for long scrolling | "the time after the first 20 to 30 minutes in a row" | It counts only the minutes past the threshold; 8m beside "20 minutes" looked wrong. Measured: by day short videos count from minute 18, feeds 24, other video 30 |
| "Nothing counts" on a break | "Time-wasters don't count" | Study still counts, and games still ask |
| "On all your devices" | only with an account | Untrue for someone who uses one device |
| Colours of days Mirror has no shapes for | plain | Feed minutes were drawn as all wasted time |
| Camera in setup | asked when you open Posture | Six permissions before the first number |
| Daily limit | asked in setup | The whole app turns on it, and it was four taps away |
| Chrome's number | always there | It went blank after every minute outside Chrome |
| Chrome's icon | minutes left, not a 0-100 score | Nobody knew what 72 was |

Nothing was deleted: what left a main screen is one tap below it (Your day, Week > More about your week).

**What the studies say** (read 29 Dec; nobody has tested an eye like this one, so five people using the real app would tell more)
- A day reads faster on a straight chart than on a round one, 5.2 s against 7.4 s, and people like it better (Waldner and others, IEEE TVCG
  2020, arxiv.org/abs/1907.13534). Pictures that stand for progress are read less exactly than bars (Li, Newman, Klasnja, JMIR mHealth 2026).
  Straight bars compare at a glance; bent ones don't (Blascheck and others, IEEE TVCG 2019).
- People ask which apps and devices took the time before they ask for a total (Rooksby and others, CHI 2016). A wrong or unexplained number
  does more harm than a missing feature (Almourad and others, Technology in Society 2021); letting people correct it where they see it helps
  (Lyngs and others, IJHCS 2022).
- Numbers alone don't lower use; limits people set themselves do, moderately (Zimmermann and Sobolev 2023; Allcott and others, AER 2022, 17 %).
  On a reminder the easy "close" button does the work, not the message (Grüning and others, PNAS 2023).
- Addiction words make people feel less in control (Anderson and Wood, Scientific Reports 2025); "over the limit" already feels bad enough
  without extra alarms (Prasad and Quinones, HCII 2020). Unmet goals should look calm (MobileHCI 2020, doi 10.1145/3379503.3405662).
- Most looks last about five seconds (Gouveia and others, UbiComp 2015 and 2016), and a small widget holds one idea (Apple's and Android's
  widget guides). About 70 % drop such apps within 100 days, mostly early (JMIR 2024), so setup asks only for what the first day needs.

**Accessibility (29 Dec):** time-wasters differ from study in shape too (greyscale, colour-blind); no movement goes on for more than
five seconds; nudges scroll at any zoom, take the keyboard and give it back; words grow to 200 %; every chart has a spoken version and an
exact list.

**Rules for new screens**
- Colour means one thing: blue studied, red time-wasters, green break. Marks sit on dark glass so they read the same day and night.
- A chart supports a sentence; it never says something no sentence says. A number says what it counts, on which devices, and over which days.
- One idea a sentence, about 15 words at most, literal in headings and buttons. The character is in the drawing.
- Words on lids are ink (dark) by day and the lid's glow at night; never a mark's colour.
- Say time-wasters, studied, break, reminder, long scrolling, daily limit, unlocks. Times as 1h 15m and 2:05 pm. Sentence case.
- Sentences both looks share are written once; `plainly` (iris.ts, Iris.kt) and the `eye` words in nudge-lines.json are the new look's version.
- Everything that moves has a still version ("remove animations", reduced motion).

**Bugs found on the way, fixed in both looks**
- Minutes in a row on a reminder. Chrome counted time away from it and the site before (`extension/src/runs.ts` now); the phone cut a long stay
  off at 30 minutes, 15 for the reminder after opening an app (`Sort.stay` now). Windows still joins two time-wasters into one stay.
- Sleep: nights older than Android's log were erased at every count, a correction typed in the evening went to the wrong night, "last night"
  vanished from late reminders or was an older night, and a pattern was stated for differences of a few minutes, also a
  true one too small to matter (now at least 5 minutes of sleep per half hour).
- Study timer: starting it again within 10 minutes of stopping threw the first round's minutes away, so studying in rounds with short
  pauses lost all but the last one. A new round now adds the last one's minutes first (`offBank` in Chrome, `OffStudy.credit` on the phone).
  Windows still loses them. With reminders off on the phone, a stopped timer's minutes were never added at all.
- Phone totals: a count made here lost against an older downloaded copy of the same day (`ownDays`). A phone day without study or without
  time-wasters read "not measured" instead of 0.
- After signing out of Chrome the other devices' minutes stayed in today's totals. Without the "draw over apps" permission the phone said
  "still locked" every five seconds. The limit card named other devices that had added nothing.
- New look only, found in review before anyone used it: Week crashed after seven days without time-wasters, yesterday's total and colour
  stood there in the morning until the recount, and the laptop's days weren't fetched again when you came back to the app or kept for
  opening it without internet.
- Privacy and posture pages (classic too) now say that the last 50 posture reminders are kept with their details, that other tabs are checked
  for a locked site or the next episode, and what is read on YouTube.

- Study timer (29 Dec): its minutes count the moment it stops, and are corrected for a day when another device reports a pause or stop late. A
  phone that fell asleep, or a laptop lid shut with something in front, turned the whole stretch into a pause: 0 minutes. "Still studying?" is
  also asked late, up to 3 hours. A simulator ran 28 cases across two devices against the real code.
- Reminders name the app you're in instead of "This app". With reminders never turned on, breaks counted against you and games as nothing.
- Leaving for the classic look while new recovery words were on the screen lost them for good: the switch waits until they're written down.
- A phone or browser removed on the website could never sign in again; the next account missed the days sent to the last one.

**29 Dec, later:** Windows and the website's signed-in page wear Iris too, from the shared code in `ui/`. Left out on purpose: the landing pages, and a
daily limit on the website (it isn't synced, so the week there has no yellow line and its eye shows time spent, not time left).
