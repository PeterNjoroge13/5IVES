# Fives

Once a day, at a surprise time, your phone and a friend's phone ring at the same moment, and you talk for five minutes.

The name may still change. It lives in `packages/shared/src/brand.ts`. After changing it, redraw the icons with `node apps/mobile/scripts/make-icons.mjs`.

**Status:** the whole app works on a computer, with pretend calls. The real calling code for iPhone and Android is written but has never run on a phone. See [PROGRESS](docs/PROGRESS.md).

## Try it

You need [Node 24](https://nodejs.org) (24.12 or later) and [Java 21 or later](https://adoptium.net). No accounts.

```
git clone https://github.com/PeterNjoroge13/ringfriend
cd ringfriend
npm install
npm run demo
```

Then open http://localhost:4173 in two browser windows. Each window is its own phone. Sign in as Maya in one and Marcus in the other. In Maya's window, press the small grey tab on the right edge for the developer tools, and choose "Call me now".

## Test it

| Command | What it checks |
|---|---|
| `npm run typecheck` and `npm run lint` | Types and style |
| `npm run test:unit` | Matching, time zones, the life of a call, streaks |
| `npm run test:emulators` | The server and the security rules, on a local database |
| `npm run test:e2e` | Whole calls between two or three browsers, and a picture of every screen in `e2e/.artifacts/screens` |

If `test:e2e` can't find a browser, run `npx playwright install chromium` once. Stop the demo before running the last two.

## How it's organized

```
apps/mobile       The app: iPhone, Android, and web for local testing
functions         The server (Firebase Cloud Functions)
packages/shared   Rules both of them use: matching, calls, streaks, time
e2e               Browser tests
scripts           The demo, its made-up people, and a test ring sender
docs              See below
```

- [SETUP_FOR_ME](docs/SETUP_FOR_ME.md): going from this demo to real phones, step by step
- [DEVICE_TESTING](docs/DEVICE_TESTING.md): what to check with two real phones
- [PLAN](docs/PLAN.md), [DECISIONS](docs/DECISIONS.md), [DESIGN](docs/DESIGN.md): how it works and why
- [PROGRESS](docs/PROGRESS.md), [BLOCKERS](docs/BLOCKERS.md): where things stand
- [BRIEF](docs/BRIEF.md): the original request
