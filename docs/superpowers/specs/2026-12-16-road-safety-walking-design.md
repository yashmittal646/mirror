# Road safety: walking on roads (phone)

**Why:** looking at the phone while walking in traffic is dangerous, so the warning is much stricter than a nudge.

**Approaches**
- Steps only: no location, but fires indoors. Built first; the user rejected it ("only when I am walking on the roads").
- Steps + GPS movement: outdoors only, but also fires in parks and on campus paths.
- **Steps + GPS + road map checked on the phone (picked).** Needs precise location; the map server learns a ~5 km square.

**Behaviour**
- Setting "Road safety" in You > Nudges, off by default; asks for Physical activity and precise Location. Runs only while Live nudges is on.
- Fires when all hold: 20 s of steady steps with the screen on and an app in front; GPS moved 15+ m within 12-30 s; the last three fixes
  (accuracy 20 m or better) are within 20 m of the middle of a road. Weak GPS or no map yet: silent.
- Never over calls (ringing, phone or internet), the phone app, maps, the camera, music apps, the home screen, the lock screen or Mirror.
- Red full-screen card, strong vibration: "Eyes up. You're on a road. Put the phone down." Close works after 10 s.
- Goes by itself soon after you stop, leave the road, or open maps or take a call. Comes back 30 s after it went.
- Works during breaks and games. While it is up, other nudges arrive as notifications.

**Privacy:** GPS runs only after 8 s of walking with such an app open. Steps and positions stay in memory. Road maps are kept on the phone
(20 squares) and deleted when the setting is turned off or Mirror is wiped. Today's warning count stays on the phone.

**Limits:** GPS is 5-15 m off, so footpaths beside a road count. After a restart, open Mirror once (Android's rule for location).
The free public map server can be busy; retries wait 1, 2, 4... up to 32 minutes. Riding and driving are not covered.
