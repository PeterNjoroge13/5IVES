import type { ApiInput } from '@app/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { firstName } from '../../lib/format';
import { ids } from '../../lib/testIds';
import { Button, Choices, Field, Screen, space, Txt } from '../../ui';

export type Reason = ApiInput<'reportUser'>['reason'];

export const ReportView = ({ name, sent: alreadySent = false, onSend, onBlock, onBack }: {
  name: string;
  sent?: boolean;
  onSend: (reason: Reason, details: string) => Promise<void>;
  onBlock: () => Promise<void>;
  onBack: () => void;
}) => {
  const [reason, setReason] = useState<Reason | null>(null);
  const [details, setDetails] = useState('');
  const [sent, setSent] = useState(alreadySent);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const first = firstName(name);
  const act = async (task: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  if (sent)
    return (
      <Screen
        testID={ids.screen.report}
        title="Thanks for telling us"
        footer={
          <View style={{ gap: space.m }}>
            <Button label={`Block ${first} too`} kind="danger" busy={busy} onPress={() => void act(onBlock)} testID={ids.report.block} />
            <Button label="Done" kind="quiet" onPress={onBack} testID={ids.report.done} />
          </View>
        }
      >
        <Txt>We&apos;ll look at it. {first} won&apos;t know it came from you.</Txt>
        <Txt c="soft" style={{ marginTop: space.m }}>Blocking stops all calls between you.</Txt>
        {error ? <Txt c="dangerText" role="alert" style={{ marginTop: space.l }}>{error}</Txt> : null}
      </Screen>
    );
  return (
    <Screen
      testID={ids.screen.report}
      title={`Report ${first}`}
      onBack={onBack}
      footer={<Button label="Send report" busy={busy} disabled={!reason} onPress={() => reason && void act(async () => { await onSend(reason, details); setSent(true); })} testID={ids.report.send} />}
    >
      <Txt c="soft" style={{ marginBottom: space.m }}>What happened? {first} won&apos;t know it came from you.</Txt>
      <Choices<Reason>
        label="What happened"
        value={reason}
        onChange={setReason}
        testID={ids.report.reason}
        options={[
          { id: 'harassment', title: 'Harassment or threats' },
          { id: 'inappropriate', title: 'Something inappropriate' },
          { id: 'impersonation', title: 'Pretending to be someone else' },
          { id: 'other', title: 'Something else' },
        ]}
      />
      <View style={{ marginTop: space.xl }}>
        <Field label="Anything to add? (optional)" value={details} onChangeText={setDetails} multiline maxLength={1000} testID={ids.report.details} />
      </View>
      {error ? <Txt c="dangerText" role="alert" style={{ marginTop: space.l }}>{error}</Txt> : null}
    </Screen>
  );
};
