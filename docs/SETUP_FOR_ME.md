# Setting up the real thing

You don't need any of this to try the app. `npm run demo` runs everything on your own computer with pretend phones and pretend sound.

This guide is for making real phones ring. It's written for someone with a Mac who hasn't done this before. Do the steps in order, because later ones need values from earlier ones. Plan on a few evenings, mostly spent waiting for accounts to be approved.

**What to expect:** the real calling code is written and type-checked, and the native projects generate correctly. It has never run on a phone. Expect to find problems the first time.

## What it costs

Checked on 2026-12-31. Some pages were read from saved copies up to about two months old, so look at the page again before you pay.

| What | Cost | Needed for |
|---|---|---|
| [Apple Developer Program](https://developer.apple.com/help/account/membership/program-enrollment/) | 99 USD a year | Ringing any iPhone |
| [Google Play Console](https://support.google.com/googleplay/android-developer/answer/6112435?hl=en) | 25 USD, once | Only the Play Store. Your own Android phone doesn't need it |
| [Firebase Blaze plan](https://firebase.google.com/pricing) | Pay for what you use, after a free amount every month | The backend. Cloud Functions don't run on the free Spark plan |
| [Cloud Scheduler](https://cloud.google.com/scheduler/pricing) | 3 jobs free per billing account, then 0.10 USD a month each | This app has exactly 3 |
| [Secret Manager](https://cloud.google.com/secret-manager/pricing) | 6 active secret versions free | This app has 3, or 5 with contacts |
| [LiveKit Cloud](https://livekit.com/pricing) | 0 USD on the Build plan, with 5,000 participant minutes a month | Call sound |
| [Twilio Verify](https://www.twilio.com/en-us/user-authentication-identity/pricing/verify) | About 0.06 USD for each person in the US who adds their number: 0.05 for a correct code and 0.0083 for the text. Other countries differ | Optional. Only for finding friends in contacts |
| [EAS builds](https://expo.dev/pricing) | 0 USD for up to 15 iPhone and 15 Android builds a month | Optional. You can build on your Mac instead |

A 5-minute call between two people uses 10 participant minutes, so LiveKit's free plan covers about 500 calls a month.

## Where the values go

Keep a private note with these as you collect them. Three places hold them:

- **App settings:** `apps/mobile/.env.local`. Copy it from `apps/mobile/.env.example`. These end up inside the app, so they are not secret.
- **Server settings:** `functions/.env`. Copy it from `functions/.env.example`.
- **Server secrets:** stored by Google with a command in step 7. Never write these in a file in this project.

Git ignores the first two files, and also `.p8` files and `google-services.json`. The repo is public, so run `git status` before every commit and make sure none of them is listed.

**Check as you go.** After steps 2, 3, 4 and 6, run this in the project's main folder:

```
npm run check-setup
```

It asks Firebase, LiveKit and Apple if your values work, and says what to fix. It changes nothing and rings no phone. It asks for the LiveKit key and Apple's `.p8` file, and doesn't save them.

---

## 1. Choose the name and the bundle ID

Do this first. The bundle ID is the app's permanent ID with Apple and Google. After the app is in a store, it can't change.

1. Settle the name. It's "5ives", with "5ives: Stay Connected" as the App Store listing name. You only find out if a listing name is free when you create the listing.
2. Open `packages/shared/src/brand.ts` and change:
   - `name` and `tagline`: what people see
   - `bundleId`: something only you would use, like `com.yourname.appname`. Use small letters and numbers, with no spaces or dashes
   - `scheme`: one lowercase word, used by links that open the app
   - `slug`: the name in lowercase with dashes
   - `supportEmail`: an address you read. Privacy, Terms and the website show it
   - `webOrigin`: leave it. The server's `WEB_ORIGIN` decides where invite links go
3. Save, then run `npm run typecheck` to make sure everything still works.

## 2. Create the Firebase project

Firebase is the server and the database.

1. Go to [console.firebase.google.com](https://console.firebase.google.com), sign in and create a project. You can turn Google Analytics off, because the app doesn't use it.
2. Write down the **Project ID**. It's often the name plus a few characters.
3. Upgrade to the **Blaze** plan. The link is at the bottom of the left menu. It asks for a card.
4. **Set a budget alert.** Go to **Settings > Usage and billing > Details & settings**, find **Budget alerts** and create one for all services. 10 USD, with alerts at 50% and 100%, is a sensible start.
   - An alert only sends an email. [It doesn't stop charges](https://firebase.google.com/docs/projects/billing/avoid-surprise-bills).
5. **Set a spend cap too.** On the same page, open **Service-level spend caps** and set one for **Cloud Functions**. This one [pauses the service](https://firebase.google.com/docs/projects/billing/spend-caps) for the rest of the month when it's reached. It is a preview feature, it can react several minutes late, and it doesn't cover the database. While paused, nobody's phone rings.
6. In the left menu, open **Firestore Database** and create a database:
   - Edition: **Standard**
   - Location: one in the central US, such as `nam5` or `us-central1`, because the server code runs in `us-central1`. The location can't change later
   - Start in **production mode**
7. Go to **Settings > Project settings > General > Your apps**. Press the web icon (`</>`), type any nickname, and don't tick Hosting. It shows a block of settings. Copy four of them into `apps/mobile/.env.local`:

| Firebase shows | Put it in |
|---|---|
| `apiKey` | `EXPO_PUBLIC_FIREBASE_API_KEY` |
| `authDomain` | `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN` |
| `projectId` | `EXPO_PUBLIC_FIREBASE_PROJECT_ID` |
| `appId` | `EXPO_PUBLIC_FIREBASE_APP_ID` |

## 3. Create the LiveKit account

LiveKit carries the sound between two phones.

1. Sign up at [cloud.livekit.io](https://cloud.livekit.io) and create a project.
2. Copy the project URL. It starts with `wss://`. Put it in `functions/.env` as `LIVEKIT_URL`.
3. Go to **Settings > API keys** and create a key. You get an **API key** and an **API secret**. Put both in your private note. They are used in step 7.

You'll come back here in step 8.

## 4. Set up Apple

1. Join the [Apple Developer Program](https://developer.apple.com/programs/enroll/). Your Apple Account needs two-factor authentication. Use your real legal name, because a nickname delays approval. The App Store shows that name as the seller.
2. At [developer.apple.com/account](https://developer.apple.com/account), find **Membership details**. Copy the **Team ID** into `functions/.env` as `APNS_TEAM_ID`.
3. Open **Certificates, Identifiers & Profiles > Identifiers** and press **+**. Choose **App IDs**, then **App**.
   - Bundle ID: choose **Explicit** and type the same one as in `brand.ts`
   - Tick **Push Notifications** and **Sign In with Apple**
   - Put the bundle ID in `functions/.env` as `APNS_BUNDLE_ID` too
4. Open **Keys** and press **+** to make the key that rings iPhones:
   - Give it any name and tick **Apple Push Notification service (APNs)**
   - Press **Configure**. If it asks for an environment, choose the one that covers both sandbox and production. Choose **Team Scoped**
   - Press **Continue**, **Confirm**, then **Download**. [You can only download it once](https://developer.apple.com/help/account/keys/create-a-private-key)
   - Copy the **Key ID** into `functions/.env` as `APNS_KEY_ID`
   - Keep the `.p8` file somewhere safe, outside this project

Older guides talk about a "VoIP certificate". You don't need one. This key also works for call pushes.

## 5. Set up Android

1. In Firebase, go to **Project settings > General > Your apps > Add app** and choose Android.
2. For the package name, use the bundle ID from `brand.ts`.
3. Download `google-services.json` and put it in `apps/mobile/`. The app builds without it, but then Android phones can't ring.
4. Skip the rest of Firebase's instructions. The project already does those parts.

There is no Android key to set. The server is allowed to send because it belongs to the same Firebase project.

## 6. Turn on sign-in

In Firebase, open **Authentication > Sign-in method**.

**Apple**

1. Choose Apple and turn it on.
2. To let the app cut its link with Apple when someone deletes their account, Firebase also needs a Services ID, your Team ID, and a second `.p8` key with **Sign In with Apple** ticked. Firebase's page shows where each goes, and [its guide](https://firebase.google.com/docs/auth/ios/apple) has the steps. You can leave this until you publish.

**Google**

1. Choose Google and turn it on. Pick a support email.
2. Open its **Web SDK configuration** and copy the **Web client ID** into `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`.
3. For iPhone: go to **Project settings > Your apps > Add app**, choose Apple, and type your bundle ID. Download `GoogleService-Info.plist` and open it in a text editor. Copy the value after `CLIENT_ID` into `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`. You don't need the file for anything else.
4. For Android: Google also needs to know which computer signed the app. After your first Android build in step 9, run this in `apps/mobile`:
   ```
   keytool -list -v -keystore android/app/debug.keystore -alias androiddebugkey -storepass android
   ```
   Copy the line that starts with `SHA1`. In Firebase, open your Android app's settings and press **Add fingerprint**. Then download `google-services.json` again.

   Without this, Google sign-in on Android fails with `DEVELOPER_ERROR`. Google Play signs the app again with its own key, so once it's there, add that SHA-1 too. It's in Play Console under **App signing**.

## 7. Put the server online

Run everything from the project's main folder. The project already includes the Firebase tool, so `npx firebase` works without installing anything.

1. Finish `functions/.env`:

| Setting | Value |
|---|---|
| `PUSH_MODE` | `real` |
| `ROOMS_MODE` | `livekit` |
| `WEB_ORIGIN` | `https://YOUR-PROJECT-ID.web.app`, or your own domain once it's connected to Firebase Hosting. No slash at the end |
| `APNS_KEY_ID`, `APNS_TEAM_ID`, `APNS_BUNDLE_ID` | From step 4 |
| `APNS_ENV` | `sandbox` for an app you put on the phone with Xcode. `production` for TestFlight, the App Store and EAS |
| `LIVEKIT_URL` | From step 3 |

2. Sign in:
   ```
   npx firebase login
   ```
3. Save the three secrets. Replace `YOUR-PROJECT-ID` everywhere.
   ```
   npx firebase functions:secrets:set APNS_PRIVATE_KEY --project YOUR-PROJECT-ID --data-file /path/to/AuthKey_XXXXXXXXXX.p8
   npx firebase functions:secrets:set LIVEKIT_API_KEY --project YOUR-PROJECT-ID
   npx firebase functions:secrets:set LIVEKIT_API_SECRET --project YOUR-PROJECT-ID
   ```
   The last two ask you to paste the value. Nothing appears while you paste. That's normal.
4. Deploy. (`npm run deploy -- --project YOUR-PROJECT-ID` does the same with checks before and after. The first time, the plain command is easier to follow.)
   ```
   npx firebase deploy --project YOUR-PROJECT-ID --only firestore:rules,firestore:indexes,functions,hosting
   ```
   - The first time takes several minutes. It may ask to turn on some Google services. Say yes.
   - If it fails with a message about permissions right after turning something on, wait five minutes and run it again.
   - If it asks how long to keep old container images, 1 day is fine.
5. In the Firebase console, open **Functions**. You should see a list, including `answerCall` and `minuteJob`. Open the logs and check that `minuteJob` runs every minute without errors.
6. In **Firestore Database > Indexes**, wait until everything says **Enabled**.
7. Run `npm run smoke -- --project YOUR-PROJECT-ID`. Every line should say `ok`. Do this after every deploy.

This also puts a small website at `https://YOUR-PROJECT-ID.web.app`, with invite pages, Privacy, Terms and how to delete an account.

The server deletes old planning data by itself. There is nothing to set up for that.

Always include `--project`. Without it, the commands use the pretend project from the demo.

## 8. Tell LiveKit where the server is

The server trusts LiveKit's word on who is really connected, so calls won't start properly without this.

1. In the Firebase console, open **Functions** and copy the address of `livekitWebhook`.
2. In LiveKit, go to **Settings > Webhooks > Create new webhook**. Paste the address. For **Signing API key**, choose the same key as in step 3.
3. Open the webhook's **Actions** and choose **Send a test event**. It should be delivered. A 401 means the signing key doesn't match. A 404 means `ROOMS_MODE` isn't `livekit`.

## 9. Put the app on your phones

First, set these in `apps/mobile/.env.local`:

```
EXPO_PUBLIC_BACKEND=live
EXPO_PUBLIC_CALL_UI=system
EXPO_PUBLIC_CALL_MEDIA=livekit
```

Expo Go, the app from the store, can't run this project. It needs its own build. There are two ways.

### Option A: build on your Mac (free, good for the first try)

You need about 60 GB of free space for both tools together, which is a rough guess and not an official number.

**iPhone**

1. Install Xcode from the Mac App Store. Open it once and let it finish installing.
2. In **Xcode > Settings > Accounts**, add your Apple Account.
3. On the iPhone, turn on **Settings > Privacy & Security > Developer Mode**. This option appears after the phone has been connected to a Mac with Xcode.
4. Connect the phone with a cable and tap **Trust**.
5. Run:
   ```
   cd apps/mobile
   npx expo run:ios --device
   ```
6. If it stops because of signing, open the `.xcworkspace` file in `apps/mobile/ios` with Xcode. Click the project name at the top left, open **Signing & Capabilities**, and choose your team. Then run the command again.

**Android**

1. Follow [Expo's setup page](https://docs.expo.dev/get-started/set-up-your-environment/) for Android Studio. Choose Android, a physical device, a development build, and a local build. It lists the right Java and Android versions.
2. On the phone, go to **Settings > About phone** and tap **Build number** seven times. Then turn on **USB debugging** in **Developer options**.
3. Connect the phone with a cable and accept the message on its screen.
4. Run:
   ```
   cd apps/mobile
   npx expo run:android --device
   ```

These builds load the app's code from your Mac, so the Mac has to be on and on the same Wi-Fi. For a version that works anywhere, which you need for the tests in `DEVICE_TESTING.md`, add `--configuration Release` on iPhone or `--variant release` on Android.

After you change anything in `brand.ts` or `app.config.ts`, run `npx expo prebuild --clean` before building again.

### Option B: build with EAS (no Xcode needed)

[EAS](https://docs.expo.dev/build/introduction/) builds the app on Expo's computers and gives you a link to install it. The free plan has a monthly limit, and you wait in a queue. You still need the paid Apple account for an iPhone.

1. Create an account at [expo.dev](https://expo.dev).
2. In `apps/mobile`, run `npx eas-cli login`, then `npx eas-cli init`. It creates a project and shows an ID. Add it to `.env.local` as `EAS_PROJECT_ID`.
3. `eas.json` is already there, with a `preview` profile for your own phones and a `production` one for TestFlight and the App Store.
4. EAS can't see the files Git ignores, so give it the values. On expo.dev, open your project's **Environment variables** and add every `EXPO_PUBLIC_` value and `EAS_PROJECT_ID`. Add `google-services.json` as a **file** variable called `GOOGLE_SERVICES_JSON`.
5. Run `npx eas-cli device:create` and open the link on your iPhone to register it.
6. Run `npx eas-cli build --profile preview --platform all`.

Set `APNS_ENV=production` in `functions/.env` for these builds and deploy again.

### One setting covers all iPhones

`APNS_ENV` is a single setting. If one iPhone got the app from Xcode and another from TestFlight or EAS, only one of them will ring. Use the same kind of build on every iPhone while testing.

## 10. Make invite links open the app

Optional. Without it, a link opens the website, which has an "Open in the app" button.

1. Copy `site/.env.example` to `site/.env` and fill in your Apple **Team ID** and the Android **SHA-256** fingerprint. The `keytool` command in step 6 shows it, right under `SHA1`.
2. Set `APP_LINK_DOMAIN=YOUR-PROJECT-ID.web.app` in `apps/mobile/.env.local`.
3. In Apple's **Identifiers**, open your app and tick **Associated Domains**.
4. Deploy again, then run `npx expo prebuild --clean` and build the app again.

## 11. Find friends in contacts

Optional. Usernames and invite links work without it, and the app hides it until you do this. Someone who adds their phone number gets a code by text, and each text costs money. Leave this until the first calls work.

1. Create an account at [twilio.com](https://www.twilio.com) and open **Verify > Services > Create new**. Turn on **SMS** only. Its name appears in the text.
2. In Twilio, allow texts only to the countries your friends live in. Look for **Geo permissions** under Verify. This is the best protection against someone running up a bill.
3. Add these to `functions/.env`:

| Setting | Value |
|---|---|
| `TEXTS_MODE` | `twilio` |
| `TWILIO_ACCOUNT_SID` | On Twilio's first page. Starts with `AC` |
| `TWILIO_VERIFY_SERVICE_SID` | On the Verify service's page. Starts with `VA` |
| `TEXTS_PER_DAY` | The most texts for everyone together in a day. 200 if you leave it out |

4. Save two more secrets. The first is the **Auth Token** from Twilio. For the second, run `openssl rand -hex 32` and paste what it prints. Keep a copy somewhere safe, because changing it later means everyone has to add their number again.
   ```
   npx firebase functions:secrets:set TWILIO_AUTH_TOKEN --project YOUR-PROJECT-ID
   npx firebase functions:secrets:set PHONE_KEY --project YOUR-PROJECT-ID
   ```
5. Deploy again, as in step 7.
6. Set `EXPO_PUBLIC_CONTACTS=on` in `apps/mobile/.env.local`, run `npx expo prebuild --clean`, and build the app again.

A Twilio trial account only texts numbers you have added there yourself. That's enough for your own phones.

## 12. Test

1. Open the app on each phone, sign in, and say yes to notifications and the microphone.
2. Send a test ring to one phone. `DEVICE_TESTING.md` shows how.
3. Make a real call between two phones, then work through the rest of the checklist.

---

## Before you publish

None of this is needed to use the app with your own phones.

**Both stores**

- **Privacy policy and terms.** Both stores need a public link. Yours is `https://YOUR-PROJECT-ID.web.app/privacy`. The text describes what the app really does, but nobody qualified has checked it, so the pages say "Draft". Once someone has, set `legalIsDraft` to `false` in `packages/shared/src/legal.ts`.
- **Deleting an account.** Apple requires a way to [delete the account inside the app](https://developer.apple.com/support/offering-account-deletion-in-your-app). It's in Settings.
- **Safety.** Blocking, reporting and closing accounts are built in. Someone has to read the reports. [RUNNING](RUNNING.md) shows how to get an email for each one.
- **Store links.** When the app has store pages, put them in `appStoreUrl` and `playStoreUrl` in `brand.ts`. The invite page then stops saying "Coming soon".

**What the stores ask about data.** Answer for what is switched on. With everything on, the app collects these, all linked to the person, none for tracking or ads, and all to make the app work:

| Kind | What it is |
|---|---|
| Name, email address, user ID | Profile, sign-in, username |
| Phone number | Only if they add it. It's checked by text, and stored as two digits and a scrambled version |
| Contacts | Phone numbers only, when they ask. Compared once and not kept. Google calls this "processed ephemerally". Apple's exception for data that isn't kept is narrow, so the safe answer there is to declare Contacts |
| Photos | Only the picture they choose |
| Other content | Notes, reports, call history |
| Crash data | Not linked to the person |

**Apple**

- **Contacts.** Apple [doesn't allow](https://developer.apple.com/app-store/review/guidelines/) building a database from contacts, or messaging them in bulk. The app does neither: numbers aren't kept, and people are asked one at a time. Say so in the review notes.
- Apps with Google sign-in generally have to offer Sign in with Apple too. Keep both.
- Apple also asks apps to cut the link with Apple when an account is deleted. The app does this, and needs the Services ID and second key from step 6 to be in Firebase.
- You'll be asked about encryption. [EXPORT_AND_LEGAL](app-store/EXPORT_AND_LEGAL.md) says what is true about the app. The answer is yours.

**Google**

- **Full-screen calls.** In Play Console, open **App content** and fill in the [full-screen intent declaration](https://support.google.com/googleplay/android-developer/answer/13392821?hl=en). Choose the option about receiving calls. Without approval, Android 14 and later may show calls as a banner until the person allows more.
- **Contacts.** Only if you turned on step 11. Google wants [a declaration](https://support.google.com/googleplay/android-developer/answer/16935362?hl=en) for the contacts permission, and it's required from January 27, 2027. Choose friend matching. Explain that the app compares all contacts to show which friends are here, which picking one contact can't do.
- **Foreground service.** On the same page, declare the **phone call** type. Google asks for a short video of a call being started.
- **Deleting an account.** Google wants the in-app option and also [a web page](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en) where people can ask for deletion without the app. Yours is `https://YOUR-PROJECT-ID.web.app/delete-account`.
- **Testers.** A personal account created after 13 November 2023 needs [12 testers for 14 days in a row](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en-GB) before it can publish.
- **Sign-in.** Play signs the app with its own key. Copy that key's SHA-1 from Play Console into Firebase, or Google sign-in will fail for people who install from the store.

## From a working build to the App Store

Do this after the first real calls work. Everything you paste or upload is in [`docs/app-store/`](app-store/).

1. **Reviewers' sign-in.** In Firebase, open **Authentication > Sign-in method** and turn on **Email/Password**. Leave "Email link" off. Only the review accounts can use it, because the server turns everyone else away. Then run:
   ```
   npm run admin -- --project YOUR-PROJECT-ID review-open 30 YOUR-DOMAIN
   ```
   Keep the passwords in your private note. Sign in with the first one on a real iPhone and check that it rings within two minutes.
2. **Ask the project what is missing.** `npm run preflight` lists it. It should end with "Ready to build".
3. **Deploy** with `APNS_ENV=production`: `npm run deploy -- --project YOUR-PROJECT-ID`. It checks your settings, runs the tests, deploys, and looks at the result from outside. Add `--dry-run` to only see what it would do.
4. **Make the app in App Store Connect.** Go to [appstoreconnect.apple.com](https://appstoreconnect.apple.com) > **Apps** > **+**. Choose iOS, your bundle ID, and any SKU, such as `app-1`. The name is in [LISTING](app-store/LISTING.md).
5. **Build and upload.** One of:
   - **EAS:** in `apps/mobile`, run `npx eas-cli build --profile production --platform ios`, then `npx eas-cli submit --platform ios`. It makes the certificates for you and counts the build number.
   - **Your Mac:** in `apps/mobile`, run `npx expo prebuild --platform ios --clean` with your `.env.local` in place. Open the `.xcworkspace` in `ios`. Under **Signing & Capabilities**, tick **Automatically manage signing** and choose your team. Choose **Any iOS Device** at the top, then **Product > Archive**, then **Distribute App > App Store Connect**. For each new upload of the same version, raise `APP_BUILD_NUMBER` and run prebuild again. Apple needs Xcode 26 or later.
6. **TestFlight.** The build shows up after some minutes. Answer the encryption question. Add yourself under **Internal Testing**, install it with the TestFlight app, and go through [DEVICE_TESTING](DEVICE_TESTING.md). Up to 100 people on your team can test with no review. Friends outside your team need a short review first.
7. **Fill in the listing:** texts and age rating from [LISTING](app-store/LISTING.md), data questions from [PRIVACY_ANSWERS](app-store/PRIVACY_ANSWERS.md), the reviewer's notes from [REVIEW_NOTES](app-store/REVIEW_NOTES.md), and the pictures.
8. **Submit for review.** Choose **Manually release this version**, so nothing goes live while you're asleep. After approval, run `review-close`.

## Known gaps

- **Someone who installs the app from an invite has to open the link again.** The stores don't pass it along. The invite page tells them.
- **Fake apps.** Firebase App Check, which proves a request comes from the real app, needs Firebase's native library and isn't set up. Every request still needs a sign-in, is checked, and is limited.
- **Contact names and numbers have only been read from a pretend address book.** Try it on both phones.
- **Nothing native has run on a phone.**

## If something goes wrong

| You see | Try |
|---|---|
| `BadDeviceToken` in the logs or the test script | `APNS_ENV` is the wrong one of the two. Change it and deploy again |
| `InvalidProviderToken` | The Key ID, Team ID or `.p8` file don't belong together |
| `TopicDisallowed` | `APNS_BUNDLE_ID` isn't exactly the app's bundle ID, or the key isn't Team Scoped |
| `... is not set` in the function logs | That setting is missing from `functions/.env`, or the secret wasn't saved. Fix it and deploy again |
| CocoaPods can't find `LiveKitWebRTC` | Run `npx expo prebuild --clean`, then build again |
| The app says the local stand-ins only work with the emulators | Set the three values at the start of step 9 |
| `DEVELOPER_ERROR` when signing in with Google on Android | The SHA-1 from step 6 is missing in Firebase, or belongs to another key |
| Android never rings | Check that `google-services.json` was in `apps/mobile` when you built |
