import { sinceTalked, type Millis } from '@app/shared';
import { View } from 'react-native';
import type { Friend } from '../../lib/data';
import { ids } from '../../lib/testIds';
import { Avatar, Button, LinkButton, PlusIcon, Rings, Row, Screen, space, Txt } from '../../ui';

export const FriendsView = ({
  friends, requests, waitingOn, now, zone, busyUid, error, onOpen, onInvite, onRespond, onReport, onTakeBack,
}: {
  friends: Friend[];
  requests: Friend[];
  waitingOn: Friend[];
  now: Millis;
  zone: string;
  busyUid?: string | null;
  error?: string | null;
  onOpen: (uid: string) => void;
  onInvite: () => void;
  onRespond: (uid: string, accept: boolean) => void;
  onReport: (uid: string) => void;
  onTakeBack: (uid: string) => void;
}) => {
  const face = (f: Friend) => <Avatar uid={f.uid} name={f.name} photoURL={f.photoURL} tint={f.tint} size={44} />;
  const empty = !friends.length && !requests.length && !waitingOn.length;
  return (
    <Screen testID={ids.screen.friends} title="Friends" bottom={false}>
      {error ? <Txt c="dangerText" role="alert" style={{ marginBottom: space.l }}>{error}</Txt> : null}
      {requests.length ? (
        <View style={{ marginBottom: space.xxl }}>
          <Txt v="heading">Want to be friends</Txt>
          <Txt v="small" c="soft" style={{ marginTop: space.xs, marginBottom: space.s }}>Say yes only to people you know. Friends can call you.</Txt>
          {requests.map((f) => (
            <View key={f.uid} style={{ paddingVertical: space.m, gap: space.m }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.l }}>
                {face(f)}
                <View style={{ flex: 1 }}>
                  <Txt v="strong">{f.name}</Txt>
                  {f.username ? <Txt v="small" c="soft">@{f.username}</Txt> : null}
                </View>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>
                <View style={{ flexGrow: 1 }}><Button label="Say yes" busy={busyUid === f.uid} onPress={() => onRespond(f.uid, true)} testID={ids.friends.accept(f.uid)} hint={`Become friends with ${f.name}`} /></View>
                <View style={{ flexGrow: 1 }}><Button label="Not now" kind="quiet" disabled={busyUid === f.uid} onPress={() => onRespond(f.uid, false)} testID={ids.friends.decline(f.uid)} /></View>
              </View>
              <LinkButton label="Report or block" onPress={() => onReport(f.uid)} testID={ids.friends.report(f.uid)} />
            </View>
          ))}
        </View>
      ) : null}

      {empty ? (
        <View>
          <Rings mode="apart" size={130} />
          <Txt v="heading" style={{ marginTop: space.xl }}>Nobody here yet</Txt>
          <Txt c="soft" style={{ marginTop: space.s, marginBottom: space.xl }}>Add someone you&apos;d like to hear from more.</Txt>
        </View>
      ) : null}
      {friends.map((f) => (
        <Row
          key={f.uid}
          title={f.name}
          detail={f.frequency === 'never' ? 'Never paired with you' : sinceTalked(f.friendship.lastTalkedAt, now, zone)}
          left={face(f)}
          onPress={() => onOpen(f.uid)}
          testID={ids.friends.friend(f.uid)}
        />
      ))}
      {waitingOn.length ? (
        <View style={{ marginTop: space.xxl }}>
          <Txt v="heading" style={{ marginBottom: space.s }}>Waiting for a yes</Txt>
          {waitingOn.map((f) => <Row key={f.uid} title={f.name} detail={f.username ? `@${f.username}` : 'Asked'} left={face(f)} right={<LinkButton label="Take back" disabled={busyUid === f.uid} onPress={() => onTakeBack(f.uid)} testID={ids.friends.takeBack(f.uid)} />} />)}
        </View>
      ) : null}
      <View style={{ marginTop: space.xl }}>
        <Button label="Add a friend" icon={PlusIcon} kind={empty ? 'main' : 'quiet'} onPress={onInvite} testID={ids.friends.invite} />
      </View>
    </Screen>
  );
};
