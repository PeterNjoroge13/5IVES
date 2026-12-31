# Build environment

Checked 2026-12-31. This was built in a Linux cloud container, not on Peter's Mac.

| Tool | Found | Effect |
|---|---|---|
| OS | Ubuntu, x86_64, 4 cores, 15 GB | iOS builds are impossible here |
| Node | 22.24 and 24.24 | 24 is required: Firebase JS SDK 13 needs 24.12+ |
| Java | OpenJDK 21 | Firebase emulators run |
| Chromium | yes, for Playwright | End-to-end tests run |
| Firebase CLI | 16, as a project dependency | Nothing installed system-wide |
| Xcode | no | `expo prebuild` only; native iOS code never compiled here |
| Android SDK | no | Native Android code never compiled here |
