import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { devCall } from '../../lib/api';
import { env } from '../../lib/env';
import { useData } from '../../lib/data';
import { toAppError } from '../../lib/errors';
import { ids } from '../../lib/testIds';
import { Button, Choices, notify, Sheet, space, ToggleRow, Txt, useColors } from '../../ui';

type Reply = 'none' | 'answers' | 'answersAndExtends' | 'declines';

/** Local only: makes things happen without waiting a day. Opened from a small handle at the screen edge. */
export const DevPanel = () => (env.backend === 'emulator' ? <Panel /> : null);

const Panel = () => {
  const c = useColors();
  const { friends } = useData();
  const [open, setOpen] = useState(false);
  const [friend, setFriend] = useState('any');
  const [reply, setReply] = useState<Reply>('answers');
  const [fast, setFast] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async (name: string, task: () => Promise<unknown>, said?: string) => {
    setBusy(name);
    setError(null);
    try {
      await task();
      setOpen(false);
      if (said) notify(said);
    } catch (e) {
      setError(toAppError(e).message);
    }
    setBusy(null);
  };
  return (
    <>
      <Pressable role="button" accessibilityLabel="Developer tools" onPress={() => setOpen(true)} testID={ids.dev.open} style={{ position: 'absolute', right: 0, bottom: 96, width: 44, height: 48, alignItems: 'flex-end', justifyContent: 'center' }}>
        <View style={{ width: 8, height: 40, borderTopLeftRadius: 4, borderBottomLeftRadius: 4, backgroundColor: c.edge }} />
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} label="Developer tools" testID="dev-panel">
        <Txt v="heading">Developer tools</Txt>
        <Txt v="small" c="soft">Only on this computer.</Txt>
        {error ? <Txt c="dangerText" role="alert" style={{ marginTop: space.m }}>{error}</Txt> : null}
        <Txt v="strong" style={{ marginTop: space.l }}>Ring me with</Txt>
        <Choices label="Ring me with" value={friend} onChange={setFriend} testID={ids.dev.friend} options={[{ id: 'any', title: 'Anyone' }, ...friends.map((f) => ({ id: f.uid, title: f.name }))]} />
        <Txt v="strong" style={{ marginTop: space.l }}>If it&apos;s a demo friend, they</Txt>
        <Choices<Reply>
          label="What a demo friend does"
          value={reply}
          onChange={setReply}
          testID={ids.dev.reply}
          options={[
            { id: 'answers', title: 'Answer' },
            { id: 'answersAndExtends', title: 'Answer, and want to keep talking' },
            { id: 'declines', title: 'Decline' },
            { id: 'none', title: 'Do nothing', detail: 'Use this when another tab is that friend' },
          ]}
        />
        <ToggleRow title="Fast calls" detail="A 5-minute call takes 15 seconds" value={fast} onChange={setFast} testID={ids.dev.fast} />
        <View style={{ gap: space.m, marginTop: space.l, padding: 2 }}>
          <Button label="Ring me now" busy={busy === 'ring'} disabled={!!busy} onPress={() => void run('ring', () => devCall('devRingMe', { ...(friend !== 'any' && { friendUid: friend }), fast, friend: reply }))} testID={ids.dev.ring} />
          <Button label="Fill in history" kind="quiet" busy={busy === 'history'} disabled={!!busy} onPress={() => void run('history', () => devCall('devFillHistory', {}), 'History added.')} testID={ids.dev.history} />
          <Button label="Show recap" kind="quiet" busy={busy === 'recap'} disabled={!!busy} onPress={() => void run('recap', async () => {
            const made = (await devCall('devShowRecap', {})) as { month: string };
            router.push(`/recap/${made.month}`);
          })} testID={ids.dev.recap} />
          <Button label="Run the clock" kind="quiet" hint="Runs the planner and the every-minute jobs once" busy={busy === 'tick'} disabled={!!busy} onPress={() => void run('tick', () => devCall('devTick', {}), 'Scheduled jobs ran once.')} testID={ids.dev.tick} />
          <Button label="Close" kind="quiet" onPress={() => setOpen(false)} testID={ids.dev.close} />
        </View>
      </Sheet>
    </>
  );
};
