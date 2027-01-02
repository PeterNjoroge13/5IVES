import { addDays, AVAILABILITY_PRESETS, everyDay, localDate, NO_FEED, type CallDoc, type Feed, type FriendshipDoc, type RecapDoc, type UserDoc } from '@app/shared';
import type { ReactNode } from 'react';
import type { Friend } from '../../lib/data';
import { ids } from '../../lib/testIds';
import { AppleMark, GoogleMark, Button, Confirm, ErrorScreen, Loading, Screen, Txt } from '../../ui';
import { UpdateView } from '../UpdateGate';
import { AfterCallView } from '../call/AfterCallView';
import { IncomingView } from '../call/IncomingView';
import { InCallView, type InCallState } from '../call/InCallView';
import { AddFriendView } from '../find/AddFriendView';
import { ContactsView, type Step } from '../find/ContactsView';
import { FindableView } from '../find/FindableView';
import { FeedSettingsView } from '../feed/FeedSettingsView';
import { FeedView } from '../feed/FeedView';
import { FriendsView } from '../friends/FriendsView';
import { FriendView } from '../friends/FriendView';
import { ReportView } from '../friends/ReportView';
import type { HomeState } from '../home/homeState';
import { HomeView } from '../home/HomeView';
import { InviteFriendsView } from '../invite/InviteFriendsView';
import { InviteLandingView, type Landing } from '../invite/InviteLandingView';
import { RecapView } from '../recap/RecapView';
import { BlockedView, DeleteAccountView, LegalView, LookView, RhythmView, TimeZoneView } from '../settings/pages';
import { PauseView, SettingsView } from '../settings/SettingsView';
import { HoursView } from '../setup/HoursView';
import { PermissionsView } from '../setup/PermissionsView';
import { ProfileView } from '../setup/ProfileView';
import { LiveSignInView, LocalSignInView, ReviewSignInView } from '../setup/SignInView';
import { WelcomeView } from '../setup/WelcomeView';

/** Every screen in every state, from made-up data. Local only. Open /dev/gallery?show=<name>. */
const none = () => undefined;
const soon = async () => undefined;
const free = async () => ({ free: true, ideas: [] });
const NOW = Date.now();
const DAY = 86_400_000;
const zone = 'America/New_York';

const friendship = (days: number | null, calls: number, weekStreak = 0): FriendshipDoc => ({
  members: ['me', 'x'], status: 'accepted', requestedBy: 'me', createdAt: NOW - 90 * DAY,
  lastTalkedAt: days === null ? null : NOW - days * DAY, totalCalls: calls, totalSeconds: calls * 331, weekStreak,
  lastStreakWeek: weekStreak ? '2099-W01' : null,
});
const friend = (uid: string, name: string, f: FriendshipDoc): Friend => ({ uid, name, photoURL: null, friendship: f, frequency: 'normal' });
const marcus = friend('demo-marcus', 'Marcus Reyes', friendship(24, 14, 3));
const friends = [
  friend('demo-lena', 'Lena Park', friendship(null, 0)),
  marcus,
  friend('demo-wanjiru', 'Wanjiru Kamau', friendship(9, 6)),
  friend('demo-tom', 'Tom Lindqvist', friendship(1, 21, 5)),
];
const priya = { ...friend('demo-priya', 'Priya Nair', { ...friendship(null, 0), status: 'pending' }), username: 'priya' };
const person = (uid: string) => ({ name: [...friends, priya].find((f) => f.uid === uid)?.name ?? 'Your friend', photoURL: null });
const me: UserDoc = {
  username: 'maya', phone: { end: '42', country: 'US' },
  displayName: 'Maya Okafor', photoURL: null, timeZone: zone, createdAt: NOW, availability: AVAILABILITY_PRESETS.evenings,
  ringsPaused: false, pausedUntil: null, skipDate: null, onboardingComplete: true, isAdultConfirmed: true, hasDevice: true, notificationsEnabled: true, plan: 'free',
};

const home = (state: HomeState, extra: Partial<Parameters<typeof HomeView>[0]> = {}) => (
  <HomeView state={state} person={person} friends={friends} possible={friends} hours="Every day, 6 pm to 9 pm" requestCount={0} recapMonth={null} now={NOW} zone={zone} on={{ invite: none, editHours: none, resume: none, skip: none, callBack: none, openFriend: none, openRequests: none, openRecap: none, turnOn: none }} {...extra} />
);

const base: CallDoc = {
  members: ['me', 'demo-marcus'], kind: 'daily', status: 'active', startedBy: null, ringingAt: NOW, ringExpiresAt: NOW, connectDeadline: null,
  connectedAt: NOW - 68_000, promptAt: NOW + 202_000, endsAt: NOW + 232_000, warnAt: null, endedAt: null, extended: false, roomName: '', durationSeconds: 0,
  counted: false, outcome: null, gapDays: null, streakAfter: null,
};
const face = { uid: marcus.uid, name: marcus.name, photoURL: null };
const inCall = (s: Partial<InCallState>, call: Partial<CallDoc> = {}) => (
  <InCallView friend={face} now={Date.now()} level={0.7} state={{ phase: 'active', quality: 'good', muted: false, speaker: false, voted: false, error: null, call: { ...base, ...call }, ...s }} onStarter={none} onKeepTalking={none} onMute={none} onSpeaker={none} onHangUp={none} />
);
const asking = { connectedAt: NOW - 278_000, promptAt: NOW - 8000, endsAt: NOW + 22_000 };
const extended = { connectedAt: NOW - 754_000, extended: true, promptAt: null, endsAt: NOW + 2_800_000, warnAt: NOW + 2_700_000 };
const after = (call: Partial<CallDoc>, canTryElse = false, error?: string, more: Partial<Parameters<typeof AfterCallView>[0]> = {}) => <AfterCallView friend={face} call={{ ...base, gapDays: 3, ...call }} canTryElse={canTryElse} error={error} onNote={soon} onDone={none} onTryElse={none} {...more} />;

const recap: RecapDoc = {
  uid: 'me', month: '2026-12', createdAt: NOW, totalCalls: 17, totalSeconds: 8520,
  people: [
    { uid: 'demo-tom', displayName: 'Tom Lindqvist', calls: 7, seconds: 3900 },
    { uid: 'demo-marcus', displayName: 'Marcus Reyes', calls: 5, seconds: 2400 },
    { uid: 'demo-wanjiru', displayName: 'Wanjiru Kamau', calls: 3, seconds: 1320 },
    { uid: 'demo-lena', displayName: 'Lena Park', calls: 2, seconds: 900 },
  ],
  peopleUids: [], mostCalled: 'demo-tom', longestGap: { uid: 'demo-lena', displayName: 'Lena Park', days: 43 },
};
const landing = (l: Landing, signedIn = false) => <InviteLandingView landing={l} signedIn={signedIn} stores onAccept={none} onHome={none} onRetry={none} />;
const invite = (p: Partial<Parameters<typeof InviteFriendsView>[0]>) => <InviteFriendsView link="https://example.com/i/k7Qm2xVw9pRt4LsZ" setup canShare canCopy shared={false} onShare={none} onCopy={none} onRetry={none} onDone={none} onContacts={none} {...p} />;
const friendsView = (p: Partial<Parameters<typeof FriendsView>[0]>) => <FriendsView friends={friends} requests={[]} waitingOn={[]} now={NOW} zone={zone} onOpen={none} onInvite={none} onRespond={none} onReport={none} onTakeBack={none} {...p} />;

const sam = { displayName: 'Sam Rivera', photoURL: null, tint: null, username: 'sam.rivera' };
const contacts = (step: Step) => <ContactsView step={step} region="US" on={{ next: none, send: soon, confirm: soon, change: none, look: soon, ask: soon, invite: none, settings: none, more: none, back: none }} />;

const ago = (days: number) => addDays(localDate(NOW, zone), -days);
const feed: Feed = {
  on: true,
  days: [
    { date: ago(1), items: [{ a: 'demo-tom', b: 'demo-wanjiru', minutes: 22, weeks: 6 }, { a: 'me', b: 'demo-marcus', minutes: 5, weeks: 3 }] },
    { date: ago(2), items: [{ a: 'demo-lena', b: null, minutes: 5, weeks: 0 }] },
    { date: ago(4), items: [{ a: 'demo-marcus', b: 'demo-tom', minutes: 13, weeks: 2 }, { a: 'demo-wanjiru', b: null, minutes: 1, weeks: 4 }] },
  ],
  time: [{ uid: 'demo-tom', minutes: 96 }, { uid: 'me', minutes: 71 }, { uid: 'demo-marcus', minutes: 44 }, { uid: 'demo-wanjiru', minutes: 44 }, { uid: 'demo-lena', minutes: 10 }],
  streaks: [{ a: 'demo-tom', b: 'demo-wanjiru', weeks: 6 }, { a: 'me', b: 'demo-marcus', weeks: 3 }, { a: 'demo-marcus', b: 'demo-tom', weeks: 2 }],
};
const feedView = (f: Feed | null, more: Partial<Parameters<typeof FeedView>[0]> = {}) => <FeedView feed={f} uid="me" me={{ name: 'Maya Okafor', photoURL: null, tint: 2 }} person={person} now={NOW} zone={zone} onRetry={none} onTurnOn={none} onSettings={none} onOpen={none} {...more} />;

export const GALLERY: Record<string, () => ReactNode> = {
  welcome: () => <WelcomeView onStart={none} />,
  'sign-in': () => <LocalSignInView people={[...friends, priya].map((f) => ({ uid: f.uid, name: f.name, timeZone: zone }))} onPick={soon} onNew={soon} onBack={none} />,
  you: () => <ProfileView setup uid="new" initial={{ name: '', photoURL: null, username: '' }} pickPhoto={async () => null} checkUsername={free} onSave={none} onBack={none} />,
  'you-filled': () => <ProfileView setup uid="demo-maya" initial={{ name: 'Maya', photoURL: null, username: 'maya' }} pickPhoto={async () => null} checkUsername={free} onSave={none} onBack={none} />,
  hours: () => <HoursView setup zone="New York" initial={AVAILABILITY_PRESETS.evenings} onSave={soon} onBack={none} />,
  'hours-custom': () => <HoursView setup={false} zone="New York" initial={{ ...everyDay('18:30', '21:00'), wed: [], fri: [{ start: '12:00', end: '14:00' }, { start: '22:00', end: '01:00' }] }} onSave={soon} onBack={none} />,
  permissions: () => <PermissionsView ask={async () => ({ notifications: false, microphone: true })} onNext={none} onOpenSettings={none} />,
  'permissions-refused': () => <PermissionsView initial={{ notifications: false, microphone: true }} ask={async () => ({ notifications: false, microphone: true })} onNext={none} onOpenSettings={none} />,
  'invite-setup': () => invite({}),
  'invite-error': () => invite({ link: null, error: "That didn't work. Check your connection and try again.", setup: false }),
  'home-waiting': () => home({ kind: 'waiting' }),
  'home-some-day': () => home({ kind: 'waiting', someDay: true }),
  'home-one-friend': () => home({ kind: 'waiting' }, { friends: [marcus], possible: [marcus] }),
  'home-no-friends': () => home({ kind: 'noFriends', waitingOn: 0 }, { friends: [] }),
  'home-almost': () => home({ kind: 'noFriends', waitingOn: 1 }, { friends: [] }),
  'home-no-hours': () => home({ kind: 'noHours' }),
  'home-hours-over': () => home({ kind: 'hoursOver' }),
  'home-talked': () => home({ kind: 'talked', friendUid: 'demo-tom', seconds: 300 }),
  'home-missed': () => home({ kind: 'missed', friendUid: 'demo-marcus', canCallBack: true }),
  'home-microphone-off': () => home({ kind: 'waiting' }, { off: 'microphone' }),
  'home-missed-error': () => home({ kind: 'missed', friendUid: 'demo-marcus', canCallBack: true }, { error: "They can't be reached right now. Try another time." }),
  'home-paused': () => home({ kind: 'paused', until: NOW + 7 * DAY }),
  'home-paused-forever': () => home({ kind: 'paused', until: null }),
  'home-skipping': () => home({ kind: 'skipping' }),
  'home-news': () => home({ kind: 'waiting' }, { requestCount: 1, recapMonth: 'December' }),
  feed: () => feedView(feed),
  'feed-board': () => feedView(feed, { start: 'board' }),
  'feed-empty': () => feedView({ ...feed, days: [], time: [], streaks: [] }),
  'feed-off': () => feedView(NO_FEED),
  'feed-error': () => feedView(null, { error: "That didn't work. Check your connection and try again." }),
  'feed-settings': () => <FeedSettingsView on onToggle={soon} onBack={none} />,
  friends: () => friendsView({ requests: [priya], waitingOn: [friend('demo-ada', 'Ada Bello', { ...friendship(null, 0), status: 'pending' })] }),
  'friends-empty': () => friendsView({ friends: [] }),
  friend: () => <FriendView friend={{ ...marcus, note: 'How did the move to Denver go?' }} now={NOW} zone={zone} onBack={none} onCall={none} onFrequency={none} onNote={soon} onRemove={soon} onBlock={soon} onReport={none} />,
  'friend-new': () => <FriendView friend={friends[0] as Friend} callError="They can't be reached right now. Try another time." now={NOW} zone={zone} onBack={none} onCall={none} onFrequency={none} onNote={soon} onRemove={soon} onBlock={soon} onReport={none} />,
  report: () => <ReportView name="Marcus Reyes" onSend={soon} onBlock={soon} onBack={none} />,
  'report-sent': () => <ReportView name="Marcus Reyes" sent onSend={soon} onBlock={soon} onBack={none} />,
  incoming: () => <IncomingView friend={face} onAnswer={none} onDecline={none} />,
  'incoming-long-name': () => <IncomingView friend={{ ...face, name: 'Oluwaseunfunmi Adebayo' }} error="That didn't work. Check your connection and try again." onAnswer={none} onDecline={none} />,
  'call-outgoing': () => inCall({ phase: 'outgoing', call: null }),
  'call-getting': () => inCall({ phase: 'getting' }),
  'call-connecting': () => inCall({ phase: 'connecting' }),
  'call-active': () => inCall({}),
  'call-note': () => <InCallView friend={face} note="How did the move to Denver go?" now={NOW} state={{ phase: 'active', quality: 'good', muted: false, speaker: false, voted: false, error: null, call: base }} onStarter={none} onKeepTalking={none} onMute={none} onSpeaker={none} onHangUp={none} />,
  'call-starter': () => inCall({}, { starter: 10 }),
  'call-muted': () => inCall({ muted: true, speaker: true }),
  'call-weak': () => inCall({ quality: 'weak' }),
  'call-reconnecting': () => inCall({ quality: 'reconnecting' }),
  'call-prompt': () => inCall({}, asking),
  'call-got-it': () => inCall({ voted: true }, asking),
  'call-extended': () => inCall({ voted: true }, extended),
  'call-last-minute': () => inCall({ voted: true }, { ...extended, connectedAt: NOW - 3_550_000, warnAt: NOW - 1000, endsAt: NOW + 50_000 }),
  'call-ending': () => inCall({ phase: 'ending' }),
  'after-talked': () => after({ status: 'ended', outcome: 'talked', durationSeconds: 300, counted: true, streakAfter: 4 }),
  'after-talked-first': () => after({ status: 'ended', outcome: 'talked', durationSeconds: 300, counted: true, streakAfter: 1, gapDays: null }),
  'after-talked-five': () => after({ status: 'ended', outcome: 'talked', durationSeconds: 754, counted: true, streakAfter: 5 }, false, undefined, { note: 'How did the move to Denver go?', together: { totalCalls: 25, totalSeconds: 9000 } }),
  'after-talked-gap': () => after({ status: 'ended', outcome: 'talked', durationSeconds: 300, counted: true, streakAfter: 1, gapDays: 43 }),
  'after-talked-short': () => after({ status: 'ended', outcome: 'talked', durationSeconds: 20 }),
  'after-missed': () => after({ status: 'missed', outcome: 'didntLineUp' }, true),
  'after-missed-simple': () => after({ status: 'missed', outcome: 'didntLineUp' }),
  'after-nobody-free': () => after({ status: 'missed', outcome: 'didntLineUp' }, false, 'Nobody else is free right now. Maybe tomorrow.'),
  recap: () => <RecapView recap={recap} others={[{ ...recap, month: '2026-11', totalCalls: 9 }]} photoOf={() => null} onOpen={none} onBack={none} />,
  'recap-one': () => <RecapView recap={{ ...recap, totalCalls: 1, totalSeconds: 300, people: recap.people.slice(0, 1), longestGap: null }} others={[]} photoOf={() => null} onOpen={none} onBack={none} />,
  settings: () => <SettingsView uid="demo-maya" me={me} now={NOW} hasRecaps notifications look="auto" account="Google, maya@example.com" onDownload={none} onOpen={none} onNotifications={none} onSignOut={soon} />,
  profile: () => <ProfileView setup={false} uid="demo-maya" initial={{ name: 'Maya Okafor', photoURL: null, username: 'maya', tint: 2 }} pickPhoto={async () => null} checkUsername={free} onSave={none} onBack={none} />,
  'you-taken': () => <ProfileView setup uid="demo-maya" initial={{ name: 'Maya', photoURL: null, username: '' }} pickPhoto={async () => null} checkUsername={async () => ({ free: false, ideas: ['maya27', 'maya381', 'maya604'] })} onSave={none} onBack={none} />,
  add: () => <AddFriendView me="maya" onFind={async () => null} onAsk={soon} onContacts={none} onLink={none} onBack={none} />,
  'add-found': () => <AddFriendView me="maya" found={{ ...sam, relation: 'none' }} onFind={async () => null} onAsk={soon} onContacts={none} onLink={none} onBack={none} />,
  'add-nobody': () => <AddFriendView me="maya" found={null} onFind={async () => null} onAsk={soon} onContacts={none} onLink={none} onBack={none} />,
  'contacts-why': () => contacts({ kind: 'why' }),
  'contacts-number': () => contacts({ kind: 'number' }),
  'contacts-code': () => contacts({ kind: 'code', number: '+12025550142' }),
  'contacts-ready': () => contacts({ kind: 'ready' }),
  'contacts-found': () => contacts({ kind: 'done', limited: true, people: [{ ...sam, phone: '1', savedAs: 'Sam from work' }, { ...sam, displayName: 'Nia Boateng', username: 'nia', phone: '2', savedAs: 'Nia' }] }),
  'contacts-nobody': () => contacts({ kind: 'done', limited: false, people: [] }),
  'contacts-refused': () => contacts({ kind: 'refused' }),
  findable: () => <FindableView me={me} contacts onToggle={soon} onPhone={none} onRemove={soon} onBack={none} />,
  rhythm: () => <RhythmView value="some" onChoose={none} onBack={none} />,
  look: () => <LookView value="auto" onChoose={none} onBack={none} />,
  update: () => <UpdateView onUpdate={none} />,
  pause: () => <PauseView me={me} now={NOW} busy={null} onChoose={none} onBack={none} />,
  'pause-on': () => <PauseView me={{ ...me, ringsPaused: true, pausedUntil: NOW + 3 * DAY }} now={NOW} busy={null} onChoose={none} onBack={none} />,
  'time-zone': () => <TimeZoneView current={zone} device="Africa/Nairobi" now={NOW} onChoose={none} onBack={none} />,
  blocked: () => <BlockedView people={[{ uid: 'x', displayName: 'Dana Cole' }]} onRetry={none} onUnblock={soon} onBack={none} />,
  'blocked-empty': () => <BlockedView people={[]} onRetry={none} onUnblock={soon} onBack={none} />,
  delete: () => <DeleteAccountView onDelete={soon} onBack={none} />,
  confirm: () => <Screen testID={ids.screen.gallery}><Txt>Behind the dialog</Txt><Confirm open title="Block Marcus?" body="Marcus can't call you or send you another invite. Marcus isn't told. You can undo this in Settings." confirm="Block" danger onConfirm={none} onClose={none} /></Screen>,
  help: () => <LegalView page="support" onBack={none} />,
  'review-sign-in': () => <ReviewSignInView onBack={none} onSignIn={soon} />,
  'live-sign-in': () => <LiveSignInView buttons={<><Button label="Continue with Apple" kind="apple" icon={AppleMark} onPress={none} testID={ids.signIn.apple} /><Button label="Continue with Google" kind="quiet" icon={GoogleMark} onPress={none} testID={ids.signIn.google} /></>} onBack={none} onTerms={none} onPrivacy={none} onReview={none} />,
  privacy: () => <LegalView page="privacy" onBack={none} />,
  terms: () => <LegalView page="terms" onBack={none} />,
  'landing-valid': () => landing({ kind: 'valid', name: 'Maya Okafor', photoURL: null }),
  'landing-signed-in': () => landing({ kind: 'valid', name: 'Maya Okafor', photoURL: null }, true),
  'landing-invalid': () => landing({ kind: 'invalid' }),
  'landing-error': () => landing({ kind: 'error', message: "That didn't work. Check your connection and try again." }),
  error: () => <ErrorScreen onRetry={none} onSignOut={none} />,
  loading: () => <Loading />,
};
