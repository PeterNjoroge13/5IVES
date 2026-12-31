import { useState } from 'react';
import { PauseView } from '../../features/settings/SettingsView';
import { call } from '../../lib/api';
import { useData } from '../../lib/data';
import { toAppError } from '../../lib/errors';
import { goBack } from '../../lib/nav';
import { useNow } from '../../lib/now';

type Pause = 'off' | 'day' | 'week' | 'indefinite';
export default function PausePage() {
  const { me } = useData();
  const now = useNow(20_000);
  const [busy, setBusy] = useState<Pause | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!me) return null;
  const choose = async (pause: Pause) => {
    setBusy(pause);
    setError(null);
    try {
      await call('setPaused', { pause });
    } catch (e) {
      setError(toAppError(e).message);
    }
    setBusy(null);
  };
  return <PauseView me={me} now={now} busy={busy} error={error} onChoose={(p) => void choose(p)} onBack={() => goBack('/settings')} />;
}
