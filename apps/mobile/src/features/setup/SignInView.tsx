import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { zoneCity } from '../../lib/format';
import { ids } from '../../lib/testIds';
import { Avatar, Button, Field, PlusIcon, Row, Screen, space, Txt } from '../../ui';

export interface LocalPerson {
  uid: string;
  name: string;
  timeZone: string;
}

/** Local only: pick who to be. Each browser tab can be someone else. */
export const LocalSignInView = ({ people, onPick, onNew, onBack }: { people: readonly LocalPerson[]; onPick: (uid: string) => Promise<void>; onNew: () => Promise<void>; onBack: () => void }) => {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const act = async (id: string, task: () => Promise<void>) => {
    if (busy) return;
    setBusy(id);
    setError(null);
    try {
      await task();
    } catch {
      setError("That sign-in didn't work. Are the emulators running, with the demo people added?");
    }
    setBusy(null);
  };
  return (
    <Screen testID={ids.screen.signIn} title="Who are you today?" onBack={onBack}>
      <Txt c="soft" style={{ marginBottom: space.l }}>These people only exist on this computer. Open a second tab to be someone else at the same time.</Txt>
      {error ? <Txt c="dangerText" role="alert" style={{ marginBottom: space.m }}>{error}</Txt> : null}
      {people.map((p) => (
        <Row key={p.uid} title={p.name} detail={busy === p.uid ? 'Signing in…' : zoneCity(p.timeZone)} left={<Avatar uid={p.uid} name={p.name} photoURL={null} size={44} />} onPress={() => void act(p.uid, () => onPick(p.uid))} testID={ids.signIn.person(p.uid)} />
      ))}
      <View style={{ marginTop: space.xl }}>
        <Button label="New person" kind="quiet" icon={PlusIcon} busy={busy === 'new'} onPress={() => void act('new', onNew)} testID={ids.signIn.newPerson} />
      </View>
    </Screen>
  );
};

/** The play version: be yourself among sample friends, or step into someone else's app. */
export const PlaySignInView = ({ onNew, onSample, onBack }: { onNew: () => Promise<void>; onSample: () => Promise<void>; onBack: () => void }) => (
  <Screen
    testID={ids.screen.signIn}
    title="Just for playing"
    onBack={onBack}
    footer={
      <View style={{ gap: space.m }}>
        <Button label="Set up my profile" onPress={() => void onNew()} testID={ids.signIn.newPerson} />
        <Button label="Skip, use a sample one" kind="quiet" onPress={() => void onSample()} testID={ids.signIn.person('demo-maya')} />
      </View>
    }
  >
    <Txt c="soft">This is the real app with made-up friends. They pick up when it rings, but you won&apos;t hear anyone.</Txt>
    <Txt c="soft" style={{ marginTop: space.m }}>Nothing you type leaves this phone.</Txt>
  </Screen>
);

export const LiveSignInView = ({ buttons, error, onBack, onTerms, onPrivacy, onReview }: { buttons: ReactNode; error?: string | null; onBack: () => void; onTerms: () => void; onPrivacy: () => void; onReview?: () => void }) => (
  <Screen testID={ids.screen.signIn} title="Sign in" onBack={onBack} footer={<View style={{ gap: space.m }}>{buttons}</View>}>
    <Txt c="soft">We use this only to know it's you. We never post anything.</Txt>
    {error ? <Txt c="dangerText" role="alert" style={{ marginTop: space.l }}>{error}</Txt> : null}
    <View style={{ flexGrow: 1 }} />
    <Txt v="small" c="soft">By continuing you agree to the Terms. Harassment and abuse get an account closed.</Txt>
    <Row title="Terms" onPress={onTerms} testID={ids.settings.terms} />
    <Row title="Privacy" onPress={onPrivacy} testID={ids.settings.privacy} />
    {onReview ? <Row title="App review sign-in" onPress={onReview} testID={ids.signIn.review} /> : null}
  </Screen>
);

/** For the people who check the app before it's published. They can't be asked to use their own Apple or Google account. */
export const ReviewSignInView = ({ onSignIn, onBack }: { onSignIn: (email: string, password: string) => Promise<void>; onBack: () => void }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    if (busy || !email.trim() || !password) return;
    setBusy(true);
    setError(null);
    try {
      await onSignIn(email.trim(), password);
    } catch {
      setError("That sign-in didn't work. Check the email and password in the review notes.");
      setBusy(false);
    }
  };
  return (
    <Screen testID={ids.screen.signIn} title="App review sign-in" onBack={onBack} footer={<Button label="Sign in" busy={busy} disabled={!email.trim() || !password} onPress={() => void go()} testID={ids.signIn.review} />}>
      <Txt c="soft" style={{ marginBottom: space.xl }}>Only for the accounts in the review notes.</Txt>
      <View style={{ gap: space.l }}>
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textContentType="username" testID={ids.signIn.email} />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType="password" onSubmitEditing={() => void go()} error={error} testID={ids.signIn.password} />
      </View>
    </Screen>
  );
};
