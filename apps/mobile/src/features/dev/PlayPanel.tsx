import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { devCall, startOver } from '../../lib/api';
import { signOut } from '../../lib/auth';
import { toAppError } from '../../lib/errors';
import { ids } from '../../lib/testIds';
import { Button, notify, Sheet, space, ToggleRow, Txt, useColors } from '../../ui';

const SOON = { min: 10_000, spread: 50_000 };
let coming: ReturnType<typeof setTimeout> | undefined;

/** Play version only: makes the phone ring without waiting for the day's surprise. */
export const PlayPanel = () => {
  const c = useColors();
  // Only there, so it covers nothing on the other pages.
  const home = usePathname() === '/home';
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => () => clearTimeout(coming), []);

  const ring = () => devCall('devRingMe', { fast: !full, friend: 'answersAndExtends' });
  const run = async (task: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await task();
      setOpen(false);
    } catch (e) {
      setError(toAppError(e).message);
    }
    setBusy(false);
  };
  const soon = () => {
    clearTimeout(coming);
    coming = setTimeout(() => void ring().catch((e: unknown) => notify(toAppError(e).message)), SOON.min + Math.random() * SOON.spread);
    setOpen(false);
    notify('Keep this open. It rings within a minute.');
  };
  return (
    <>
      {home ? <Pressable
        role="button"
        accessibilityLabel="Try a call"
        onPress={() => setOpen(true)}
        testID={ids.play.open}
        style={({ pressed }) => ({ position: 'absolute', right: space.l, bottom: 84, minHeight: 44, justifyContent: 'center', paddingHorizontal: space.l, borderRadius: 22, backgroundColor: c.lamp, opacity: pressed ? 0.8 : 1 })}
      >
        <Txt v="smallStrong" c="onLamp">Try a call</Txt>
      </Pressable> : null}
      <Sheet open={open} onClose={() => setOpen(false)} label="Try a call" testID="play-panel">
        <Txt v="heading">Try a call</Txt>
        <Txt c="soft" style={{ marginTop: space.s }}>In the real app it comes once a day, and you don&apos;t know when.</Txt>
        {error ? <Txt c="dangerText" role="alert" style={{ marginTop: space.m }}>{error}</Txt> : null}
        <View style={{ marginTop: space.m }}>
          <ToggleRow title="Full five minutes" detail="Off makes it a quick one, about 15 seconds" value={full} onChange={setFull} testID={ids.play.full} />
        </View>
        <View style={{ gap: space.m, marginTop: space.l, padding: 2 }}>
          <Button label="Ring me now" busy={busy} disabled={busy} onPress={() => void run(ring)} testID={ids.play.now} />
          <Button label="Surprise me in the next minute" kind="quiet" disabled={busy} onPress={soon} testID={ids.play.soon} />
          <Button label="Start over" kind="quiet" hint="Forgets your profile and brings back the sample friends" disabled={busy} onPress={() => void run(async () => { await signOut(); await startOver(); })} testID={ids.play.again} />
        </View>
      </Sheet>
    </>
  );
};
