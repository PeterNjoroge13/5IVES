import { brand, isOlder, type AppConfigDoc } from '@app/shared';
import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState, type ReactNode } from 'react';
import { Linking, Platform, View } from 'react-native';
import { db } from '../lib/firebase';
import { ids } from '../lib/testIds';
import { appVersion } from '../lib/version';
import { Button, Rings, Screen, space, Txt } from '../ui';

const platform = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web';
const store = platform === 'ios' ? brand.appStoreUrl : platform === 'android' ? brand.playStoreUrl : null;

export const UpdateView = ({ onUpdate }: { onUpdate: (() => void) | null }) => (
  <Screen testID={ids.screen.update} footer={onUpdate ? <Button label="Update" onPress={onUpdate} testID={ids.update.go} /> : undefined}>
    <View style={{ flexGrow: 1, justifyContent: 'center' }}>
      <Rings mode="apart" size={140} />
      <Txt v="title" style={{ marginTop: space.xxl }}>Time for an update</Txt>
      <Txt c="soft" style={{ marginTop: space.m }}>This version of {brand.name} is too old to work properly. Your account and your friends are fine.</Txt>
    </View>
  </Screen>
);

/** Stops an app that is too old for the server. If the answer can't be read, the app simply carries on. */
export const UpdateGate = ({ children }: { children: ReactNode }) => {
  const [needed, setNeeded] = useState<string | null>(null);
  useEffect(
    () => onSnapshot(doc(db, 'config', 'app'), (s) => setNeeded((s.data() as AppConfigDoc | undefined)?.minVersion?.[platform] ?? null), () => undefined),
    [],
  );
  if (!isOlder(appVersion, needed)) return children;
  return (
    <UpdateView
      onUpdate={platform === 'web' ? () => window.location.reload() : store ? () => void Linking.openURL(store) : null}
    />
  );
};
