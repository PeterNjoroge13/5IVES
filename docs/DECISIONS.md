# Decisions

Newest last. Each one is the simplest option that fits the brief, unless noted.

1. **Public repo, pushed often.** Peter asked for this on 2026-12-31. It replaces the brief's "do not push".
2. **Node 24.** The Firebase JS SDK 13 requires 24.12 or later.
3. **The word "ring" in the code.** (The app was called "Ring" then. See 18.) The brief says to keep the brand out of database names, but its own data model has `scheduledRings`. There it's the ordinary verb, not the brand, so it stays. The package names, bundle ID, project ID and URL scheme are neutral.
4. **The app never writes to Firestore.** All changes go through functions, including profile edits (`updateProfile`, which the brief didn't list).
5. **Extra documents.** `users/{uid}/state/call` tells a person's own devices about their call. `pairStats` counts missed attempts where the app can't read them.
6. **Photos are small inline images** (under 80,000 characters) in the profile. Firebase Storage isn't in the stack, and this avoids another service to set up.
7. **Redeeming an invite creates a request, not a friendship.** Links get forwarded. One tap from the inviter keeps strangers out. If each person has asked the other, it's accepted at once.
8. **A planned ring counts as the day's slot.** "Try someone else" can take over a friend's planned ring: the plan is cancelled, that friend is rung now, and the third person goes back into the planner.
9. **Six hours between automatic rings.** Otherwise a window crossing midnight could ring at 23:55 and again at 00:05, on two different dates.
10. **Streak weeks and time zones.** Two friends can be in different calendar weeks. The call counts for whichever week helps the streak.
11. **15 seconds of grace when someone drops off.** LiveKit reports a leave during some reconnects. Ending instantly would cut off calls that recover.
12. **A sweep backs up Cloud Tasks.** Once a minute the server finishes any call past its deadline.
13. **Callback and unreachable friends.** "Call now" gives one message for paused, outside hours, blocked, busy or set to "never", so it reveals nothing.
14. **Old calls after deletion.** The person's ID becomes `deleted-user`. Call IDs are hashes, so they don't contain anyone's ID.

## Where this stops scaling

The planner loads every eligible person every 15 minutes. That's fine up to roughly tens of thousands of people. After that: keep a `nextPlanAt` per person, plan friend-graph clusters in separate tasks, and store hours as UTC ranges that are recalculated when they change.

## Added during the build

15. **Firebase CLI 15, not 16.** Version 16 needs Java 25.
16. **Demo friends pick up by themselves** when nobody is signed in as them, unless the developer tools say "Do nothing".
17. **One opaque ID per ring and call.** It's a hash of the date and both people, so planning twice can't make duplicates and the ID reveals nothing.
18. **Renamed from "Ring" to "Fives"** on 2026-12-31, at the owner's request. Spelled as a word, not "5ives": it reads the way it sounds and is easier to search for. In code, "ring" now only means what a phone does, or the circle on screen.
