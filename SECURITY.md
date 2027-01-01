# Security

Found a way to see or do something you shouldn't? Please don't open a public issue. On this repository's **Security** tab, choose **Report a vulnerability**. If that isn't there, open an issue that only says you'd like to get in touch.

## How it's protected

- The app can read its own data and nothing else, and can't write to the database at all. Every change goes through a server function that checks who is asking, what they sent, and how often. `firestore.rules` and `functions/src/invoke.ts` are the two doors.
- Whether someone declined, took a break or chose fewer calls is never written where a friend's phone could read it.
- Call passes last two minutes, work for one room, and allow a microphone only. The server closes the room when the call ends.
- Photos are small pictures stored inside the profile. A web address isn't accepted, because loading one would tell its owner who is looking.
- Phone numbers and contacts aren't stored. A checked number becomes an ID made with a secret key.
- Crash reports have names, emails and IDs taken out, and don't say whose phone it was.
- No secrets are in this repository. The ones the server needs live in Google Secret Manager.
