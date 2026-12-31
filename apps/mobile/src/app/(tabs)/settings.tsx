import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { SettingsView, type SettingsPage } from '../../features/settings/SettingsView';
import { call } from '../../lib/api';
import { signOut, useAuth } from '../../lib/auth';
import { useData } from '../../lib/data';
import { toAppError } from '../../lib/errors';
import { useNow } from '../../lib/now';

const PAGES: Record<Exclude<SettingsPage, 'recaps'>, Href> = {
  profile: '/settings/profile', hours: '/settings/hours', timeZone: '/settings/time-zone', pause: '/settings/pause',
  blocked: '/settings/blocked', privacy: '/privacy', terms: '/terms', delete: '/settings/delete',
};

export default function Settings() {
  const { uid } = useAuth();
  const { me, recaps } = useData();
  const now = useNow(60_000);
  const [wanted, setWanted] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!uid || !me) return null;
  const setNotifications = async (on: boolean) => {
    setWanted(on);
    setError(null);
    try {
      await call('updateProfile', { notificationsEnabled: on });
    } catch (e) {
      setError(toAppError(e).message);
    }
    setWanted(null);
  };
  return (
    <SettingsView
      uid={uid}
      me={me}
      now={now}
      hasRecaps={recaps.length > 0}
      notifications={wanted ?? me.notificationsEnabled}
      savingNotifications={wanted !== null}
      error={error}
      onOpen={(page) => router.push(page === 'recaps' ? `/recap/${recaps[0]?.month}` : PAGES[page])}
      onNotifications={(on) => void setNotifications(on)}
      onSignOut={signOut}
    />
  );
}
