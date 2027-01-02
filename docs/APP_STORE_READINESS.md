# App Store readiness

Last updated 2027-01-02. What stands between this app and the App Store, most important first.

**In short:** the code is as far as it can go without real accounts and real phones. It is **not ready to submit**. No call has ever been made between two phones, nothing is deployed, and the privacy policy is a draft.

**What the words mean**

- **Done:** finished, and checked by a test or a build that is named here
- **Needs a phone:** written and compiled, but only a real phone can show that it works
- **Needs you:** waits for an account, a key, a choice or a person
- **Open:** not done
- **Not needed**

## What you have to do, in order

1. Choose the bundle ID and a support email, in `packages/shared/src/brand.ts`. The bundle ID can never change after the first upload
2. Set up Firebase, LiveKit and Apple: [SETUP_FOR_ME](SETUP_FOR_ME.md), steps 2 to 8
3. Put the app on two phones and go through [DEVICE_TESTING](DEVICE_TESTING.md). Expect to find problems
4. Have someone qualified read the privacy policy, the terms and [EXPORT_AND_LEGAL](app-store/EXPORT_AND_LEGAL.md)
5. Follow "From a working build to the App Store" in [SETUP_FOR_ME](SETUP_FOR_ME.md)

`npm run preflight` shows what is still missing at any moment.

## 1. Calls

| What | Status | Proof, or what is missing |
|---|---|---|
| One ring a day, chosen hours, friends only, breaks, time zones, clock changes | Done | `planner.test.ts`, `time.test.ts`, `rings.test.ts` |
| Ringing, answering, missing, hanging up, keep talking, trying someone else | Done on the server and in browsers | `call.test.ts`, `calls.test.ts`, `calls.spec.ts` |
| A decline looks like no answer, and votes stay secret | Done | `calls.test.ts` compares everything the friend can read |
| Late, repeated and out-of-order messages | Done | `calls.test.ts`. Fixed: an old "they're here" from LiveKit could keep a finished call open |
| The phone stops ringing before the "didn't line up" note arrives | Done | Fixed: either could come first. `calls.test.ts` |
| Lost timers, several phones, reinstalling, closing the app in a call | Done on the server | `calls.test.ts`, `people.test.ts`, `session.test.ts` |
| "Decline" on the locked screen while the app starts | Needs a phone | Fixed: the phone would have rung a second time. `real-call-ledger.test.ts` |
| Microphone turned off | Needs a phone | Fixed: it looked like a bad connection. Now Home and the call say what's wrong. `session.test.ts` |
| Tapping a notification | Needs a phone | Fixed: it did nothing. `push-link.test.ts` |
| CallKit, VoIP pushes, sound, Bluetooth, interruptions, a locked or closed phone | Needs a phone | Compiles on GitHub. DEVICE_TESTING sections 1 to 6 |
| LiveKit sound | Done in browsers. Needs a phone | `npm run test:sound` through a real LiveKit server |
| Cloud Tasks and pushes in the cloud | Needs you | No project exists. Message contents are tested in `push.test.ts` |

## 2. Apple's rules

| What | Status | Proof, or what is missing |
|---|---|---|
| Reviewers can try a call (2.1) | Done on the server. Needs a phone | `review.test.ts`, [REVIEW_NOTES](app-store/REVIEW_NOTES.md). No way around sign-in: `review-sign-in.test.ts` |
| Filter, report, block, contact (1.2) | Done | `decency.test.ts`, `care.test.ts`, `people.test.ts`. The contact address is still a placeholder |
| Someone answers reports within a day (1.2) | Needs you | `npm run admin -- reports`, and an email alert from [RUNNING](RUNNING.md) |
| Delete the account in the app (5.1.1) | Done. The Apple part needs a phone | `people.test.ts`, `account.spec.ts` |
| Sign in with Apple next to Google (4.8) | Needs a phone | The buttons now look the way Apple and Google require. Ours was yellow, and Apple allows only black or white |
| Privacy policy in the app and online (5.1.1) | Needs you | Both exist. `legalIsDraft` is on until someone qualified has read it |
| Privacy manifest and data answers | Done | `check-built-app.mjs` on the built app. [PRIVACY_ANSWERS](app-store/PRIVACY_ANSWERS.md) |
| App Tracking Transparency | Not needed | There is no tracking |
| Permission texts, background modes | Done | `check-built-app.mjs` |
| VoIP pushes always show a call (2.5.4) | Needs a phone | The library does it before any of our code runs |
| Encryption questions | Needs you | [EXPORT_AND_LEGAL](app-store/EXPORT_AND_LEGAL.md) |
| Age rating, and laws about age | Needs you | Suggested answers in [LISTING](app-store/LISTING.md). Needs legal advice |
| Payments | Not needed | The app is free and sells nothing |
| iPad | Not needed | iPhone only. Reviewers still open it on an iPad, so look at it once |

## 3. Accounts and safety

| What | Status | Proof, or what is missing |
|---|---|---|
| Apple and Google sign-in on a phone | Needs a phone | Fixed: Google could never finish on a phone. Android now uses Google's own library, because Google closed the old way there. `google-token.test.ts` |
| The saved sign-in is stored safely | Needs a phone | Now in the Keychain. `vault.test.ts` |
| Data download | Done | `care.test.ts`, `account.spec.ts` |
| Blocking is enforced by the server | Done | `people.test.ts`, `rings.test.ts`, `rules.test.ts` |
| A "Not now" to an invite sticks | Done | Fixed: the same link could ask again and again. `people.test.ts` |
| Tools for reports | Done | `care.test.ts`. Read, take down, close, delete |
| Checking pictures by machine | Open, on purpose | It means sending them to another company. Reports cover it for now |

## 4. Server

| What | Status | Proof, or what is missing |
|---|---|---|
| Database rules, input checks, limits | Done | `rules.test.ts`, `invoke.test.ts`, `people.test.ts` |
| LiveKit passes and webhook signatures | Done | `rooms.test.ts` |
| No phone numbers, tokens or private text in logs | Done | `care.test.ts`, `finding.test.ts`, and reading every log line |
| Known holes in what runs on the server | Done | `npm audit --omit=dev -w functions`: none |
| Known holes in developer tools | Open | 16 in the whole project, 3 of them high. None run on the server. See [BLOCKERS](BLOCKERS.md) |
| Deploying | Needs you | `npm run deploy` checks, tests, deploys and looks. Only its `--dry-run` was tried |
| Alerts, backups, restoring | Needs you | Steps in [RUNNING](RUNNING.md). Never tried |
| App Check | Open, on purpose | Decision 56 |

## 5. Looks and access

| What | Status | Proof, or what is missing |
|---|---|---|
| Every screen in light and dark, at phone size | Done in a browser | `screens.spec.ts` |
| Contrast and button size | Done | `theme.test.ts`, 48 points |
| VoiceOver | Needs a phone | Fixed: an iPhone wouldn't have said that a call connected or "Keep talking?" |
| Large text, less motion | Needs a phone | Built in, seen only in a browser |
| Main screens in the real iPhone app | Done in a simulator | Seven screens opened on an iPhone 18 Pro and Pro Max without trouble: `take-shots.mjs`, the "pictures" job |
| iPhone pictures for the store | Needs you | Made on GitHub, but nobody has looked at them yet. [Where they are](app-store/screenshots/README.md) |

## 6. Store page and builds

| What | Status | Proof, or what is missing |
|---|---|---|
| Name, texts, keywords, notes, answers | Done as drafts | [`app-store/`](app-store/). Lengths checked. Your name, domain and email are blanks |
| Help page | Done | In the app and at `/support`. `account.spec.ts` |
| Icon | Done | 1024 by 1024, nothing see-through. `npm run preflight` |
| iPhone app compiles | Done | GitHub, on every push to `main` |
| A signed build, TestFlight | Needs you | `eas.json` and the steps are ready |
| Crash reports | Done | They go to the server's log, without who. `invoke.test.ts` |
| Analytics | Not needed | Decision 57 |

## Why Apple might say no

1. **The reviewer can't get a call to work.** The biggest risk. Try the review sign-in yourself on a real iPhone just before you submit.
2. **"Draft" or a placeholder is still visible.** `npm run preflight` catches the ones it knows.
3. **The age rating or the social media question is answered differently than Apple sees it.**
4. **The purpose text for the camera,** because the app doesn't use one. The review notes explain it.
5. **The name.** "FIVES" is a registered US trademark of someone else.
