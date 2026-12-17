# sync-web e2e report (vault, cloud, live notes, packets, schema, website)

Ran: `npm test -w shared` (156 pass, 0 fail), `tsc -p tsconfig.json --noEmit` (exit 0), privacyGate() called directly (passes; did not run web build, to avoid rewriting web/dist). No web test suite exists (web/package.json has no test script). Kotlin SealTest/LiveTest not run (Gradle; read only). Throwaway script: .../e2e/sync-web/t.mts (vault, validLive, validatePacket, size checks).

## Feature table
| Feature | How tested | Works? |
|---|---|---|
| Vault: random 256-bit key, wrapped by PBKDF2-600k phrase, AES-GCM, AAD bound to user | t.mts: create/open/rewrap, wrong user, low iterations | yes |
| 6-word phrase for new accounts; old 2-word accounts still open; "Change your recovery words" | t.mts (2-word opens with messy spacing; rewrap keeps the same key), read changeWords() | yes (code path); server UPDATE policy present in schema.sql |
| Record ids HMAC'd, records padded to 1024, AAD user:id | t.mts, read | yes (live note worst case 4056 b64 chars, under the 8192 DB limit) |
| cloud.ts only network file; privacy gate | read dev/config.mjs, regex-tested 12 snippets | partly: see Bug 4 |
| Kotlin Seal.kt parity (recordId, seal, open, 1024 pad) | read Seal.kt + SealTest.kt (uses shared/live-vectors.json) | yes by reading; test not run |
| validLive accepts/drops fields | t.mts: unknown field "evil" dropped, bad limitDay/negative studyToday/breaks handled, NaN score -> null | yes |
| Unknown packet fields dropped | t.mts: extra/hourlyStudy/lock removed | yes |
| nudgedAt 2-min hold-back (TS + Kotlin) | read + t.mts | partly: Bug 5 |
| wasteAt / studyToday / allToday / offStudy / limitDay in live notes | read live.ts, validOff | yes |
| Packet contents: daily totals only; no site names, lock data, hourly Day data | read toPacket (explicit field list) + validatePacket whitelist | yes. Note: upload() does not run validatePacket before sealing, but toPacket builds fields explicitly |
| RLS: user can't read another's rows | read schema.sql | yes: records "for all" and vaults select/insert/update all use auth.uid() = user_id; anon has no grants; delete_me is security definer, own row only |
| reports bucket | read | yes: bucket private, upload policy dropped, no read policy |
| QR/file backup | read share.ts, packet.ts | yes (6144-char cap on import, size fine) |
| Wipe/export | read | partly: Bugs 2 and 6 |
| Website: sign-in, create account, unlock, words, report, delete account, device removal, change words, auto-lock | read main.ts | partly: Bugs 1, 3, 7 |
| Downloads point at releases/latest | grep + `gh release view` (read only) | yes: Mirror-Setup.exe and Mirror-Android.apk exist, but latest release is v0.1.6 while code is Windows 0.1.11, phone 0.2.9 |

## Bugs, ranked by user impact
1. **Privacy copy says things the code doesn't do** (web/static/index.html, web/static/next.html, web/src/main.ts "Privacy and data" paragraph). Pages say "Sites and app names are never uploaded" and (next.html) "Sites, apps and video titles (these never leave your device at all)". But live notes carry `label`, which on phone and Windows is an app name: "Instagram", a game's name, or the exe name for a custom rule. The website's own "Right now" panel then shows "Phone · Instagram · 1 min ago". It is encrypted, but "never uploaded" and "never leave your device" are false. Fix: say "app names appear only in the encrypted live note and are never in daily records", or make the labels generic.
2. **Stale "two recovery words" warnings.** index.html landing: "This prototype uses two recovery words, which isn't strong protection yet." The report's privacy section says: "Prototype note: two recovery words are enough for a demo... Real accounts will use more." New accounts have used 6 words since 2026-11-29 (next.html says six correctly). Fix: delete both sentences; replace with a line telling old two-word users to use "Change your recovery words".
3. **Dead end if the user closes the words dialog.** main.ts `enter()` creates the vault on the server (setUpVault) and shows the words. If the user closes the dialog before pressing "I've written them down" (door.onclose), the session is dropped and the key is lost. The vault now exists, so the next sign-in only offers "Say the words", with words they never saw. Also, "Delete cloud data and account" shows only when unlocked, so a user who lost their words has no way to delete the account or start over from the site. Fix: create the vault only after the user confirms the words (or ignore close while words are pending), and add "Lost your words? Delete this account" on the unlock screen (delete_me needs no key).
4. **Privacy gate has holes.** dev/config.mjs `network` regex only matches the literal `fetch(`, XMLHttpRequest, WebSocket, EventSource, sendBeacon, WebTransport and RTCPeerConnection. Tested misses: `const f = fetch; f(u)`, `globalThis["fe"+"tch"]`, `import("https://..")`, `new Image().src = "https://x?"+d`, `require("https")`/`node:https`/electron `net.request`, `importScripts`, `<img src=https://..>` in HTML strings. It scans only flat `shared/src, extension/src, web/src, app/src, desktop/src, ui`. It does not scan app/App.tsx, app/index.ts, app/plugins, extension/static or web/static HTML (a `<script src>`/`<img>` there would pass), or the Android app's own src. Kotlin check misses `URL(x).readText()`/`openStream()` and `WebView`. It also scans only the nativemod folder. Currently nothing violates it (I grepped the unscanned places: clean). The extension CSP (connect-src 'self' + Supabase URL) and the website CSP are the real backstop. Fix: add `import(`, `new Image`, `node:https?`, `net.request`, `openStream|readText`, and scan the other dirs; keep CSP as the main control.
5. **Future-dated `nudgedAt` blocks nudges.** live.ts `nudgedElsewhere` is `now - nudgedAt < 2 min`, so a clock that runs 10 min fast on one device (t.mts: nudgedAt = now+10min) holds back every other device's nudges for those 10 min. Same in Kotlin Live.nudgedElsewhere. Fix: also require `nudgedAt <= now`.
6. **Extension "Delete everything on this laptop" leaves most local data.** background.ts:545 removes only rules, breaks, off, posture, state and account. Left behind: postureLog (times and reasons of posture nudges), heldBack, lineStats, runs, plays, deskPosture, lock, mutedUntil, alerts, voice, deviceId, nudgedAt, etc. The button says "Everything on this laptop has been deleted." Fix: `chrome.storage.local.clear()` on wipe (keep nothing), then re-create defaults. Also the Windows app has no wipe/export/delete at all (its Privacy page is only text).
7. **Website wording.** The report says "Doom-scrolling", "Doom min", "doom" while the apps use "time-wasters". The sleep numbers ("Sleep min", moons "Shut means eight hours of sleep") never say it is time away from the phone, and that late phone use shortens it (CLAUDE.md says to keep stating this). The landing phone card still says "reads your sleep from Health Connect" and "checks your posture and eyes when you ask" (now: the screen log, and a check every minute).
8. Minor: extension manifest `optional_host_permissions` includes `http://*/*` (CLAUDE.md says https://*/* only). Importing a file over 8192 bytes shows "Not a Mirror packet" rather than "too large". `fresh()` can run concurrently on the website (showLive timer vs refresh); the Supabase 10 s reuse window probably covers it. The data key and refresh token sit in sessionStorage as plain JSON until Lock (CSP limits the exposure; worth saying on the page). A released build lags the code: latest GitHub release is 0.1.6.

## User's view
- Sign in with a new email: after "Create account" they see a dialog with six words and "I've written them down". Pressing Esc or the X silently loses them (Bug 3). Nothing makes them confirm the words.
- Creating an account for an existing email gives "Check your email to confirm the account, then sign in." (Supabase hides that the email exists). Confusing but safe.
- Unlock: wrong words give "That recovery phrase is not right." Clear. Auto-lock after 15 idle minutes gives "Locked. Enter your recovery words..." Good.
- Insight cards are properly hedged: "...was associated with about N min less sleep (n nights)." and "An association, not proof of cause. r = 0.xx, adjusted p ...". Empty state "3 of at least 10 nights have laptop, phone and sleep records." is clear.
- Privacy text claims "Sites and app names are never uploaded" while the same page lists "Phone · Instagram · 1 min ago" (Bug 1). This is the largest honesty gap.
- Landing says two-word "prototype" security, while the apps give six words (Bug 2).
- "Change your recovery words": text is clear ("Your data stays as it is... six new words"). Errors are specific ("The server doesn't allow changing words yet. Run the latest supabase/schema.sql"), which is developer language for an end user, but the schema in the repo has the policy.

## Not tested
- Real sign-in, upload, RLS against a live Supabase (not allowed). RLS judged from schema.sql only.
- Kotlin unit tests (SealTest, LiveTest) and the phone's Cloud.kt at runtime.
- Web build output and a browser walk-through (no visible browser). I traced the code and static HTML.
- Whether the unconfirmed "Create account" flow matches the Supabase project's email settings.
