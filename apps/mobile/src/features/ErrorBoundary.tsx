import type { ErrorBoundaryProps } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ids } from '../lib/testIds';
import { Button, Screen, Txt } from '../ui';

/** Shown if a page breaks. The error itself is only useful to a developer. */
export const ErrorBoundary = ({ retry }: ErrorBoundaryProps) => (
  <SafeAreaProvider>
    <Screen testID={ids.screen.error} title="Something broke" footer={<Button label="Try again" onPress={() => void retry()} testID={ids.retry} />}>
      <Txt c="soft">That&apos;s on us. Your account and your calls are fine.</Txt>
    </Screen>
  </SafeAreaProvider>
);
