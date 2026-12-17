# Mirror: discussed but not built

As of 15 Dec 2026.

## Road safety while riding or driving

The walking half is built (16 Dec 2026, phone 0.2.17): it warns only on a road, using GPS and a road map checked on the phone.
Still to do: riding and driving, which needs a speed rule (over 15 km/h) and an "I'm a passenger" button for that trip.
Street noise was left out: markets and the metro are as loud as traffic, and Android restricts background listening.

## WhatsApp weekly report (built, then paused)

The 4-page weekly PDF report sent over WhatsApp is fully built and tested, but paused since 14 Dec 2026 because Meta
locked the bot's WhatsApp Business account (error 131031). The code, tests and setup guide (`docs/whatsapp-setup.md`)
stay in the project; the phone hides it and the server bot is deleted.

To bring it back:

1. Get the Meta lock lifted: Account Quality → Request review, or a banner in WhatsApp Manager.
2. Make a permanent access token (System User); the test token lasted 24 hours.
3. Set the bot number in `mirror.config.json` and turn the Sunday ask back on in the phone code (`WeeklyAsk.ON`).
4. Recreate the upload rule in Supabase (the commented lines in `supabase/schema.sql`) and redeploy the bot function.

Fix at the same time:

- A time limit on making the PDF: printing hung once while the screen was being read remotely, which could also happen with a screen reader.
- A "Share PDF" button as a fallback that doesn't need WhatsApp's business service (offered, never decided).

## Deferred ideas

| Idea | Where | What it would do | Status |
| --- | --- | --- | --- |
| Phone joins by QR from the laptop | Phone + laptop | Pair the phone by scanning a QR on the laptop (key transfer), with the recovery words as backup | In the original plan, not built |
| Daily limit setting in Chrome | Extension popup | Let you set the daily time-waste limit in Chrome; it is fixed at 60 min there today | Not built (no screen for it) |
| Better off-screen study detection | Phone + Windows | Use study pose, hands and face, phone-in-hand and motion sensors to tell real book study from sitting idle | Deferred on 14 Dec 2026 |
| Direct link between the extension and the Windows app | Laptop | Let them talk locally, so posture handover works without both being signed in, or with more than one PC | Noted as a shortcut in the code |
| Instagram link for Mirror | Website, phone, Windows | A "Follow Mirror" link in three places | Proposed; you said stop |

## Known bugs and loose ends

| Problem | Device | What happens | Workaround |
| --- | --- | --- | --- |
| Connection stuck after a Wi-Fi blip | Phone | The app screen kept failing with "Could not reach the sync server" (even Sync now) while the background watcher still worked | Close and reopen Mirror |
| A break ended early when a device is offline | All | If a device loses its connection mid-break, the others can't see its time-waster and may end the break after 2 min | None; rare |
| "Another episode?" limits are a guess | Windows + Chrome | It needs 10+ min of the previous episode, watched within the last 15; never tested with a real show | Tell me if they feel wrong |
| "Another episode?" on the phone | Phone | Not possible: the phone can't read video titles | None |

## Before final deployment

The latest GitHub release is 0.1.6 (13 Dec 2026); everything since is installed on your devices but not released.

- [ ] Release the current versions on GitHub: Windows 0.1.10, phone 0.2.7, extension 0.3.6 (with latest.yml, so the Windows app updates itself)
- [ ] Reload the Chrome extension on this laptop to pick up 0.3.6
- [ ] Close the report upload rule in Supabase if it was ever added: `drop policy if exists "upload a report" on storage.objects;`
- [ ] Point Meta's webhook away from the deleted bot, or leave it until the report comes back
- [ ] Decide what to do with the stray "New Text Document.txt" in the project folder
