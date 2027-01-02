# App privacy answers

For **App Store Connect > App Privacy**. They follow from what the code keeps, and match `legal.ts` and the privacy manifest in `app.config.ts`. Change all three together.

- **Do you or your partners collect data from this app?** Yes.
- **Used for tracking?** No, for every type. So the app doesn't show Apple's tracking question, and shouldn't.
- **Purpose:** App functionality, for every type.

| Apple's type | What it is | Linked to the person |
|---|---|---|
| Name | The name they choose | Yes |
| Email address | From Apple or Google when they sign in | Yes |
| Phone number | Only with contacts on. Stored as two digits and a scrambled version | Yes |
| Contacts | Only with contacts on. Compared once, not kept. Declared to be safe, because Apple's exception is narrow | Yes |
| Photos or videos | The profile picture | Yes |
| Other user content | Notes about friends, and reports | Yes |
| User ID | The account's ID and the username | Yes |
| Device ID | A random ID for each phone, and its push address | Yes |
| Other data types | Who talked, when and for how long. Hours, time zone, settings, friends | Yes |
| Crash data | What failed, the app version and the kind of phone | No |

**Audio data: not collected.** The sound passes through LiveKit during the call and is never stored. Apple counts data as collected when it's kept longer than it takes to do what was asked. Check that no recording or transcription ("Egress", "Agents") is ever switched on in your LiveKit project, or this answer becomes wrong.

**If you leave contacts off** for the first version, leave out Phone number and Contacts. The manifest does that by itself.

**Partners:** Google Firebase, LiveKit, and Twilio with contacts on. Check each one's current privacy page before you submit.

Someone qualified should read these answers together with the privacy policy.
