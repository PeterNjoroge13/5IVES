import { useCallback, useEffect, useState } from 'react';
import { BlockedView } from '../../features/settings/pages';
import { call } from '../../lib/api';
import { toAppError } from '../../lib/errors';
import { goBack } from '../../lib/nav';

export default function Blocked() {
  const [people, setPeople] = useState<{ uid: string; displayName: string }[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fail = (e: unknown) => setError(toAppError(e).message);
  const load = useCallback(() => {
    setError(null);
    call('listBlocked', {}).then((r) => setPeople(r.people), fail);
  }, []);
  useEffect(load, [load]);
  return (
    <BlockedView
      people={people}
      error={error}
      onRetry={load}
      onUnblock={(uid) => call('unblockUser', { friendUid: uid }).then(() => setPeople((all) => all?.filter((p) => p.uid !== uid) ?? null), fail)}
      onBack={() => goBack('/settings')}
    />
  );
}
