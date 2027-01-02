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

## Getting ready for real people

19. **How often.** Every day, every few days, or about once a week. It can only lower the number of calls, never raise it above one a day. The weekly choice picks its day at random, so it doesn't settle on the same weekday. Friends can't see it.
20. **A note per friend, shown during the call.** The brief says the call screen holds nothing but the name, countdown and buttons. This is one quiet line, only if the person wrote one, in space that was already reserved. The "Keep talking?" question replaces it.
21. **Photos can't be web addresses any more.** A made-up address in a profile would have told its owner when a friend looked, and from where.
22. **Request limits have two layers.** A cheap one in memory for floods, and exact ones in the database where abuse matters.
23. **The website is plain pages, not the app's web version.** An invite opens at once, and a page this small can block every outside script.
24. **Crash reports go to the server's log**, without saying who it was, and disappear after 30 days. No analytics or crash company is involved.
25. **No admin dashboard.** The brief rules it out. `npm run admin` covers reports, closing accounts and old versions.
26. **Each cleanup shares a schedule with an existing job**, because Google charges for each schedule after the third.

## Finding friends

The owner asked for usernames and contacts on 2026-12-31. That replaces "contact upload" in the brief's "Not in this version".

27. **Being found only lets someone ask.** Calls still need a yes from both. Someone with a username can now get requests from people they don't know, so requests can be reported, senders are limited to 20 a day, and "Not now" stops the same person from asking for 30 days.
28. **No search, no list.** A username has to be typed exactly. Hidden, blocked, closed, "Not now" and nonexistent all give the same answer.
29. **Usernames** are lowercase, 3 to 20 letters, numbers, dots or underscores. An old one is held for 30 days. Names like "support" are kept back.
30. **Phone numbers aren't stored.** The server keeps two digits to show, and an ID made with a secret key. Contacts are compared and forgotten, so nobody can be told "your friend just joined". That would need their contacts to be kept.
31. **Contacts go to the server as plain numbers over an encrypted connection.** Scrambling them on the phone first would look safer but isn't: all phone numbers can be tried in minutes.
32. **Looking works both ways.** You need a checked number of your own, and can look 5 times a day, up to 2,000 numbers each time.
33. **Twilio sends the codes, not Firebase.** Firebase is cheaper (0.01 USD in the US, first 10 a day free), but needs its native library on the phone for its robot check. Twilio works from the server and includes fraud protection. It's one file, `functions/src/services/phones.ts`, if that ever changes. A daily limit for everyone together caps the bill.
34. **It's off until it's set up.** Without Twilio the app hides contacts and doesn't ask Android for the permission.

## Something to look forward to

On 2026-12-31 the owner asked for a look at what holds attention and what people appreciate, and for the app to be "a bit addictive". Read here as: people look forward to the next call and feel good after it. Not: more time in the app. No rule in the brief changed.

35. **Who could it be.** Not knowing makes a reward more motivating ([Shen, Fishbach and Hsee](https://www.chicagobooth.edu/review/uncertainty-can-improve-motivation)). Home shows the faces of everyone it could be. It uses only the person's own friend list and choices, starts at a random face and knows nothing about the plan. With reduced motion it shows no face, because one still face would look like an answer.
36. **The best moment and the last one get the care.** People remember those two ([Nielsen Norman Group](https://www.nngroup.com/articles/peak-end-rule/)). So: one wave and a double tap when two people connect, and a fuller screen after the call.
37. **One true line after some calls.** A first call, the first in 14 days or more, call 5, 10, 25, 50, 75 and every 100, and each full hour together. Most calls have none, so it stays a small surprise. Nothing is random or made up.
38. **Weeks in a row, five at a time.** Seeing a streak and a near finish both keep people going ([Silverman and Barasch](https://knowledge.insead.edu/marketing/consumer-streaks-are-motivating-key-keeping-them-alive), [Kivetz, Urminsky and Zheng](https://business.columbia.edu/insights/chazen-global-insights/goal-gradient-hypothesis-resurrected-purchase-acceleration)). The same streak research finds that pointing at a broken one puts people off, so a lost streak is never shown or mentioned.
39. **Something to ask next time.** The note can now be written right after the call, when people think of it. It makes the next call easier to pick up. Calls feel less awkward than people expect ([Kumar and Epley](https://news.utexas.edu/phone-calls-create-stronger-bonds-than-text-based-communications)).
40. **Left out on purpose:** "your streak is about to end" notifications, showing who is around right now, more than one automatic call a day, and random prizes. The first three break the brief's rules. The last has nothing to do with the friend.

## The friends feed

The owner asked for it on 2026-12-31. That replaces "There is no feed" in the brief. The other rules still hold, and they shaped it. Every rule about who sees what is in `packages/shared/src/feed.ts`.

41. **It starts at yesterday.** A live feed would show that a friend who didn't pick up was talking to someone else, and who is already taken for today. A day later it gives neither away. It also gives people one new thing each morning, not a reason to keep checking.
42. **Strangers have no names.** If your friend talked to someone you don't know, it says "a friend". The server sends nothing else about them.
43. **Everyone is in it at first, and can leave.** It works both ways: if you're out, you don't see it. A call needs both people in the feed. Leaving hides past calls too. The last setup screen says so before the first call.
44. **Two boards:** most time talking in 30 days, and longest streaks. People with nothing aren't listed, and there is no "you dropped a place". Thirty days back, not a calendar month, so nobody starts at zero on the 1st.
45. **Worked out on each visit, not stored.** Unfriending, blocking and leaving work at once. With 10 friends it reads roughly 200 to 300 documents. If it ever gets expensive, save one copy per person per day.

## "Don't know what to talk about?"

46. **One starter, on both phones.** The first tap brings it up for both, so they're answering the same question. It doesn't say who tapped.
47. **120, written by hand,** in `packages/shared/src/starters.ts`. Each pick is new to both people while there are any left. Phones remember them by position, so only ever add to the end.

## The play version

The owner asked on 2026-12-31 for a temporary app to play with on a phone, before any accounts exist. `npm run build:play` makes it: one web page, `play/index.html`.

48. **The real app and the real server code, not a mockup.** Both run inside the page. Only Firebase is swapped, for the small stand-ins in `apps/mobile/src/play/`. Normal and phone builds never include them.
49. **It can't reach anyone.** No server, no real audio, and its invite links say they only work in the real app. Sample friends always pick up.
50. **Respelled "Fives" as "5ives"** on 2027-01-01, at the owner's request. This replaces the spelling in decision 18. It's still said "fives", so usernames that look like either spelling stay blocked.

## Getting ready for the App Store

The owner asked on 2027-01-02 for the app to be made as ready as it can be without accounts or phones.

51. **Reviewers get accounts of their own, with a friend who picks up by themselves.** Apple can't bring a friend or wait a day. What an account is can be told from its ID, which only the server picks. One ring a day, hours and limits hold for them too. The server refuses every other email and password sign-in, so turning that method on in Firebase lets nobody else in.
52. **Names are checked against a short list.** Apple asks for a filter. It leans toward letting real names through, and reports and take-downs do the rest. Pictures aren't checked by a machine, because that means sending them to another company.
53. **A report keeps what the reporter saw,** because names and pictures can be changed a second later. It goes away when the person deletes their account.
54. **"Not now" to an invite sticks.** The same link can't ask again. A newer link can, because someone had to send it.
55. **The saved sign-in is in the Keychain,** readable after the phone was unlocked once. Stricter would break answering on a locked phone.
56. **App Check waits.** It needs Firebase's native library, or Apple's App Attest wired up by hand, and a mistake locks everyone out. Every request already needs a sign-in, is checked and is limited. Add it once real calls work.
57. **No analytics.** Crash reports already say what broke, without who. Counting people isn't needed to launch.
58. **Google sign-in works differently on each phone.** iPhone opens Google's page in the browser. Google no longer lets Android apps do that, so Android uses `@react-native-google-signin/google-signin`. It's left out of the iPhone app, which doesn't need more code from Google.
