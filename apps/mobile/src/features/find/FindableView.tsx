import type { UserDoc } from '@app/shared';
import { useState } from 'react';
import { ids } from '../../lib/testIds';
import { Confirm, Row, Screen, space, ToggleRow, Txt } from '../../ui';

export const FindableView = ({ me, contacts, onToggle, onPhone, onRemove, onBack }: {
  me: UserDoc;
  /** Is finding friends in contacts on in this app? */
  contacts: boolean;
  onToggle: (change: { username?: boolean; phone?: boolean }) => Promise<void>;
  onPhone: () => void;
  onRemove: () => Promise<void>;
  onBack: () => void;
}) => {
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await task();
      setAsking(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };
  return (
    <Screen testID={ids.screen.findable} title="Who can find you" onBack={onBack}>
      <Txt c="soft" style={{ marginBottom: space.l }}>Being found only lets someone ask. Nobody can call you until you say yes.</Txt>
      {error && !asking ? <Txt c="dangerText" role="alert" style={{ marginBottom: space.l }}>{error}</Txt> : null}
      <ToggleRow title="People with your username" detail={me.username ? `They have to type @${me.username} exactly` : "You haven't picked one yet"} value={!!me.username && me.findByUsername !== false} disabled={busy || !me.username} onChange={(on) => void run(() => onToggle({ username: on }))} testID={ids.findable.username} />
      {contacts || me.phone ? (
        me.phone ? (
          <>
            <ToggleRow title="People with your phone number" detail="When they look in their contacts" value={me.findByPhone !== false} disabled={busy} onChange={(on) => void run(() => onToggle({ phone: on }))} testID={ids.findable.phone} />
            <Row title={`Your number ends in ${me.phone.end}`} detail="Change it" onPress={onPhone} testID={ids.findable.number} />
            <Row title="Remove your number" danger chevron={false} onPress={() => { setError(null); setAsking(true); }} testID={ids.findable.remove} />
          </>
        ) : (
          <Row title="Add your phone number" detail="To find friends in your contacts, and be found" onPress={onPhone} testID={ids.findable.number} />
        )
      ) : null}
      <Confirm open={asking} title="Remove your number?" body="Nobody can find you by it, and you can't look in your contacts until you add one again." confirm="Remove" danger busy={busy} error={error} onConfirm={() => void run(onRemove)} onClose={() => setAsking(false)} />
    </Screen>
  );
};
