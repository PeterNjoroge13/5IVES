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
- The content of Apple and Google push messages, LiveKit tokens and webhook signatures

**Seen working locally**
- `npm run demo`
- Every screen state in light and dark, at phone size
- Reloading during a call, two devices for one person, offline banner, recap picture

**Written, but needs a real phone or account**
- The phone's own call screen, ringing while locked or closed, push delivery
- Real sound through LiveKit
- Apple and Google sign-in
- Permission prompts, haptics, native sharing
- Deploying the server. Nothing has been deployed

**Not done**
- Hosting for invite links, and links that open the app directly
- Real privacy policy and terms. The current pages are drafts
- Screen reader and large text checks on a phone
- Watching a full five-minute call in real time. The tests use 15-second calls and a simulated clock

## Good next steps

1. Check that the name "Fives" is free, before registering anything with Apple or Google.
2. Follow `SETUP_FOR_ME.md` and get one test ring onto one phone.
3. Go through `DEVICE_TESTING.md` with two phones.
