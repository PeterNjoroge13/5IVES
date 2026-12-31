# Blockers

## Native code has never been compiled

There is no Xcode or Android SDK where this was built. `expo prebuild` works for both systems and its output was checked, but only a build on a Mac or with EAS can show whether the native code compiles, and only real phones can show whether calls work. `SETUP_FOR_ME.md` step 9 and `DEVICE_TESTING.md` cover both.

## Solved

- **The server package couldn't be installed by Google.** `functions/package.json` listed `@app/shared`, which only exists here. It's bundled into the build, so the line was removed. Installing that one file on its own now works (checked with `npm install --omit=dev --dry-run`). No deploy has been tried.
- **Firebase CLI 16 needs Java 25.** Pinned to version 15, which works with Java 21. Move to 16 once Java 25 is installed.
- **The Firebase tasks emulator ignores the scheduled time.** Locally, plain timers stand in for Cloud Tasks.
