import { BricolageGrotesque_600SemiBold } from '@expo-google-fonts/bricolage-grotesque/600SemiBold';
import { BricolageGrotesque_700Bold } from '@expo-google-fonts/bricolage-grotesque/700Bold';
import { InstrumentSans_400Regular } from '@expo-google-fonts/instrument-sans/400Regular';
import { InstrumentSans_500Medium } from '@expo-google-fonts/instrument-sans/500Medium';
import { InstrumentSans_600SemiBold } from '@expo-google-fonts/instrument-sans/600SemiBold';
import { useFonts } from 'expo-font';
import { Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CallProvider } from '../features/call/CallProvider';
import { useInviteAfterSetup } from '../features/invite/useInviteAfterSetup';
import { useNotificationTaps } from '../features/useNotificationTaps';
import { UpdateGate } from '../features/UpdateGate';
import { AuthProvider, useAuth } from '../lib/auth';
import { DataProvider, useData } from '../lib/data';
import { env } from '../lib/env';
import { useFlow } from '../lib/flow';
import { useDarkWanted, useLookReady } from '../lib/look';
import { watchForProblems } from '../lib/problems';
import { Loading, NoticeHost, OfflineBar, useColors } from '../ui';
import { useWebStyles } from '../ui/WebStyles';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);
watchForProblems();
export { ErrorBoundary } from '../features/ErrorBoundary';

export default function RootLayout() {
  const [fontsReady, fontError] = useFonts({ BricolageGrotesque_600SemiBold, BricolageGrotesque_700Bold, InstrumentSans_400Regular, InstrumentSans_500Medium, InstrumentSans_600SemiBold });
  const ready = fontsReady || !!fontError;
  const lookReady = useLookReady();
  const dark = useDarkWanted();
  useWebStyles();
  useEffect(() => {
    if (ready && lookReady) void SplashScreen.hideAsync().catch(() => undefined);
  }, [ready, lookReady]);
  if (!ready || !lookReady) return null;
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <DataProvider>
          <StatusBar style={dark ? 'light' : 'dark'} />
          <Frame>
            <CallProvider>
              <UpdateGate>
                <Pages />
              </UpdateGate>
            </CallProvider>
          </Frame>
        </DataProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const Frame = ({ children }: { children: ReactNode }) => (
  <View style={{ flex: 1, backgroundColor: useColors().bg }}>
    <OfflineBar />
    <View style={{ flex: 1 }}>{children}</View>
    <NoticeHost />
  </View>
);

const Pages = () => {
  const { uid } = useAuth();
  const { me, status } = useData();
  const { loaded } = useFlow();
  const c = useColors();
  const here = usePathname();
  useInviteAfterSetup();
  // Wait once, at launch, so a link straight to a page isn't turned away before we know who this is.
  const known = loaded && (uid === null || (!!uid && status !== 'loading'));
  const [started, setStarted] = useState(known);
  if (known && !started) setStarted(true);
  const inside = !!uid && status === 'ready' && !!me?.onboardingComplete;
  // The start page has to send people home first, or it would replace the page the notification opened.
  useNotificationTaps(started && inside && here !== '/');
  if (!started) return <Loading />;

  const settingUp = !!uid && status === 'ready' && !me?.onboardingComplete;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
      <Stack.Screen name="index" options={{ animation: 'fade' }} />
      <Stack.Protected guard={uid === null} redirectTo="index">
        <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
      <Stack.Protected guard={settingUp} redirectTo="index">
        <Stack.Screen name="setup/you" />
        <Stack.Screen name="setup/hours" />
      </Stack.Protected>
      <Stack.Protected guard={inside} redirectTo="index">
        <Stack.Screen name="setup/permissions" />
        <Stack.Screen name="setup/invite" />
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        <Stack.Screen name="invite" />
        <Stack.Screen name="add" />
        <Stack.Screen name="contacts" />
        <Stack.Screen name="friend/[uid]" />
        <Stack.Screen name="report/[uid]" />
        <Stack.Screen name="recap/[month]" />
        <Stack.Screen name="settings/profile" />
        <Stack.Screen name="settings/hours" />
        <Stack.Screen name="settings/time-zone" />
        <Stack.Screen name="settings/pause" />
        <Stack.Screen name="settings/blocked" />
        <Stack.Screen name="settings/rhythm" />
        <Stack.Screen name="settings/look" />
        <Stack.Screen name="settings/find" />
        <Stack.Screen name="settings/feed" />
        <Stack.Screen name="settings/delete" />
      </Stack.Protected>
      <Stack.Protected guard={env.backend === 'emulator'} redirectTo="index">
        <Stack.Screen name="dev/gallery" />
      </Stack.Protected>
      <Stack.Screen name="i/[code]" options={{ animation: 'fade' }} />
      <Stack.Screen name="help" />
      <Stack.Screen name="privacy" />
      <Stack.Screen name="terms" />
      <Stack.Screen name="+not-found" />
    </Stack>
  );
};
