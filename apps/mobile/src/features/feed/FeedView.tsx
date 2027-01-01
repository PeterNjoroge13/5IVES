import { places, type Feed, type Millis } from '@app/shared';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { dayName, firstName } from '../../lib/format';
import { ids } from '../../lib/testIds';
import { Avatar, Button, InlineError, InlineLoading, LinkButton, Rings, Row, Screen, space, Txt, useColors } from '../../ui';

type Person = (uid: string) => { name: string; photoURL: string | null; tint?: number | null };
type Half = 'latest' | 'board';

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** Who talked, from yesterday back, and the two boards. Who sees what is decided on the server, in feed.ts. */
export const FeedView = ({ feed, uid, me, person, now, zone, error, turningOn, start = 'latest', onRetry, onTurnOn, onSettings, onOpen }: {
  /** Null while it loads. */
  feed: Feed | null;
  uid: string;
  me: { name: string; photoURL: string | null; tint?: number | null };
  person: Person;
  now: Millis;
  zone: string;
  error?: string | null;
  turningOn?: boolean;
  start?: Half;
  onRetry: () => void;
  onTurnOn: () => void;
  onSettings: () => void;
  onOpen: (uid: string) => void;
}) => {
  const [half, setHalf] = useState<Half>(start);
  const who = (id: string) => (id === uid ? me : person(id));
  const name = (id: string) => (id === uid ? 'You' : firstName(person(id).name));
  const pairName = (a: string, b: string | null) => `${name(a)} and ${b ? name(b) : 'a friend'}`;
  const friendOf = (a: string, b: string | null) => (a !== uid ? a : b);

  return (
    <Screen testID={ids.screen.feed} title="Feed" bottom={false}>
      {error ? <InlineError message={error} onRetry={onRetry} /> : !feed ? <InlineLoading /> : !feed.on ? (
        <View>
          <Txt v="heading">You&apos;re not in the feed</Txt>
          <Txt c="soft" style={{ marginTop: space.s, marginBottom: space.xl }}>It works both ways. Turn it on to see who your friends talked to, and they&apos;ll see who you talked to.</Txt>
          <Button label="Turn it on" busy={turningOn} onPress={onTurnOn} testID={ids.feed.turnOn} />
        </View>
      ) : (
        <>
          <Halves value={half} onChange={setHalf} />
          {half === 'latest' ? (
            feed.days.length ? feed.days.map((d) => (
              <View key={d.date} style={{ marginTop: space.xl }}>
                <Txt v="heading" style={{ marginBottom: space.xs }}>{dayName(d.date, now, zone)}</Txt>
                {d.items.map((i, n) => {
                  const friend = friendOf(i.a, i.b);
                  return (
                    <Row
                      key={n}
                      title={pairName(i.a, i.b)}
                      detail={[count(i.minutes, 'minute'), i.weeks ? `${i.weeks} weeks in a row` : null].filter(Boolean).join(', ')}
                      left={<Pair a={{ uid: i.a, ...who(i.a) }} b={i.b ? { uid: i.b, ...who(i.b) } : null} />}
                      onPress={friend ? () => onOpen(friend) : undefined}
                      chevron={false}
                      testID={ids.feed.item(d.date, n)}
                    />
                  );
                })}
              </View>
            )) : <Empty title="Quiet so far" body="When you and your friends talk, it shows up here the next day." />
          ) : feed.time.length || feed.streaks.length ? (
            <>
              <Board title="Most time talking" note="Last 30 days" rows={feed.time.map((t) => ({ key: t.uid, mine: t.uid === uid, value: t.minutes, label: name(t.uid), says: count(t.minutes, 'minute'), left: <Avatar uid={t.uid} {...who(t.uid)} size={40} /> }))} />
              <Board title="Longest streaks" note="Weeks in a row" rows={feed.streaks.map((s) => ({ key: `${s.a}_${s.b}`, mine: s.a === uid || s.b === uid, value: s.weeks, label: pairName(s.a, s.b), says: count(s.weeks, 'week'), left: <Pair a={{ uid: s.a, ...who(s.a) }} b={{ uid: s.b, ...who(s.b) }} /> }))} />
            </>
          ) : <Empty title="No scores yet" body="Talk to a few friends and this fills up." />}
          <View style={{ marginTop: space.xl }}>
            <LinkButton label="Who can see this?" onPress={onSettings} testID={ids.feed.who} />
          </View>
        </>
      )}
    </Screen>
  );
};

const Empty = ({ title, body }: { title: string; body: string }) => (
  <View style={{ marginTop: space.xl }}>
    <Rings mode="apart" size={120} />
    <Txt v="heading" style={{ marginTop: space.l }}>{title}</Txt>
    <Txt c="soft" style={{ marginTop: space.s }}>{body}</Txt>
  </View>
);

const Halves = ({ value, onChange }: { value: Half; onChange: (h: Half) => void }) => {
  const c = useColors();
  return (
    <View role="tablist" style={{ flexDirection: 'row', gap: space.xl }}>
      {([['latest', 'Latest'], ['board', 'Leaderboard']] as const).map(([id, label]) => {
        const on = id === value;
        return (
          <Pressable key={id} role="tab" aria-selected={on} accessibilityLabel={label} onPress={() => onChange(id)} testID={ids.feed.half(id)} style={{ minHeight: 48, justifyContent: 'center' }}>
            <View style={{ borderBottomWidth: 3, borderBottomColor: on ? c.me : 'transparent', paddingBottom: space.xs }}>
              <Txt v="strong" c={on ? 'text' : 'soft'}>{label}</Txt>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
};

const FACE = 36;
/** Two linked circles, like everywhere else. Someone you don't know is an empty one. */
const Pair = ({ a, b }: { a: { uid: string; name: string; photoURL: string | null; tint?: number | null }; b: { uid: string; name: string; photoURL: string | null; tint?: number | null } | null }) => {
  const c = useColors();
  const ring = { borderRadius: FACE, borderWidth: 2, borderColor: c.bg, backgroundColor: c.bg };
  return (
    <View style={{ flexDirection: 'row', width: FACE * 1.7 + 8 }} aria-hidden>
      <View style={ring}><Avatar {...a} size={FACE} /></View>
      <View style={[ring, { marginLeft: -FACE * 0.3 }]}>
        {b ? <Avatar {...b} size={FACE} /> : <View style={{ width: FACE, height: FACE, borderRadius: FACE, borderWidth: 2, borderColor: c.line }} />}
      </View>
    </View>
  );
};

interface BoardRow {
  key: string;
  mine: boolean;
  value: number;
  label: string;
  says: string;
  left: React.ReactNode;
}
const Board = ({ title, note, rows }: { title: string; note: string; rows: BoardRow[] }) => {
  const c = useColors();
  const at = places(rows.map((r) => r.value));
  if (!rows.length) return null;
  return (
    <View style={{ marginTop: space.xl }}>
      <Txt v="heading">{title}</Txt>
      <Txt v="small" c="soft" style={{ marginBottom: space.s }}>{note}</Txt>
      {rows.map((r, i) => (
        <View key={r.key} accessible accessibilityLabel={`${at[i]}. ${r.label}. ${r.says}`} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 60, paddingVertical: space.s }}>
          <Txt v="heading" role="presentation" c={at[i] === 1 ? 'lampText' : 'soft'} style={{ minWidth: 26 }}>{at[i]}</Txt>
          {r.left}
          <Txt v={r.mine ? 'strong' : 'body'} style={{ flex: 1 }}>{r.label}</Txt>
          <View style={r.mine ? { borderBottomWidth: 2, borderBottomColor: c.me } : undefined}><Txt v="smallStrong">{r.says}</Txt></View>
        </View>
      ))}
    </View>
  );
};
