import { sinceTalked, visibleStreak, type Frequency, type Millis } from '@app/shared';
import { useState } from 'react';
import { View } from 'react-native';
import type { Friend } from '../../lib/data';
import { firstName } from '../../lib/format';
import { ids } from '../../lib/testIds';
import { NoteField } from './NoteField';
import { Avatar, Button, Choices, Confirm, Hairline, PhoneIcon, Row, Screen, space, Txt, Weeks } from '../../ui';

const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);

export const FriendView = ({
  friend, now, zone, calling, callError, savingFrequency, onBack, onCall, onFrequency, onNote, onRemove, onBlock, onReport,
}: {
  friend: Friend;
  now: Millis;
  zone: string;
  calling?: boolean;
  callError?: string | null;
  savingFrequency?: boolean;
  onBack: () => void;
  onCall: () => void;
  onFrequency: (f: Frequency) => void;
  onNote: (note: string) => Promise<void>;
  /** Reject with a sentence to keep the dialog open. */
  onRemove: () => Promise<void>;
  onBlock: () => Promise<void>;
  onReport: () => void;
}) => {
  const [asking, setAsking] = useState<'remove' | 'block' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = firstName(friend.name);
  const f = friend.friendship;
  const minutes = Math.round(f.totalSeconds / 60);
  const streak = visibleStreak(f, now, zone);
  const open = (what: 'remove' | 'block') => {
    setError(null);
    setAsking(what);
  };
  const act = async (task: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await task();
      setAsking(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen testID={ids.screen.friend} onBack={onBack}>
      <Avatar uid={friend.uid} name={friend.name} photoURL={friend.photoURL} tint={friend.tint} size={96} />
      <Txt v="title" style={{ marginTop: space.l }}>{friend.name}</Txt>
      <Txt c="soft" style={{ marginTop: space.xs, marginBottom: space.xl }}>{friend.username ? `@${friend.username}. ` : ''}{sinceTalked(f.lastTalkedAt, now, zone)}</Txt>
      <Button label={`Call ${name} now`} icon={PhoneIcon} busy={calling} onPress={onCall} testID={ids.friend.callNow} />
      {callError ? <Txt role="alert" style={{ marginTop: space.m }}>{callError}</Txt> : null}

      {f.totalCalls ? (
        <View style={{ marginTop: space.xxl }}>
          <Hairline />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xxl, rowGap: space.l, paddingVertical: space.l }}>
            <Stat n={f.totalCalls} label={plural(f.totalCalls, 'call')} />
            <Stat n={minutes} label={plural(minutes, 'minute')} />
            {streak ? <Stat n={streak} label={streak === 1 ? 'week so far' : 'weeks in a row'} /> : null}
          </View>
          {streak ? <View style={{ paddingBottom: space.l }}><Weeks weeks={streak} /></View> : null}
          <Hairline />
        </View>
      ) : null}

      <NoteField note={friend.note ?? ''} name={name} onSave={onNote} />

      <Txt v="heading" style={{ marginTop: space.xxl }}>How often?</Txt>
      <Txt v="small" c="soft" style={{ marginTop: space.xs }}>Only you can see this.</Txt>
      <Choices<Frequency>
        label={`How often you and ${name} are paired`}
        value={friend.frequency}
        disabled={savingFrequency}
        onChange={onFrequency}
        testID={ids.friend.frequency}
        options={[
          { id: 'more', title: 'More' },
          { id: 'normal', title: 'The usual' },
          { id: 'less', title: 'Less' },
          { id: 'never', title: 'Never', detail: "Stay friends, but don't pair us" },
        ]}
      />
      <View style={{ marginTop: space.xxl }}>
        <Row title="Report" onPress={onReport} testID={ids.friend.report} />
        <Row title={`Remove ${name}`} danger chevron={false} onPress={() => open('remove')} testID={ids.friend.remove} />
        <Row title={`Block ${name}`} danger chevron={false} onPress={() => open('block')} testID={ids.friend.block} />
      </View>

      <Confirm open={asking === 'remove'} title={`Remove ${name}?`} body={`You won't be paired any more, and your history together is deleted. ${name} isn't told.`} confirm="Remove" danger busy={busy} error={error} onConfirm={() => void act(onRemove)} onClose={() => setAsking(null)} />
      <Confirm open={asking === 'block'} title={`Block ${name}?`} body={`${name} can't call you or send you another invite. ${name} isn't told. You can undo this in Settings.`} confirm="Block" danger busy={busy} error={error} onConfirm={() => void act(onBlock)} onClose={() => setAsking(null)} />
    </Screen>
  );
};

const Stat = ({ n, label }: { n: number; label: string }) => (
  <View accessible accessibilityLabel={`${n} ${label}`}>
    <Txt v="title" role="presentation">{n}</Txt>
    <Txt v="small" c="soft">{label}</Txt>
  </View>
);
