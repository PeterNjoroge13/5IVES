> The original request, kept as written. The app was renamed from "Ring" to "Fives" afterward, and then respelled "5ives".

# Build "Ring": a daily 5-minute call with a friend

You are the lead engineer on a new mobile app. I'm away from my computer, so plan it and build as much as you can without me. Don't stop to ask questions. When something is unclear, choose the simplest option that fits this document, write it in `docs/DECISIONS.md`, and keep going.

"Ring" is a working title. It will probably change because Amazon already sells products under that name. Keep the display name, tagline, bundle ID and colors in one brand config file, and don't put "ring" in database names or anything else that's hard to rename.

---

## 1. The product

**One sentence:** Once a day, at a surprise time, your phone and a friend's phone ring at the same moment, and you talk for 5 minutes.

**Why it exists:** People care about their friends but never get around to calling. Scheduling is a chore and calling out of nowhere feels awkward. Here nobody had to be the one to call, and the short limit makes it easy to pick up.

**Who it's for:** Anyone with people they'd like to keep up with. The first users are college friend groups on both iPhone and Android.

**What it should feel like:** Warm, light, a little playful, never needy. It should feel like a friend calling, not like a social network. There is no feed, no follower count and no public profile.

### The core loop

1. I sign up, choose when I'm okay being called, and invite friends with a link.
2. Once a day, inside a time that works for both of us, the app rings me and one friend at the same moment.
3. If we both answer, we're talking, with a 5-minute countdown.
4. With 30 seconds left, we're each asked "Keep talking?" If we both say yes, the countdown goes away. If not, the call ends by itself.
5. Afterward, I see one simple screen: who I talked to and our streak.
6. At the end of the month, I get a recap of who I kept up with.

### Product rules (do not break these)

- **At most one automatic ring per person per day,** measured in that person's own time zone.
- **Never ring someone outside the hours they chose.** This matters more than making a match.
- **Only mutual friends are ever paired.** No strangers, ever.
- **Never reveal why a call didn't happen.** Declined, missed, phone off and paused all look the same to the other person: "Didn't line up this time."
- **Never reveal who voted against extending.** If the call ends at 5 minutes, both people see the same ending.
- **Never tell users when their next ring is planned,** in the UI or through any data the app can read.
- **Never record or transcribe calls.**
- **No guilt.** No "you're losing your streak!" notifications.

---

## 2. Boundaries for this session

Copy this section into `CLAUDE.md` first, so it stays in force even if the conversation gets compacted.

**You may, without asking:**
- Create, edit and delete files you created inside this project folder
- Install npm packages from the public npm registry as project dependencies, after checking that the name is right and the package is maintained
- Run local builds, tests, linters, emulators, simulators and browsers
- Make local git commits

**You must not:**
- Push to any remote, or create any remote repository
- Deploy anything, or create or change any cloud project
- Create accounts, accept terms, spend money, or start paid builds (including EAS cloud builds)
- Touch files outside this folder, or install system-wide software
- Commit secrets. Use `.env.example` with placeholder values, and add the real files to `.gitignore`
- Run `curl | bash` style installers

If a step needs any of these, build everything up to that point, write the exact steps for me in `docs/SETUP_FOR_ME.md`, and move on.

---

## 3. How to work

1. **Check the machine.** Look at the OS, Node, Java, Xcode, Android SDK, Chrome and the Firebase CLI. Record what's available in `docs/ENVIRONMENT.md` and adapt. Don't stop because one is missing.
2. **Check current docs before using a library.** Expo, LiveKit, Firebase and the calling library change often. Trust official docs over your memory and over the versions in this file.
3. **Write the plan** in `docs/PLAN.md`: architecture, data model, phases, risks and how each phase will be verified. Then start building right away. Don't wait for my approval.
4. **Build in the phases listed in section 11.** After each one, run all checks, fix what fails, commit, and update `docs/PROGRESS.md`.
5. **When you're stuck:** try up to three different approaches. If it still fails, write it in `docs/BLOCKERS.md` with the error and what you tried, put a clean interface or fake in its place, and continue with work that doesn't depend on it.
6. **Be honest in reports.** Never say something works unless you ran it. Mark each feature as "tested automatically," "seen working locally," or "written but needs a real phone." Never weaken or skip a test to make it pass.
7. **Prefer finishing over adding.** A complete, polished core loop beats ten half-built features. Don't add anything from the "Not in this version" list.

`docs/PROGRESS.md` should always be good enough for a brand-new session to pick up where you left off.

---

## 4. Tech stack

Use these unless current docs show a real problem. If you switch, explain why in `docs/DECISIONS.md`.

| Part | Choice |
|---|---|
| Mobile app | React Native with Expo (current stable SDK, 55 or later), TypeScript strict, Expo Router |
| Native calling | `expo-callkit-telecom` (CallKit on iPhone, Core-Telecom on Android) |
| Call audio | LiveKit (`@livekit/react-native`, its Expo plugin, `@livekit/react-native-webrtc`) |
| Backend | Firebase: Auth, Firestore, Cloud Functions v2 (TypeScript), Cloud Tasks, Cloud Scheduler |
| Firebase in the app | Firebase JS SDK, so the app can build before native Firebase config files exist |
| Server validation | Zod on every function input |
| Dates | Luxon, or another well-tested time zone library. Never do time zone math by hand |
| Tests | Vitest for logic, Firebase emulators for rules and functions, Playwright for end-to-end |
| Animation | React Native Reanimated |

**Facts to design around (confirm in current docs):**
- LiveKit and the calling library need native code, so Expo Go won't work. Use a development build.
- `expo-callkit-telecom` needs iOS 16+ and Android 8 (API 26)+.
- It requires a VoIP push certificate on iPhone, and Firebase config on Android. Without the Android config file, push registration is skipped but calls reported from JavaScript still work.
- On iPhone, every VoIP push must be reported to the system as an incoming call immediately. Never send a VoIP push for anything except a real incoming call.
- On Android 14+, full-screen call alerts may need the user's permission. Fall back to a normal heads-up call notification.
- JavaScript timers slow down when the screen is locked. **The server must end calls. The phone only displays the countdown, calculated from the server's end time.**
- It's a young library, so put it behind our own interface (section 7) to make it replaceable.

### Folder layout

```
apps/mobile          Expo app (iOS, Android, and web for local testing)
functions            Cloud Functions
packages/shared      Types, Zod schemas, constants and pure logic used by both
e2e                  Playwright tests
scripts              Seed data, demo runner, test push sender
docs                 Plan, decisions, progress, setup, blockers
```

Use npm workspaces. Bundle `packages/shared` into the functions build so that a future deploy doesn't break on workspace links.

---

## 5. Data model (Firestore)

Improve this if you find a problem, but keep the privacy rules intact.

**`users/{uid}`** (readable by the owner only)
- `displayName`, `photoURL`, `timeZone` (IANA name), `createdAt`
- `availability`: for each weekday, a list of `{ start: "18:00", end: "21:00" }` in local time. Windows may cross midnight
- `ringsPaused`, `pausedUntil`, `skipDate` (for "Not today")
- `onboardingComplete`, `isAdultConfirmed`
- `plan`: always `"free"` for now

**`publicProfiles/{uid}`** (readable by friends and by people with a pending request)
- `displayName`, `photoURL` only

**`users/{uid}/devices/{deviceId}`** (written through a function)
- `platform`, `pushToken`, `pushKind` (`"apnsVoip"` or `"fcm"`), `updatedAt`

**`friendships/{uidA_uidB}`** (IDs sorted, so each pair has exactly one document)
- `members`, `status` (`"pending"` or `"accepted"`), `requestedBy`, `createdAt`
- `lastTalkedAt`, `totalCalls`, `totalSeconds`, `weekStreak`, `lastStreakWeek`

**`friendPrefs/{uid}/friends/{friendUid}`** (private to the owner)
- `frequency`: `"more"`, `"normal"`, `"less"` or `"never"`

**`invites/{code}`**
- `createdBy`, `createdAt`, `expiresAt`, `useCount`, `maxUses`. Codes must be hard to guess

**`scheduledRings/{ringId}`** (server only, never readable by the app)
- `members`, `scheduledFor`, `status`, `createdAt`

**`dailySlots/{uid_localDate}`** (server only)
- Reserves a person's one ring for that day and prevents double-booking

**`calls/{callId}`** (participants can read, only functions can write)
- `members`, `kind` (`"daily"`, `"fallback"`, `"callback"`), `status`
- `ringingAt`, `ringExpiresAt`, `connectedAt`, `endsAt`, `endedAt`
- `extended`, `roomName`, `durationSeconds`, `counted`
- `outcome`: only `"talked"` or `"didntLineUp"`

**`calls/{callId}/private/{uid}`** (server only)
- The real answer, decline and extend votes with timestamps

**`recaps/{uid_yyyyMM}`** (readable by the owner only)
- Total calls, total minutes, people talked to, most-called friend, longest gap closed

**`blocks`** and **`reports`** (server only)

---

## 6. Backend

### 6.1 The planner

Write this as a pure function in `packages/shared`, with no database access and with the clock and random generator passed in:

```ts
planRings({ users, friendships, prefs, history, existingSlots, now, rng }): PlannedRing[]
```

1. Include only people who finished onboarding, aren't paused, aren't skipping that day, have at least one device or are in demo mode, and don't already have a slot for that local date.
2. For each accepted friendship with no block and no `"never"` preference on either side, convert both people's availability to UTC for the next 24 hours and find the overlap. Ignore overlaps shorter than 10 minutes.
3. Score each possible pair:
   - Add points for days since they last talked, up to 30 days. Treat never having talked as 30.
   - Multiply by preference: more 1.5, normal 1, less 0.5. Use the lower of the two people's values.
   - Lower the score if their last two attempts didn't connect.
   - Add a small random amount so it doesn't feel predictable.
4. Match people with the fewest options first, then take their highest-scoring pair. Each person is used at most once per local date.
5. Choose a random minute in the overlap, at least 10 minutes from now and at least 6 minutes before the overlap ends.

Run it every 15 minutes. Save each result in a transaction that creates both people's daily slots and the scheduled ring together, using a predictable ID so that running it twice never creates duplicates.

Note in `docs/DECISIONS.md` where this design would stop scaling and what you'd change. Don't build that now.

### 6.2 Sending the ring

- Every minute, find rings that are due.
- **Check everything again before ringing:** still friends, not blocked, not paused, still inside both people's hours, neither already in a call. If anything changed, cancel quietly and release both slots.
- Cancel a ring that's more than 5 minutes late.
- Create the call as `ringing` with a 30-second limit, and push to every device of both people at once.
- Schedule the timeout with Cloud Tasks.

### 6.3 Call states

```
ringing    -> connecting   both people answered in time
ringing    -> missed       time ran out, or someone declined
connecting -> active       both people's audio connected
connecting -> failed       audio didn't connect within 20 seconds
active     -> ended        time ran out, or someone hung up
```

- Make every change in a transaction. Late, repeated and out-of-order events must do nothing harmful.
- If one device answers, stop ringing that person's other devices.
- The 5 minutes start when **both** people are connected, not when the first one answers.
- With 30 seconds left, show the "Keep talking?" prompt. If both vote yes, set `extended` and remove the countdown.
- Extended calls stop after 60 minutes to control cost, with a friendly warning 1 minute before.
- When a call ends, the server closes the audio room.
- A call counts toward streaks and recaps if both people were connected for at least 60 seconds.
- Don't expose a decline to the other person in any readable field or by any obvious timing difference. If someone declines, keep the other person's phone ringing until the normal timeout.

### 6.4 If it doesn't line up

- The person who answered sees "Didn't line up this time" with two choices: **Try someone else** or **Maybe tomorrow**.
- "Try someone else" rings one other friend who's inside their hours right now and hasn't been rung today. Allow this once per day.
- Someone who missed a ring gets one quiet notification: "You had a Ring today. Want to call back?" It opens the friend's page.
- A callback is a normal 5-minute call started by a person. Allow it only between friends, inside the other person's hours, and limit how often it can happen.

### 6.5 Streaks and recaps

- Streaks are **weekly and per friendship**: talk at least once in a calendar week to keep it going. One missed day should never break anything.
- Create monthly recaps on the 1st, in each person's time zone.
- Skip the recap if the person had no calls. Never send a sad one.

### 6.6 Functions the app can call

`completeOnboarding`, `updateAvailability`, `setPaused`, `skipToday`, `createInvite`, `redeemInvite`, `respondToFriendRequest`, `removeFriend`, `setFriendFrequency`, `registerDevice`, `unregisterDevice`, `answerCall` (returns a short-lived audio token), `declineCall`, `markConnected`, `voteExtend`, `hangUp`, `tryFallback`, `startCallback`, `blockUser`, `reportUser`, `deleteAccount`

Each one must check that the user is signed in, validate the input, check permission, apply rate limits where abuse is possible, and return errors the app can show in plain language.

Add a LiveKit webhook endpoint with signature checking. When LiveKit is configured, trust the webhook over the app for who is connected.

`deleteAccount` must remove the user's profile, devices, friendships, preferences, invites and recaps, and remove their identity from old calls.

### 6.7 Security rules

- Block everything by default.
- The app can never write to `calls`, `friendships` or streak fields directly.
- `scheduledRings`, `dailySlots`, private votes, blocks and reports are never readable by the app.
- Write tests that prove each of these fails for the wrong person, including reading a stranger's profile, reading someone else's call and discovering tomorrow's ring.

---

## 7. Replaceable parts

I don't have any cloud accounts set up yet, so the whole app must run locally with fakes. Use an interface with two versions for each:

| Interface | Local version | Real version |
|---|---|---|
| `PushSender` (server) | Writes to an emulator-only collection that the app listens to | APNs VoIP for iPhone, FCM for Android |
| `NativeCallUI` (app) | A full-screen in-app incoming call screen | `expo-callkit-telecom` |
| `CallMedia` (app) | A fake that connects after a short delay and simulates talking | LiveKit |
| `RoomService` (server) | In-memory or emulator version | LiveKit server SDK |

- Choose the version through environment variables, and default to local.
- **Write the real versions too.** Type-check them and unit test the data they send. Don't leave them as TODOs.
- The local versions must refuse to run in production.
- Add an emulator-only time setting so a 5-minute call can finish in 15 seconds during tests.

---

## 8. Screens

### Onboarding (aim for under 60 seconds)
1. **Welcome:** one line about what it does and a "Get started" button.
2. **Sign in:** Apple and Google buttons, set up behind config. Locally, show a picker with demo users.
3. **You:** name, optional photo, and a checkbox confirming you're 18 or older.
4. **When can we ring you?** Simple presets (Evenings, Lunch, Weekends, Custom). Default to 6 to 9pm every day.
5. **Permissions:** explain why before asking for notifications and the microphone. Handle "no" well.
6. **Invite 3 friends:** share a link through the phone's share sheet. Allow skipping.

### Home
- One calm main area that changes with the situation:
  - No friends yet: invite prompt
  - Waiting: "You'll get a ring sometime today"
  - No shared hours with anyone: explain it and link to the hours screen
  - Already talked today: who and for how long
  - Didn't line up: a gentle message and the callback option
  - Paused: when it resumes, with a button to resume now
- Below that, friends ordered by how long since you last talked, in friendly words like "3 weeks since you talked."
- A "Not today" button that takes one tap and can be undone.

### Friends
- Friends, pending requests and an invite button.
- **Friend page:** last talked, total calls, total minutes, week streak, how often to ring (more, normal, less, never), call now if it's allowed, remove, block, report.

### Incoming call
- The friend's name and photo, with large Answer and Not now buttons.

### In call
- Large name and photo, a countdown ring, mute, speaker and hang up. Nothing else.
- With 30 seconds left: "Keep talking?" with the note "Only if you both say yes."
- After tapping yes: "Got it" with no hint about the other person's choice.
- Show clear states for connecting, weak connection and reconnecting.
- Changing the countdown must never make the screen jump.

### After the call
- "You and Marcus talked for 5 minutes." Show the streak if there is one, then a Done button.

### Recap
- A good-looking card with the month's totals and people, which can be shared as an image. Leave out friends' names from the shared version unless the user turns them on.

### Settings
- Profile, ring hours, time zone, pause (1 day, 1 week, until I turn it back on), notifications, blocked people, privacy policy and terms placeholders, sign out, delete account.

### Invite landing page
- A simple web page showing who invited you and store button placeholders, plus deep links into the app that survive sign-up.

---

## 9. Design

Decide on a direction and write it in `docs/DESIGN.md` **before** building screens: colors, type, spacing, corner radius, motion and tone. Then build shared components and use only those.

- Make it warm and human. A late-evening phone call with a friend is the right mood.
- Avoid the usual AI-generated look: purple gradients, glass cards everywhere, emoji as icons, identical rounded cards, and generic slogans.
- Choose one memorable visual idea and use it throughout. The countdown ring is a strong candidate.
- Support light and dark mode.
- Give every screen real loading, empty, error and offline states.
- Use haptics and motion for the ring, the connection and the ending. Respect reduced motion.
- **Accessibility:** screen reader labels, 44pt touch targets, readable contrast, and layouts that survive large text.
- **Writing:** short, plain and friendly. Never guilt the user, and never blame a friend.

---

## 10. Tests

**Planner and time**
- Nobody gets two rings on the same local date
- Nobody is rung outside their hours, checked with hundreds of random schedules
- Friends in New York and Nairobi are matched only in real overlaps
- Windows that cross midnight work
- Daylight saving changes work in both directions
- Blocked, paused, skipping, removed and `"never"` pairs are not matched
- An odd number of people, one friend, no friends and no overlap all behave
- Running the planner twice creates no duplicates

**Calls**
- Both answer, one answers, nobody answers, one declines
- Both answer in the final second
- Two devices answer for the same person
- Both extend, one extends, nobody extends, and a vote that arrives too late
- Hang up while connecting, during the call and after extending
- Repeated and out-of-order timeouts and webhooks
- Settings change between planning and ringing
- A decline can't be detected by the other person

**Everything else**
- Security rules, including every "must fail" case in 6.7
- Streaks across week and year boundaries
- Invites that are expired, used up, your own, or from someone you're already friends with
- Account deletion leaves nothing behind that identifies the person

**End to end (Playwright, web version, two browser sessions)**
1. Two new users sign up, and one invites the other
2. A ring is triggered, both phones ring, and both answer
3. The countdown runs, both extend, and one hangs up
4. Both see the right after-call screen, and the streak updates
5. Repeat with one person not answering, then with only one voting to extend

Take screenshots of every screen in light and dark mode at a phone size. **Open and look at them**, then fix anything that's cut off, overlapping, unreadable or ugly.

---

## 11. Phases

Finish and commit each phase before starting the next.

1. **Foundation:** environment check, plan, workspaces, linting, type checks, tests, `CLAUDE.md`, and emulators running
2. **Brains:** shared types, planner, call state logic and streak logic, all fully tested
3. **Backend:** data model, security rules, functions, scheduled jobs and local fakes, tested on emulators
4. **Design system:** `docs/DESIGN.md`, theme and shared components
5. **Riskiest part first:** a rough incoming call, in-call and after-call flow working between two local users
6. **The full app:** onboarding, home, friends, invites, settings and recap
7. **Real calling:** `expo-callkit-telecom`, LiveKit, APNs and FCM code, config plugins, and a successful `expo prebuild`. If Xcode or the Android SDK is installed, also try a local build
8. **Polish:** end-to-end tests, screenshots reviewed and fixed, accessibility, offline and error states
9. **Handoff:** the documents below, a clean install test and the final report

If time or usage runs short, phases 1 to 6 matter most. Always leave the project in a working, committed state.

### Not in this version
Payments, video, group calls, chat, contact book upload, AI features, analytics, ads, an admin dashboard, and pairing with strangers. Don't build these, but don't make future paid plans or organization groups hard to add.

---

## 12. What to leave for me

**One command to try it.** `npm run demo` should start the emulators, add 6 believable demo users with friendships and call history, start the web app, and print how to open two users side by side. Include a local-only developer panel with "Ring me now," "Fill in history" and "Show recap."

**`README.md`:** what it is, how to run it, how to test it and how it's organized.

**`docs/SETUP_FOR_ME.md`:** numbered, beginner-friendly steps for everything only I can do, in the best order:
1. Firebase project, sign-in providers, billing and budget alerts
2. LiveKit account and keys
3. Apple Developer account, bundle ID, VoIP push certificate or key
4. Android Firebase config
5. Where each value goes
6. Building onto a real iPhone and a real Android phone
7. Deploying the backend

Include current costs only if you checked them, with links.

**`docs/DEVICE_TESTING.md`:** a checklist for two real phones: locked screen, app fully closed, silent mode, Do Not Disturb, Bluetooth, already on another call, bad signal, low battery mode, iPhone to Android, and Android to iPhone. Include a script that sends a test ring to one device.

**Final message to me, kept short:**
- What works, and how you know
- What's written but needs real phones or accounts
- What's missing or broken
- The three decisions you're least sure about
- The one command to run first
- The next three things I should do

---

## 13. Definition of done

- [ ] `npm install`, then `npm run demo` works from a clean copy
- [ ] Two local users can go from sign-up to a finished call
- [ ] Every product rule in section 1 has a test
- [ ] Type checks, linting and all tests pass
- [ ] No secrets are in the repo or its history
- [ ] Every screen has been looked at in light and dark mode
- [ ] The real calling code is written, type-checked and clearly marked as untested on phones
- [ ] The docs match what the code does

Start now: check the environment, write `CLAUDE.md` and `docs/PLAN.md`, then go straight into Phase 1.
