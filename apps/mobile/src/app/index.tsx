import { router, usePathname, type Href } from 'expo-router';
import { useEffect } from 'react';
import { signOut, useAuth } from '../lib/auth';
import { useData } from '../lib/data';
import { Tour } from '../features/dev/Tour';
import { env } from '../lib/env';
import { useFlow } from '../lib/flow';
import { ErrorScreen, Loading } from '../ui';

/**
 * Right after signing in, out or up, the router may not have unlocked the next page yet, and then it
 * ignores the request. So this asks until it has left. A plain Redirect asks once and can get stuck,
 * and focus events can fire before this page is listening, so it goes by the address instead.
 */
const GoTo = ({ href }: { href: Href }) => {
  const here = usePathname() === '/';
  useEffect(() => {
    if (!here) return;
    const go = () => router.replace(href);
    const first = setTimeout(go, 0);
    const again = setInterval(go, 250);
    return () => {
      clearTimeout(first);
      clearInterval(again);
    };
  }, [here, href]);
  return <Loading />;
};

/** Sends each person to the right place. */
export default function Index() {
  const { uid } = useAuth();
  const { status, me, retry } = useData();
  const { loaded, finishingSetup } = useFlow();
  if (env.shots) return <Tour />;
  if (uid === undefined || !loaded) return <Loading />;
  if (uid === null) return <GoTo href="/welcome" />;
  if (status === 'error') return <ErrorScreen onRetry={retry} onSignOut={() => void signOut()} />;
  if (status === 'loading') return <Loading />;
  if (!me?.onboardingComplete) return <GoTo href="/setup/you" />;
  return <GoTo href={finishingSetup ? '/setup/permissions' : '/home'} />;
}
