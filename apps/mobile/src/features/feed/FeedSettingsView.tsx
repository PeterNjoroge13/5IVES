import { useState } from 'react';
import { ids } from '../../lib/testIds';
import { Screen, space, ToggleRow, Txt } from '../../ui';

export const FeedSettingsView = ({ on, onToggle, onBack }: { on: boolean; onToggle: (on: boolean) => Promise<void>; onBack: () => void }) => {
  const [wanted, setWanted] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const change = async (next: boolean) => {
    setWanted(next);
    setError(null);
    try {
      await onToggle(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setWanted(null);
  };
  return (
    <Screen testID={ids.screen.feedSettings} title="Friends feed" onBack={onBack}>
      {error ? <Txt c="dangerText" role="alert" style={{ marginBottom: space.l }}>{error}</Txt> : null}
      <ToggleRow title="Be in the feed" detail="Off means you don't see it either" value={wanted ?? on} disabled={wanted !== null} onChange={(v) => void change(v)} testID={ids.feed.toggle} />
      <Txt v="heading" style={{ marginTop: space.xxl }}>What friends see</Txt>
      <Txt c="soft" style={{ marginTop: space.s }}>Who you talked to, for how long, and your weeks in a row. It shows up the next day, without the time.</Txt>
      <Txt v="heading" style={{ marginTop: space.xl }}>What they don&apos;t</Txt>
      <Txt c="soft" style={{ marginTop: space.s }}>Calls that didn&apos;t happen, and why. What you talked about. The name of anyone they aren&apos;t friends with: it just says &quot;a friend&quot;.</Txt>
      <Txt c="soft" style={{ marginTop: space.l }}>A call only shows if you&apos;re both in the feed. If either of you leaves, your past calls go too.</Txt>
    </Screen>
  );
};
