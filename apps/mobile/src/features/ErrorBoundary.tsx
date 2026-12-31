import type { ErrorBoundaryProps } from 'expo-router';
import { usePathname } from 'expo-router';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { reportProblem } from '../lib/problems';
import { placeOf } from '../lib/scrub';
import { ids } from '../lib/testIds';
import { Button, Screen, Txt } from '../ui';

/** Shown if a page breaks. The error itself is only useful to a developer. */
export const ErrorBoundary = ({ error, retry }: ErrorBoundaryProps) => {
  const where = usePathname();
  useEffect(() => reportProblem(error, placeOf(where)), [error, where]);
  return (
  <SafeAreaProvider>
    <Screen testID={ids.screen.error} title="Something broke" footer={<Button label="Try again" onPress={() => void retry()} testID={ids.retry} />}>
      <Txt c="soft">That&apos;s on us. Your account and your calls are fine.</Txt>
    </Screen>
  </SafeAreaProvider>
  );
};
