import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { InviteLandingView, type Landing } from '../../features/invite/InviteLandingView';
import { redeem } from '../../features/invite/useInviteAfterSetup';
import { call } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useData } from '../../lib/data';
import { toAppError } from '../../lib/errors';
import { rememberInvite } from '../../lib/flow';

/** What a friend sees after tapping an invite link. Works signed out. */
export default function InviteLanding() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { uid } = useAuth();
  const { me } = useData();
  const [landing, setLanding] = useState<Landing>({ kind: 'loading' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    setLanding({ kind: 'loading' });
    call('previewInvite', { code }).then(
      (p) => setLanding(p.valid && p.displayName ? { kind: 'valid', name: p.displayName, photoURL: p.photoURL } : { kind: 'invalid' }),
      (e: unknown) => {
        const { code: why, message } = toAppError(e);
        setLanding(why === 'invalid' || why === 'inviteInvalid' ? { kind: 'invalid' } : { kind: 'error', message });
      },
    );
  }, [code]);
  useEffect(load, [load]);
  const setUp = !!uid && !!me?.onboardingComplete;
  const accept = async () => {
    if (!setUp) {
      await rememberInvite(code);
      return router.replace('/');
    }
    setBusy(true);
    setError(null);
    try {
      await redeem(code);
      router.replace('/friends');
    } catch (e) {
      setError(toAppError(e).message);
    }
    setBusy(false);
  };
  return <InviteLandingView landing={landing} signedIn={setUp} busy={busy} error={error} stores={Platform.OS === 'web'} onAccept={() => void accept()} onHome={() => router.replace('/')} onRetry={load} />;
}
