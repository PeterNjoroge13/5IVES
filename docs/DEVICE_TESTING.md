# Testing on real phones

**Nothing here has been tested yet.** The calling code is written but needs a real phone. Every box starts empty. Tick one only after you've seen it happen.

You need two phones, ideally one iPhone (iOS 16.4 or later) and one Android (8 or later), and two accounts that are friends. Finish `SETUP_FOR_ME.md` first. Use release builds, because the everyday development build needs your Mac nearby and behaves differently when the app is closed.

For each test, write down the phone, its system version, and what happened.

## 1. Send a test ring to one phone

This checks that a push can wake the phone, before anything else is involved.

**Find the phone's call token.** Open the app on the phone and sign in. Then, in the Firebase console, open **Firestore Database > users > (the person) > devices > (the phone)** and copy `pushToken`. Treat it like a password: anyone with it and your key could ring that phone.

**See what would be sent.** This sends nothing and needs no keys:

```
node scripts/send-test-ring.mjs --platform ios --token PASTE_TOKEN --dry-run
```

**Ring an iPhone:**

```
export APNS_KEY_FILE=/path/to/AuthKey_XXXXXXXXXX.p8
export APNS_KEY_ID=XXXXXXXXXX
export APNS_TEAM_ID=XXXXXXXXXX
export APNS_BUNDLE_ID=com.yourname.appname
node scripts/send-test-ring.mjs --platform ios --token PASTE_TOKEN
```

Add `--production` if the app came from TestFlight, the App Store or EAS.

**Ring an Android phone.** In Firebase, open **Project settings > Service accounts** and press **Generate new private key**. Save the file outside this project. It gives full access to your Firebase project, so delete it, and the key in the console, when you're done.

```
export GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json
node scripts/send-test-ring.mjs --platform android --token PASTE_TOKEN
```

- [ ] iPhone rings within a few seconds
- [ ] Android rings within a few seconds
- [ ] It stops by itself after about 30 seconds
- [ ] On Android, sending the same `--call-id` again while it rings doesn't add a second call

Answering a test ring doesn't connect to anyone. The call screen closes after a while. That's expected.

## 2. One normal call

Turn the phones face up, unlocked, with the app open. Start with "Call now" on a friend's page.

- [ ] The other phone rings and shows the right name
- [ ] After answering, both people hear each other within a few seconds
- [ ] The countdown starts on both phones at about the same time
- [ ] Mute in the app works, and the phone's own call screen shows it too
- [ ] Mute on the phone's own call screen works, and the app shows it too
- [ ] The speaker button works both ways. Sound starts in the earpiece
- [ ] Hanging up on one phone ends the call on both
- [ ] With 30 seconds left, both see "Keep talking?". If both say yes, the call goes on
- [ ] If only one says yes, the call ends at 5 minutes and both see the same ending
- [ ] The iPhone's Recents list doesn't show the call

## 3. How the phone rings

Test each one on the iPhone and on the Android phone. The other phone is unlocked.

| Situation | What should happen | iPhone | Android |
|---|---|---|---|
| Locked screen | Rings, and can be answered without unlocking. Both hear each other | [ ] | [ ] |
| App in the background | Rings | [ ] | [ ] |
| App fully closed by swiping it away | Rings, and answering connects | [ ] | [ ] |
| Phone restarted and not unlocked yet | May not ring until it's unlocked once. Write down what happens | [ ] | [ ] |
| Silent mode | Vibrates and shows the call, without sound | [ ] | [ ] |
| Do Not Disturb or a Focus | Follows the person's own settings. It may not ring | [ ] | [ ] |
| Low battery mode | Rings, perhaps a little later | [ ] | [ ] |
| Not used for a day | Rings | [ ] | [ ] |
| "Not now" on the locked screen | This phone stops. **The friend's phone keeps ringing until the normal end** | [ ] | [ ] |
| Nobody answers | Both stop after about 30 seconds and show "Didn't line up this time" | [ ] | [ ] |

Some Android makers close apps to save battery, and Android doesn't deliver anything to an app that was stopped with **Force stop** in Settings. If a phone doesn't ring when the app is closed, set the app's battery use to unrestricted and try again.

**Android 14 and later: full screen or banner**

- [ ] With full-screen calls allowed for the app, a call fills the locked screen
- [ ] With that turned off, it still rings as a notification with Answer and Not now
- [ ] The app's button for this opens the right settings page

## 4. During a call

| Situation | What should happen | iPhone | Android |
|---|---|---|---|
| Lock the screen for two minutes | Sound goes on, and the countdown is right afterward | [ ] | [ ] |
| Leave the app and open another one | Sound goes on both ways | [ ] | [ ] |
| Lock the phone until the 5 minutes are over | The call ends on time for both. The server ends it, not the phone | [ ] | [ ] |
| Bluetooth headphones connected before the call | Sound uses them | [ ] | [ ] |
| Bluetooth turned on or off during the call | Sound moves without the call dropping | [ ] | [ ] |
| Wired headphones plugged in and out | Sound moves | [ ] | [ ] |
| A normal phone call comes in | The person can choose. Taking it ends this call. The friend sees an ordinary ending | [ ] | [ ] |

**Already on another call when a ring comes**

- [ ] On a normal phone call: nothing breaks, and that call isn't cut off
- [ ] On a WhatsApp or FaceTime call: the same
- [ ] The friend only sees "Didn't line up this time"

## 5. Bad signal

- [ ] Airplane mode for 5 seconds during a call: shows "reconnecting", then recovers
- [ ] Airplane mode for more than 15 seconds: the call ends for both, with no blame
- [ ] Moving from Wi-Fi to mobile data during a call: recovers
- [ ] A very weak signal: shows a weak connection, and the screen doesn't jump around
- [ ] No internet when the ring is due: doesn't ring late, after the moment has passed

## 6. Both directions

- [ ] iPhone calls Android
- [ ] Android calls iPhone
- [ ] iPhone calls iPhone, if you can borrow one
- [ ] Android calls Android, if you can borrow one
- [ ] A daily ring reaches both phones within a few seconds of each other

## 7. Permissions

- [ ] Microphone refused: the app explains it, and the friend isn't left in a silent call
- [ ] Notifications refused on iPhone: calls still ring
- [ ] Notifications refused on Android: write down what happens
- [ ] The microphone is never on before answering or after the call. Watch for the orange dot on iPhone and the green dot on Android
- [ ] Neither phone ever asks for the camera
- [ ] Contacts (only with step 11 of the setup guide): the code arrives and fills in by itself, and a friend in the contacts shows up
- [ ] Contacts refused, and on iPhone "only some contacts": the app explains it, and "Share more contacts" works

- [ ] With the microphone off, Home says "Turn on your microphone", and tapping it opens the right place. It goes away after you allow it
- [ ] Answering with the microphone off: the call screen says why nobody can hear you

## 8. One person, two phones

- [ ] Both ring
- [ ] After answering on one, the other stops within a few seconds
- [ ] After signing out on one, only the other rings

## 9. Starting, closing and signing in

- [ ] iPhone, app fully closed and phone locked: "Decline" on the locked screen. Open the app right away. **It must not ring again for the same call**
- [ ] The same with the app in the background
- [ ] Tapping "Want to call back?" opens the friend's page, also when the app was closed
- [ ] Tapping "used your invite" opens Friends
- [ ] You stay signed in after closing the app, after restarting the phone, and after an update
- [ ] iPhone: delete the app, install it again. You have to sign in again
- [ ] Sign in with Apple, with the email hidden too. Sign in with Google
- [ ] Delete an account that used Apple. The app is gone from iPhone Settings > your name > Sign in with Apple
- [ ] A review account: it rings within two minutes, the practice friend picks up, "Keep talking?" works, and "Call now" works afterward

## 10. Seeing, hearing and reading

- [ ] VoiceOver: go through setup, Home, a friend's page and Settings. Everything has a name and the order makes sense
- [ ] VoiceOver during a call: it says "Connecting", "On the line", "Keep talking?" and how the call ended
- [ ] The largest text size, also under Accessibility: nothing is cut off, and every button can be reached
- [ ] Reduce Motion: nothing moves on its own
- [ ] Dark mode, a small iPhone, a large iPhone, and the app on an iPad (Apple's reviewers do that)

## The parts most likely to break

Look here first when something fails:

1. **A connected call with no sound on iPhone.** The system owns the sound and turns it on only after the app says it's connected. The code for this is in `apps/mobile/src/calling/real/media.ts`.
2. **The same call showing twice on iPhone.** The app can hear about a call from the database just before the push arrives. It waits 2.5 seconds for the push. The code is in `real/ui.ts`.
3. **Answering while the app is fully closed.** The app has to start, sign in and join within seconds.
4. **Android stopping the microphone** when a call is answered from the locked screen.

**Reading the logs:** for iPhone, open **Console** on your Mac, choose the phone, and search for `expo-callkit-telecom`. For Android, run `adb logcat | grep ExpoCallKitTelecom`.
