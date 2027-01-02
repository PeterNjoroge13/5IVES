import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useOnline } from '../lib/online';
import { ids } from '../lib/testIds';
import { Button } from './controls';
import { Rings } from './Rings';
import { Screen } from './Screen';
import { space } from './theme';
import { Txt } from './Txt';
import { useSpoken } from './useSpoken';
import { useColors } from './useTheme';

/** Stays blank for a moment so quick loads don't flash. */
export const Loading = () => {
  const c = useColors();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 500);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View testID={ids.screen.loading} style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Loading" role="status">
      {slow ? <Rings mode="ringing" size={64} /> : null}
    </View>
  );
};
export const InlineLoading = () => (
  <View style={{ paddingVertical: space.xxl, alignItems: 'flex-start' }} role="status" accessibilityLabel="Loading">
    <ActivityIndicator color={useColors().soft} />
  </View>
);

export const ErrorScreen = ({ onRetry, onSignOut }: { onRetry: () => void; onSignOut?: () => void }) => (
  <Screen
    testID={ids.screen.error}
    footer={
      <>
        <Button label="Try again" onPress={onRetry} testID={ids.retry} />
        {onSignOut ? <View style={{ marginTop: space.s }}><Button label="Sign out" kind="quiet" onPress={onSignOut} testID={ids.settings.signOut} /></View> : null}
      </>
    }
  >
    <View style={{ flex: 1, justifyContent: 'center' }}>
      <Rings mode="parted" size={120} />
      <Txt v="title" style={{ marginTop: space.xxl }}>We can&apos;t reach your account</Txt>
      <Txt c="soft" style={{ marginTop: space.m }}>It&apos;s probably the connection. Everything is still there.</Txt>
    </View>
  </Screen>
);
export const InlineError = ({ message, onRetry }: { message: string; onRetry: () => void }) => (
  <View style={{ gap: space.l, paddingVertical: space.l }} role="alert">
    <Txt>{message}</Txt>
    <Button label="Try again" kind="quiet" onPress={onRetry} testID={ids.retry} />
  </View>
);

const OFFLINE = "You're offline. We'll catch up when you're back.";
export const OfflineBar = () => {
  const c = useColors();
  const online = useOnline();
  useSpoken(online ? null : OFFLINE);
  const edge = useSafeAreaInsets();
  return (
    <View aria-live="polite" style={{ backgroundColor: c.raised }}>
      {online ? null : (
        <View testID={ids.offline} style={{ paddingTop: edge.top + space.s, paddingBottom: space.s, paddingHorizontal: space.xl, alignItems: 'center' }}>
          <Txt v="smallStrong">{OFFLINE}</Txt>
        </View>
      )}
    </View>
  );
};
