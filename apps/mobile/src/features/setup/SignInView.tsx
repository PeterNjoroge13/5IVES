import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { zoneCity } from '../../lib/format';
import { ids } from '../../lib/testIds';
import { Avatar, Button, PlusIcon, Row, Screen, space, Txt } from '../../ui';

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

export const LiveSignInView = ({ buttons, error, onBack, onTerms, onPrivacy }: { buttons: ReactNode; error?: string | null; onBack: () => void; onTerms: () => void; onPrivacy: () => void }) => (
  <Screen testID={ids.screen.signIn} title="Sign in" onBack={onBack} footer={<View style={{ gap: space.m }}>{buttons}</View>}>
    <Txt c="soft">We use this to keep your account safe. We never post anything or look at your contacts.</Txt>
    {error ? <Txt c="dangerText" role="alert" style={{ marginTop: space.l }}>{error}</Txt> : null}
    <View style={{ flexGrow: 1 }} />
    <Row title="Terms" onPress={onTerms} testID={ids.settings.terms} />
    <Row title="Privacy" onPress={onPrivacy} testID={ids.settings.privacy} />
  </Screen>
);
