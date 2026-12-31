import type { Rhythm } from '@app/shared';
import { useState } from 'react';
import { RhythmView } from '../../features/settings/pages';
import { call } from '../../lib/api';
import { useData } from '../../lib/data';
import { toAppError } from '../../lib/errors';
import { goBack } from '../../lib/nav';

export default function RhythmPage() {
  const { me } = useData();
  const [wanted, setWanted] = useState<Rhythm | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!me) return null;
  const choose = async (rhythm: Rhythm) => {
    setWanted(rhythm);
    setError(null);
    try {
      await call('setRhythm', { rhythm });
    } catch (e) {
      setError(toAppError(e).message);
    }
    setWanted(null);
  };
  return <RhythmView value={wanted ?? me.rhythm ?? 'daily'} busy={wanted !== null} error={error} onChoose={(r) => void choose(r)} onBack={() => goBack('/settings')} />;
}
