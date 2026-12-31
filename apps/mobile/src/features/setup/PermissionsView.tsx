import { brand } from '@app/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { ids } from '../../lib/testIds';
import { BellIcon, Button, CheckIcon, LinkButton, MicIcon, Row, Screen, space, Txt, useColors } from '../../ui';
import type { Granted } from './permissions';

export const PermissionsView = ({ initial = null, ask, onNext, onOpenSettings }: { initial?: Granted | null; ask: () => Promise<Granted>; onNext: () => void; onOpenSettings: () => void }) => {
  const c = useColors();
  const [granted, setGranted] = useState<Granted | null>(initial);
  const [busy, setBusy] = useState(false);
  const allow = async () => {
    setBusy(true);
    const result = await ask();
    setBusy(false);
    setGranted(result);
    if (result.notifications && result.microphone) onNext();
  };
  const refused = granted && !(granted.notifications && granted.microphone);
  const done = <CheckIcon color={c.text} />;
  return (
    <Screen
      testID={ids.screen.permissions}
      title={refused ? 'You can still turn these on' : 'Two things we need'}
      footer={
        refused ? (
          <View style={{ gap: space.m }}>
            <Button label="Open phone settings" onPress={onOpenSettings} testID={ids.permissions.allow} />
            <Button label="Carry on without" kind="quiet" onPress={onNext} testID={ids.permissions.next} />
          </View>
        ) : (
          <>
            <Button label="Continue" busy={busy} onPress={() => void allow()} testID={ids.permissions.allow} />
            <LinkButton label="Later" align="center" onPress={onNext} testID={ids.permissions.skip} />
          </>
        )
      }
    >
      <Txt c="soft" style={{ marginBottom: space.l }}>{refused ? "That's fine. Here's what won't work until you do." : 'Your phone will ask you about each one.'}</Txt>
      <Row
        title="Notifications"
        detail={refused && !granted.notifications ? "You won't see when you missed a call, or when a friend says yes." : `So your phone can ${brand.callNoun}, and tell you when you missed a friend.`}
        left={<BellIcon color={c.text} />}
        right={granted?.notifications ? done : null}
      />
      <Row
        title="Microphone"
        detail={refused && !granted.microphone ? "Your friend won't be able to hear you." : 'So your friend can hear you. Calls are never recorded.'}
        left={<MicIcon color={c.text} />}
        right={granted?.microphone ? done : null}
      />
    </Screen>
  );
};
