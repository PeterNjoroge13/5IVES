import { brand, sinceTalked, talkedFor, type Millis } from '@app/shared';
import { View } from 'react-native';
import type { Friend } from '../../lib/data';
import { firstName, resumeTime } from '../../lib/format';
import { ids } from '../../lib/testIds';
import { Avatar, Button, LinkButton, Rings, Row, Screen, space, Txt, type RingsMode } from '../../ui';
import { AnyOfThem } from './AnyOfThem';
import type { CallNeed } from './useCallNeed';
import type { HomeState } from './homeState';

export interface HomeActions {
  invite(): void;
  editHours(): void;
  resume(): void;
  skip(on: boolean): void;
  callBack(friendUid: string): void;
  openFriend(uid: string): void;
  openRequests(): void;
  openRecap(): void;
  /** Something a call needs is off on this phone. */
  turnOn(): void;
}
type Person = (uid: string) => { name: string; photoURL: string | null; tint?: number | null };

interface Words {
  title: string;
  body: string;
  mode: RingsMode;
  photoOf?: string;
}
const words = (s: HomeState, person: Person, zone: string, now: Millis, several: boolean): Words => {
  const noun = brand.callNoun;
  const pickUp = several ? 'It could be any of your people. Pick up when it rings.' : "Pick up when it rings. It's only five minutes.";
  switch (s.kind) {
    case 'paused':
      return {
        title: 'Paused',
        body: s.until === null ? 'No calls until you turn them back on.' : `Calls start again ${resumeTime(s.until, zone, now)}.`,
        mode: 'parted',
      };
    case 'skipping':
      return { title: 'Not today', body: 'Your phone stays quiet. Calls come back tomorrow.', mode: 'parted' };
    case 'noFriends':
      return s.waitingOn
        ? { title: 'Almost there', body: "Your friend hasn't said yes yet. You can invite someone else too.", mode: 'apart' }
        : { title: 'Who do you miss?', body: `Invite a friend. Once you're both here, both phones go off together once a day.`, mode: 'apart' };
    case 'talked':
      return { title: `You talked to ${firstName(person(s.friendUid).name)}`, body: `${sentence(talkedFor(s.seconds))} today. ${several ? `Your next ${noun} could be anyone.` : 'Nice one.'}`, mode: 'touching', photoOf: s.friendUid };
    case 'missed':
      return {
        title: "Didn't line up this time",
        body: s.canCallBack ? `You and ${firstName(person(s.friendUid).name)} can still catch each other.` : 'There will be another one.',
        mode: 'parted',
        photoOf: s.friendUid,
      };
    case 'noHours':
      return { title: 'Your hours never meet', body: "You and your friends haven't picked any of the same hours. Adding a few more usually fixes it.", mode: 'parted' };
    case 'hoursOver':
      return { title: "That's it for today", body: 'Your hours are over. Calls only come in the hours you chose.', mode: 'apart' };
    case 'waiting':
      if (s.someDay) return { title: `Your next ${noun} could be any day`, body: pickUp, mode: 'apart' };
      return { title: `You'll get your ${noun} sometime today`, body: pickUp, mode: 'apart' };
  }
};
const NEEDS: Record<CallNeed, { title: string; detail: string }> = {
  microphone: { title: 'Turn on your microphone', detail: "It's off for this app, so friends can't hear you" },
  notifications: { title: 'Turn on notifications', detail: "They're off, so you won't hear about missed calls" },
};
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const HomeView = ({
  state, person, friends, possible, hours, requestCount, recapMonth, now, zone, off = null, busy, error, on, dev,
}: {
  state: HomeState;
  person: Person;
  friends: Friend[];
  /** Everyone I could be paired with, from my own choices. Never from a plan. */
  possible: Friend[];
  /** "Every day, 6 pm to 9 pm". */
  hours: string;
  requestCount: number;
  /** "December" when there's a new recap to look at. */
  recapMonth: string | null;
  now: Millis;
  zone: string;
  off?: CallNeed | null;
  busy?: boolean;
  error?: string | null;
  on: HomeActions;
  dev?: React.ReactNode;
}) => {
  const w = words(state, person, zone, now, possible.length > 1);
  const size = 138;
  const photo = w.photoOf ? { uid: w.photoOf, ...person(w.photoOf) } : null;
  return (
    <Screen testID={ids.screen.home} bottom={false}>
      <View testID={ids.home.state(state.kind)}>
        <Rings mode={w.mode} size={size} photo={photo ? (width) => <Avatar {...photo} size={width} /> : state.kind === 'waiting' ? (width) => <AnyOfThem people={possible} size={width} /> : undefined} />
        <Txt v="title" style={{ marginTop: space.xl }}>{w.title}</Txt>
        <Txt c="soft" style={{ marginTop: space.s }}>{w.body}</Txt>
        {error ? <Txt c="dangerText" role="alert" style={{ marginTop: space.m }}>{error}</Txt> : null}
        <View style={{ marginTop: space.l }}>
          {state.kind === 'waiting' ? <LinkButton label="Not today" onPress={() => on.skip(true)} disabled={busy} testID={ids.home.notToday} /> : null}
          {state.kind === 'skipping' ? <Button label="Undo" kind="quiet" busy={busy} onPress={() => on.skip(false)} testID={ids.home.undoSkip} /> : null}
          {state.kind === 'paused' ? <Button label="Resume now" busy={busy} onPress={on.resume} testID={ids.home.resume} /> : null}
          {state.kind === 'noFriends' ? <Button label="Add a friend" onPress={on.invite} testID={ids.home.invite} /> : null}
          {state.kind === 'noHours' ? <Button label="Change my hours" onPress={on.editHours} testID={ids.home.editHours} /> : null}
          {state.kind === 'missed' && state.canCallBack ? (
            <Button label={`Call ${firstName(person(state.friendUid).name)}`} busy={busy} onPress={() => on.callBack(state.friendUid)} testID={ids.home.callBack} />
          ) : null}
        </View>
      </View>

      <View style={{ marginTop: space.xl }}>
          {off ? <Row title={NEEDS[off].title} detail={NEEDS[off].detail} onPress={on.turnOn} testID={ids.home.turnOn} /> : null}
          <Row title="When we can call you" detail={hours} onPress={on.editHours} testID={ids.home.hours} />
          {requestCount ? <Row title={requestCount === 1 ? 'Someone wants to be friends' : `${requestCount} people want to be friends`} detail="Take a look" onPress={on.openRequests} testID={ids.home.requests} /> : null}
          {recapMonth ? <Row title={`Your ${recapMonth}`} detail="Who you kept up with" onPress={on.openRecap} testID={ids.home.recap} /> : null}
      </View>

      {friends.length ? (
        <View style={{ marginTop: space.huge }}>
          <Txt v="heading" style={{ marginBottom: space.s }}>Your people</Txt>
          {friends.map((f) => (
            <Row
              key={f.uid}
              title={f.name}
              detail={sinceTalked(f.friendship.lastTalkedAt, now, zone)}
              left={<Avatar uid={f.uid} name={f.name} photoURL={f.photoURL} tint={f.tint} size={44} />}
              onPress={() => on.openFriend(f.uid)}
              testID={ids.home.friend(f.uid)}
            />
          ))}
        </View>
      ) : null}
      {dev}
    </Screen>
  );
};
