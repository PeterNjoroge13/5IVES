import { router } from 'expo-router';
import { useState } from 'react';
import { LiveSignInView, LocalSignInView, PlaySignInView } from '../features/setup/SignInView';
import { localPeople, signInAs, signInAsNewPerson } from '../features/setup/localSignIn';
import { useSocialAuth } from '../features/setup/socialAuth';
import { env } from '../lib/env';
import { goBack } from '../lib/nav';
import { ids } from '../lib/testIds';
import { AppleMark, Button, GoogleMark, Txt } from '../ui';

/** The router moves on by itself once someone is signed in. */
export default function SignIn() {
  if (env.play) return <PlaySignInView onNew={signInAsNewPerson} onSample={() => signInAs('demo-maya')} onBack={() => goBack('/welcome')} />;
  return env.backend === 'emulator' ? (
    <LocalSignInView people={localPeople} onPick={signInAs} onNew={signInAsNewPerson} onBack={() => goBack('/welcome')} />
  ) : (
    <Live />
  );
}

const Live = () => {
  const { apple, google } = useSocialAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async (name: string, task: () => Promise<boolean>) => {
    setBusy(name);
    setError(null);
    try {
      await task();
    } catch {
      setError("That sign-in didn't work. Try again.");
    }
    setBusy(null);
  };
  return (
    <LiveSignInView
      error={error}
      onBack={() => goBack('/welcome')}
      onTerms={() => router.push('/terms')}
      onPrivacy={() => router.push('/privacy')}
      buttons={
        <>
          {apple ? <Button label="Continue with Apple" icon={AppleMark} busy={busy === 'apple'} disabled={!!busy} onPress={() => void run('apple', apple)} testID={ids.signIn.apple} /> : null}
          {google ? <Button label="Continue with Google" kind={apple ? 'quiet' : 'main'} icon={GoogleMark} busy={busy === 'google'} disabled={!!busy} onPress={() => void run('google', google)} testID={ids.signIn.google} /> : null}
          {!apple && !google ? <Txt>Sign-in isn&apos;t set up in this version yet.</Txt> : null}
        </>
      }
    />
  );
};
