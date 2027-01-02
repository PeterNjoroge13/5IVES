# Progress

Last updated 2026-12-31. All nine phases are done, except what needs real phones or accounts.

**To pick this up:** read `CLAUDE.md`, then this page, then `BLOCKERS.md`. Run `npm install` and `npm run demo`.

## Where each feature stands

**Tested automatically**
- Daily matching: one ring per day, only inside both people's hours, mutual friends only, time zones, daylight saving, windows past midnight
- The life of a call, including late, repeated and out-of-order events
- A decline can't be noticed by the friend, checked against everything they can read
- Streaks, recaps, invites, blocking, reports, limits, account deletion
- Security rules, including every "must fail" case
- Two new people going from sign-up to a finished call, in two browsers
- One "keep talking" vote, no answer, a decline, and "Try someone else" reaching a third browser
- Usernames: picking, taken names, changing, hiding, asking and saying yes
- Contacts: checking a number, finding people, and that no contact is ever stored. With a pretend address book and pretend texts
- Picking your own days and times
- The friends feed: who sees what, nothing from today, no names for strangers, leaving it both ways
- Conversation starters: the same one on both phones, and never one they've had while there are new ones left
- An account from sign-up to deletion: the website invite, data download, a report, closing the account, an app that is too old
- A real five-minute call with real sound: two browsers through a real LiveKit server. It ended by itself, 0.2 seconds late (`npm run test:sound -- --real`)
- The iPhone and Android apps compile, on GitHub, for every push. The iPhone one is a simulator build without signing
- The content of Apple and Google push messages, LiveKit tokens and webhook signatures

**Seen working locally**
- `npm run demo`
- Every screen state in light and dark, at phone size
- Reloading during a call, two devices for one person, offline banner, recap picture

**Written, but needs a real phone or account**
- The phone's own call screen, ringing while locked or closed, push delivery
- Reading real contacts, and real text messages
- Real sound between two phones
- Cutting the link with Apple when an account is deleted
- Alerts and backups. `RUNNING.md` has the steps
- Apple and Google sign-in
- Permission prompts, haptics, native sharing
- Deploying the server. Nothing has been deployed

**Not done**
- Someone qualified has to read the privacy policy and terms. They describe what the app does, but are marked as drafts
- Screen reader and large text checks on a phone
- Firebase App Check, which needs Firebase's native library

## Good next steps

1. Try the name "5ives" in App Store Connect and Google Play. The fallback is a subtitle, like "5ives: Stay Connected".
2. Follow `SETUP_FOR_ME.md` and get one test ring onto one phone.
3. Go through `DEVICE_TESTING.md` with two phones.
