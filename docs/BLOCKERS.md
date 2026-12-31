# Blockers

## 1. The server can't be deployed yet

**What happens:** Google installs the packages in `functions/package.json` on its own computers, away from this project. That file lists `@app/shared`, which only exists here, so the install stops:

```
npm error 404 Not Found - GET https://registry.npmjs.org/@app%2fshared
```

**How it was found:** by running `npm install --omit=dev --dry-run` on a copy of that one file in an empty folder, on 2026-12-31. No deploy was tried.

**Likely fix:** remove the `@app/shared` line. The build already copies the shared code into `functions/lib/index.js`, and npm workspaces link the package anyway. Repeat the test above afterward.

## 2. Native code has never been compiled

There is no Xcode or Android SDK where this was built. `expo prebuild` works for both systems and its output was checked, but only a build on a Mac or with EAS can show whether the native code compiles, and only real phones can show whether calls work. `SETUP_FOR_ME.md` step 9 and `DEVICE_TESTING.md` cover both.
