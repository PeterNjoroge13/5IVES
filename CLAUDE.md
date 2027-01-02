# Working on this app

5ives, said "fives" (called "Ring" in the original brief, and the name may change again) is a daily, surprise, 5-minute call between two mutual friends. The full brief is in `docs/BRIEF.md`. Start with `docs/PROGRESS.md`. What's left for the App Store is in `docs/APP_STORE_READINESS.md`.

## Boundaries

**Changed by Peter on 2026-12-31:** the code lives in a public GitHub repo and is pushed often. So pushing to that one repo is allowed. Because it is public, check every commit for secrets and personal details. Everything else below still applies: no deploys, no accounts, no spending.

Copy this section into `CLAUDE.md` first, so it stays in force even if the conversation gets compacted.

**You may, without asking:**
- Create, edit and delete files you created inside this project folder
- Install npm packages from the public npm registry as project dependencies, after checking that the name is right and the package is maintained
- Run local builds, tests, linters, emulators, simulators and browsers
- Make local git commits

**You must not:**
- Deploy anything, or create or change any cloud project
- Create accounts, accept terms, spend money, or start paid builds (including EAS cloud builds)
- Touch files outside this folder, or install system-wide software
- Commit secrets. Use `.env.example` with placeholder values, and add the real files to `.gitignore`
- Run `curl | bash` style installers

If a step needs any of these, build everything up to that point, write the exact steps for me in `docs/SETUP_FOR_ME.md`, and move on.


## Product rules (never break these)

1. At most one automatic ring per person per local day.
2. Never ring anyone outside the hours they chose.
3. Only mutual friends are paired.
4. Never reveal why a call didn't happen. Declined, missed, off and paused all look the same.
5. Never reveal who voted against extending.
6. Never let the app read when the next ring is planned.
7. Never record or transcribe calls.
8. No guilt in any copy.

## Commands

Node 24.12+ and Java 21+ are required.

- `npm run demo`: the whole app locally with eight demo people
- `npm run typecheck`, `npm run lint`
- `npm run build:site`: the public website. `npm run smoke -- --local`: outside checks against the running demo
- `npm run check-setup`: asks Firebase, LiveKit and Apple if the owner's values work. For the owner, while setting up
- `npm run preflight`: what is still missing for a store build. `npm run deploy` and EAS builds are for the owner only
- `npm run test:unit`: pure logic. `npm run test:emulators`: rules and backend. `npm run test:e2e`: two browsers. The last two need the demo stopped

## Conventions

- Pure logic goes in `packages/shared` and takes the clock and random source as arguments. No `Date.now()` there.
- Backend logic lives in `functions/src/core` as plain functions that take a `Ctx`. `functions/src/index.ts` only wires them up.
- A decline or a single answer must never touch `calls/{id}`, only `calls/{id}/private/{uid}`. Any write to the public document can be noticed by the other person.
- Time zone work goes through Luxon in `packages/shared/src/time.ts`.
- The name, bundle ID and colors come from `packages/shared/src/brand.ts`. Don't put the name anywhere else.
- Privacy, Terms and deletion text is in `packages/shared/src/legal.ts`, used by the app and the website. If you change what is stored, change it there too, and in `functions/src/core/export.ts` and `account.ts`.
- Phone numbers and contacts are never stored or logged. See decisions 27 to 34 before changing how people find each other. The owner added this, although the brief lists contact upload as left out.
- Text and pictures from other people are never put on the website as HTML.
- Screens use the components in `apps/mobile/src/ui` and the tokens in `docs/DESIGN.md`.
- Never skip or weaken a test to get it passing.
