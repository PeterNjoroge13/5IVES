# Blockers

## Real phones and accounts

Whether a locked phone rings can only be checked on real phones, with real Apple, Google, Firebase and LiveKit accounts. `SETUP_FOR_ME.md` and `DEVICE_TESTING.md` cover it.

## Only Peter can do these

| What | Why it can't be done here | Where |
|---|---|---|
| Bundle ID and support email | They're yours to choose, and the bundle ID is permanent. `com.peternjoroge.friendcall` was suggested | `packages/shared/src/brand.ts` |
| Firebase, LiveKit and Apple accounts | Accounts, terms and payment | `SETUP_FOR_ME.md` |
| Legal review | Needs someone qualified | `app-store/EXPORT_AND_LEGAL.md` |
| Testing on two phones | No phones here | `DEVICE_TESTING.md` |

## Known and accepted for now

- **`npm audit` lists problems in developer tools** (`firebase-tools`, Expo's build tools, `react-native-svg`). What runs on the server has none. The fixes offered would move to much older versions, so they wait for updates from the makers.

## Solved

- **Native code had never been compiled.** There is no Xcode or Android SDK where this was built. GitHub now compiles both apps on every push (`.github/workflows/phones.yml`). Both passed the first time.
- **The server package couldn't be installed by Google.** `functions/package.json` listed `@app/shared`, which only exists here. It's bundled into the build, so the line was removed. Installing that one file on its own now works (checked with `npm install --omit=dev --dry-run`). No deploy has been tried.
- **Firebase CLI 16 needs Java 25.** Pinned to version 15, which works with Java 21. Move to 16 once Java 25 is installed.
- **The Firebase tasks emulator ignores the scheduled time.** Locally, plain timers stand in for Cloud Tasks.
