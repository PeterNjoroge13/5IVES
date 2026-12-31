import { useState } from 'react';
import { TimeZoneView } from '../../features/settings/pages';
import { call } from '../../lib/api';
import { useData } from '../../lib/data';
import { toAppError } from '../../lib/errors';
import { goBack } from '../../lib/nav';
import { useNow } from '../../lib/now';
import { deviceZone } from '../../lib/zone';
import { notify } from '../../ui';

export default function TimeZone() {
  const { me } = useData();
  const now = useNow(20_000);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!me) return null;
  const back = () => goBack('/settings');
  const choose = async (timeZone: string) => {
    setBusy(true);
    setError(null);
    try {
      await call('updateProfile', { timeZone });
      notify('Saved.');
      back();
    } catch (e) {
      setError(toAppError(e).message);
    }
    setBusy(false);
  };
  return <TimeZoneView current={me.timeZone} device={deviceZone()} now={now} busy={busy} error={error} onChoose={(z) => void choose(z)} onBack={back} />;
}
