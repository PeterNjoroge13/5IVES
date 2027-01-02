import { brand } from './brand';

/**
 * The words behind Privacy, Terms and account deletion, in the app and on the website.
 * They describe what the code does. Someone qualified should read them before the app opens to the public.
 */
export interface LegalPage {
  title: string;
  parts: readonly (readonly [heading: string, text: string])[];
}
const mail = brand.supportEmail;

export const legalUpdated = 'January 2, 2027';
/** Turn off once the text has been checked. The pages say so while this is on. */
export const legalIsDraft = true;

export const legal: { privacy: LegalPage; terms: LegalPage; deletion: LegalPage; support: LegalPage } = {
  privacy: {
    title: 'Privacy',
    parts: [
      ['Your calls', 'Calls are never recorded or written down. We keep who talked, when, and for how long, so we can show your history. We also keep whether each person answered, which only the server can see.'],
      ['What we keep about you', "Your name, your username, your photo if you add one, your time zone, the hours you chose, your settings, your friends, any notes you write about them, your invites, and who you've blocked or reported. If you report someone, we keep their name, username and photo as they were at that moment, so we can look into it. We remember which conversation starters came up in your calls, so you don't get the same one twice. We also keep an address for each phone, so that it can ring. Apple or Google gives us your email when you sign in. Your friends never see it."],
      ['Your phone number', "Only if you add it. We text you a code to check that it's yours, and then keep its last two digits and a scrambled version that we can't turn back into a number. It lets people who already have your number find you. You can turn that off or remove it in Settings."],
      ['Your contacts', "Only if you ask us to look, and your phone asks you first. The phone numbers in your contacts are sent to our server, compared with people who are here, and not kept. The names stay on your phone. We never message your contacts."],
      ['Who sees you', "Your friends, people with a friend request between you, anyone you send an invite link to, and anyone who types your exact username or has your number in their contacts can see your name, username and photo. You can turn off the last two in Settings. There is no list of people to look through. Nobody can call you unless you say yes to them first."],
      ['The friends feed', "Your friends can see who you talked to, for how long, and how many weeks in a row, starting the next day. They also see how your talking time and streaks compare. Someone they aren't friends with is shown as \"a friend\", without a name. A call only appears if you're both in the feed. You can leave it in Settings. Then your past calls disappear from it too, and you don't see your friends' calls either."],
      ['What your friends never see', "If you decline, miss a call, take a break, choose fewer calls or change how often you're paired, your friends aren't told. Your notes are only for you."],
      ['Companies that help run this', 'Google Firebase stores the data and runs the server. LiveKit carries the sound during a call. Twilio texts the code to your phone number and keeps its own record of that. Apple and Google deliver the ring to your phone. We don\'t sell your data, and there are no ads or tracking.'],
      ['If the app breaks', 'It sends us a short technical report: what failed, the app version and the kind of phone. Your name and account are not in it. These reports are deleted after about a month.'],
      ['How long we keep it', 'Until you delete your account. Used invites and planning data are deleted after about two weeks. A username you give up is held for a month, so nobody can pose as you.'],
      ['Your choices', 'You can download your data or delete your account in Settings at any time.'],
      ['Age', `${brand.name} is for people who are 18 or older.`],
      ['Questions', `Write to ${mail}.`],
    ],
  },
  terms: {
    title: 'Terms',
    parts: [
      ['Who can join', 'You need to be 18 or older, and to use your own account.'],
      ['Be kind', "There is no tolerance for abuse or for objectionable content. Don't harass, threaten, or pretend to be someone else, and don't use names or photos that are sexual, hateful or not yours to share. You can block and report people from their page. We look at every report, take down what breaks these rules, and close the accounts of people who break them."],
      ['Recording', "The app doesn't record. Don't record a friend without asking them. In many places that's against the law."],
      ['Not for emergencies', `${brand.name} can't call emergency services. Use your phone for that.`],
      ['When things go wrong', "Calls depend on phones, networks and other companies, so we can't promise that every one gets through."],
      ['Leaving', 'You can delete your account at any time in Settings.'],
      ['Questions', `Write to ${mail}.`],
    ],
  },
  support: {
    title: 'Help',
    parts: [
      ["My phone didn't ring", `Check that ${brand.name} may use your microphone and send notifications in your phone's settings, that you aren't on a break, and that the hours you chose haven't passed. A ring also needs a friend who is free at the same time, so some days there isn't one.`],
      ["I can't hear my friend", 'Turn the volume up during the call, and try the speaker button. If you use a headset, check that it is the one connected. The app shows when the connection is weak.'],
      ['How do I stop the calls?', 'Open Settings and choose Take a break, for a day, a week or as long as you like. "Not today" on the home screen skips just today. Nobody is told.'],
      ['Someone is bothering me', "Open their page to block or report them. Blocking takes effect at once, they can't call you again, and they aren't told. We look at every report. If someone is in danger, call your local emergency number first."],
      ['Changing or deleting my account', 'You can change your name, photo, hours and username, download your data, and delete your account in Settings.'],
      ['Something else', `Write to ${mail}. A person reads it.`],
    ],
  },
  deletion: {
    title: 'Delete your account',
    parts: [
      ['In the app', 'Open Settings, choose Delete account, and confirm. It happens right away and can\'t be undone.'],
      ['Without the app', `Write to ${mail} from the email address you signed up with, and ask us to delete your account.`],
      ['What is deleted', 'Your profile, photo, phones, hours, settings, friends, notes, invites, recaps, username and phone number.'],
      ['What stays', "Your friends keep the dates and lengths of their own calls, without your name. If someone reported a problem, we keep the kind of problem and the date, without names or photos."],
    ],
  },
};
