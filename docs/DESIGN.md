# Design

## Mood

A late-evening phone call with a friend, in a kitchen with one lamp on. The colors come from old kitchen wall phones: bottle green, pale celery, lamp yellow. Calm and slightly playful. Never needy.

## The name and the mark

**5ives**, said "fives". Five minutes. The daily call is "your five". Everything else is plain: we "call" you, and phones "ring".

The mark is a 5 made by two people. The flag is one friend, the bowl is the other, and the bowl is the ring that counts down a call. The shape is in `src/ui/mark.ts`, and `scripts/make-icons.mjs` draws every icon from it. On screen it always sits beside the name, never alone.

## The one idea: two rings

Two circle outlines stand for two friends. How they sit says what is happening, on every screen that matters.

| Moment | The rings |
|---|---|
| Waiting (welcome, home) | Apart, drifting slowly. On Home, the green ring shows everyone it could be, one face after another |
| Ringing | Pulsing toward each other |
| Connecting | Touching |
| Talking | Joined into one ring around the friend's photo. It's cut into five, one piece per minute, and burns down. One wave goes out the moment they join |
| Extended | One full, uncut ring |
| Over, you talked | Touching |
| Over, a miss | They part again |
| Weeks in a row | Five small linked rings. This week's drops in after the call |

The lamp-yellow ring is always you. The green ring is always your friend, and it holds their photo. Drawn in `src/ui/Rings.tsx`. With reduced motion the rings go straight to each position and stay still. The rings are decoration for screen readers: the words beside them carry the meaning.

One loud moment: when a call comes in, the whole screen turns lamp yellow, as if someone switched on the light. Nothing else in the app does this.

## Color

Defined in `src/ui/theme.ts`. Screens never use a raw hex value. `test/theme.test.ts` checks the contrast.

| Token | Dark | Light | For |
|---|---|---|---|
| `bg` | `#10231F` | `#EFF2E8` | Page |
| `raised` | `#1A332D` | `#E1E7D6` | Sheets, fields, pressed rows |
| `line` | `#2C4A42` | `#C6CFBB` | Hairlines |
| `edge` | `#7FA392` | `#6E8478` | Outlines of controls (3:1 or better) |
| `text` | `#EFF2E8` | `#10231F` | Main text |
| `soft` | `#A9BDB2` | `#4A5D54` | Secondary text |
| `lamp` / `onLamp` | `#F2B632` / `#10231F` | the same | Main button, incoming call |
| `apple` / `onApple` | `#FFFFFF` / `#000000` | `#000000` / `#FFFFFF` | Only "Continue with Apple". Apple allows nothing else |
| `lampText` | `#F2B632` | `#7A5200` | Small warm emphasis in text |
| `me` | `#F2B632` | `#D9970F` | Your ring |
| `friend` | `#7FA392` | `#2F6B58` | Your friend's ring |
| `tomato` | `#D9482F` | the same | The hang up circle, with a white icon |
| `danger` / `dangerText` | `#C93D25` / `#F58A74` | `#C93D25` / `#B23319` | Delete, remove, block |

Lamp yellow is the only warm accent. Tomato only ever means hanging up or something that can't be undone. No gradients, no glass, no purple.

People can pick one of five colors for their circle when they have no photo. All five come from this palette and keep the letter easy to read. Light or dark follows the phone unless they choose.

## Type

- **Bricolage Grotesque** (600, 700): names, headlines and the countdown.
- **Instrument Sans** (400, 500, 600): everything else.

| Style | Size / line | Use |
|---|---|---|
| `hero` | 44 / 46 | Welcome, a friend's name on a call |
| `title` | 32 / 36 | One per screen |
| `heading` | 21 / 27 | Sections, dialogs |
| `body` | 17 / 25 | Default |
| `small` | 15 / 21 | Secondary lines |
| `clock` | 56 / 60 | Countdown, tabular figures |

Nothing is smaller than 15. Text grows with the phone's text size. `hero`, `title` and `clock` stop at 1.5 times so a name still fits a line. No fixed heights around text.

## Layout

- 4-point steps: 4, 8, 12, 16, 24, 32, 48, 64. Page margin is 24.
- Everything is left aligned, except the call screens, where the rings sit in the middle.
- Lists are rows with hairlines. Not cards.
- Corners: 12 on buttons, fields and sheets. Circles are for people and call controls only.
- Touch targets are at least 48 points.
- On a wide window the app stays a 440-point column.

## Motion and touch

- Rings move with a soft spring. Screens change with a plain fade or the system's push.
- Haptics: a double tap while ringing, a light and a firm tap close together when connected, one soft tap at the end, a light tap when this week's ring lands. The fifth week gets the phone's "success" pattern.
- The "Keep talking?" space is always reserved, so nothing jumps when it appears.
- Reduced motion turns off every loop and slide.

## Words

- Short and plain. Talk like a friend, not a brand.
- Every miss reads "Didn't line up this time." No reasons, no blame.
- Conversation starters: a question one friend would really ask another. Specific, with a story or an opinion behind it. Nothing you'd find on a team-building card.
- Streaks are mentioned only when they exist. Never warn about losing one.
- Never say or hint when the next call is, or who it's with. Home names nobody.
- Errors say what to do next. No codes.
- The app's name and its word for a call come from `packages/shared/src/brand.ts`.
