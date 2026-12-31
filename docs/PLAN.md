# Plan

## Architecture

```
apps/mobile (Expo: iOS, Android, web)
   | httpsCallable                 ^ Firestore listeners (read only)
   v                               |
functions/src/index.ts  ->  functions/src/core/*  ->  Firestore
                                   |  Ctx { db, clock, rng, push, rooms, tasks }
                                   v
          PushSender (local | APNs + FCM)   RoomService (local | LiveKit)
packages/shared: planner, call state machine, streaks, time, schemas
```

The app never writes to Firestore. Every change goes through a function, which makes the security rules short: read what's yours, write nothing.

**The call machine is a pure reducer** (`packages/shared/src/call.ts`). A Firestore transaction loads the call and both private documents, runs the reducer, and saves the result. Pushes, timers and room closing are returned as effects and run after the transaction commits.

**Timers belong to the server.** Cloud Tasks fires each deadline. A once-a-minute sweep handles any deadline whose task was lost.

**How a person finds their call:** `users/{uid}/state/call`, readable only by them. It says ringing, answered (and on which device), or dismissed. That's how their other devices stop ringing without the friend being able to notice.

## Phases and how each is verified

| Phase | Verified by |
|---|---|
| 1 Foundation | type check, lint and tests run |
| 2 Shared logic | unit tests, including hundreds of random schedules |
| 3 Backend | tests against the Firestore emulator, and rules tests |
| 4 Design system | `docs/DESIGN.md`, screenshots |
| 5 Call flow | two browsers complete a call |
| 6 Full app | end-to-end tests, screenshots |
| 7 Real calling | type check, payload tests, `expo prebuild`. Needs real phones to go further |
| 8 Polish | every screen looked at in light and dark |
| 9 Handoff | clean-copy install and demo |

## Risks

1. **Calling on real phones** can't be tested here. Kept behind `NativeCallUI` and `CallMedia` so it can be replaced.
2. **Leaking a decline.** Handled by never writing to the shared document until the normal timeout. Tested by comparing everything the friend can read.
3. **Time zones and daylight saving.** Luxon does the conversion, and a second, independent wall-clock check runs before every ring.
