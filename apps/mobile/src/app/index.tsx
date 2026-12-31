import { Redirect } from 'expo-router';
import { signOut, useAuth } from '../lib/auth';
import { useData } from '../lib/data';
import { useFlow } from '../lib/flow';
import { ErrorScreen, Loading } from '../ui';

/** Sends each person to the right place. */
export default function Index() {
  const { uid } = useAuth();
  const { status, me, retry } = useData();
  const { loaded, finishingSetup } = useFlow();
  if (uid === undefined || !loaded) return <Loading />;
  if (uid === null) return <Redirect href="/welcome" />;
  if (status === 'error') return <ErrorScreen onRetry={retry} onSignOut={() => void signOut()} />;
  if (status === 'loading') return <Loading />;
  if (!me?.onboardingComplete) return <Redirect href="/setup/you" />;
  return <Redirect href={finishingSetup ? '/setup/permissions' : '/home'} />;
}
