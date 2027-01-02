# Notes for Apple's reviewer

Apple's reviewer can't bring a friend or wait a day for a ring. So they get accounts of their own.

## How the review accounts work

- `npm run admin -- --project YOUR-PROJECT-ID review-open 30 YOUR-DOMAIN` makes two sign-ins and prints the passwords **once**. Put them in App Store Connect and nowhere else. This repo is public.
- Each reviewer has a friend called "Practice Friend". It picks up by itself, makes no sound, and always wants to keep talking.
- The day's ring comes one to two minutes after the reviewer signs in. After that, "Call now" on a friend's page works at any time.
- The two reviewers are also friends with each other, so two phones can have a call with real sound.
- It isn't a way around sign-in. Email and password work only for these accounts, only until the end date, and the server turns everyone else away. All the other rules apply to them too: one ring a day, chosen hours, limits.
- `review-close` deletes them. Do that after approval, and make new ones for the next review. If a reviewer deletes their account to test it, `review-open` again makes fresh ones.

Two things have to be on: the **Email/Password** sign-in method in Firebase, and `EXPO_PUBLIC_REVIEW_SIGNIN=on` in the build. `eas.json` already has the second one.

**Try it yourself on a real iPhone before you submit.** It has only been tested against a pretend server.

## Put in App Store Connect

**Sign-in required:** yes. User name and password: the "main sign-in".

**Notes:** change the parts in capitals.

```
5ives rings two friends at the same moment, once a day, for a five-minute voice call. It needs two people, so we made practice accounts for you.

TO SEE THE DAILY CALL
1. Tap Get started, then "App review sign-in" at the bottom, and use the email and password above.
2. On Home, tap "Turn on your microphone", then "Turn on notifications", and allow both.
3. Lock the phone or leave the app. One to two minutes later it rings, through CallKit.
4. Answer. Your "Practice Friend" picks up by itself. It is silent on purpose, because there is no person on the other side.
5. In the last 30 seconds, tap "Keep talking?" to see the call go on.
For another call, open Friends, Practice Friend, and tap "Call now".

TO HEAR A CALL WITH SOUND
Sign in on a second device with: SECOND EMAIL / SECOND PASSWORD. Then call "Second Reviewer" from the first device.

"App review sign-in" works only for these two accounts. Everyone else signs in with Apple or Google.

SAFETY (Guideline 1.2)
- People are only connected if both say yes. There is no browsing and there are no calls with strangers.
- Report and Block are on every friend's page, and on every friend request.
- Names and usernames are checked for abusive words. We can take down a name or a picture and close an account.
- We look at each report within 24 hours (ONLY PROMISE THIS IF YOU WILL). Contact: 5ives.support@gmail.com.

BACKGROUND MODES
"voip" and "audio" are for incoming calls and the sound during them. Every VoIP push shows a call through CallKit.

CAMERA
The app never uses the camera. The purpose text is there because the calling library contains camera code.

CONTACTS
IF CONTACTS ARE ON: Finding friends in contacts is optional. Phone numbers are sent once to compare them and aren't stored. Names stay on the phone. We never message anyone's contacts.

ACCOUNT DELETION
Settings, Delete account. It happens right away.
```

**Contact information:** your own name, phone number and email. Only you can fill this in.

**Attachment:** a screen recording of a real call between two phones helps a lot. Make one while going through `DEVICE_TESTING.md`.
