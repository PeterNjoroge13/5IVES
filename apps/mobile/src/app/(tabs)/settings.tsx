import { brand } from '@app/shared';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { SettingsView, type SettingsPage } from '../../features/settings/SettingsView';
import { saveFile } from '../../features/settings/saveFile';
import { call } from '../../lib/api';
import { signedInWith, signOut, useAuth } from '../../lib/auth';
import { useData } from '../../lib/data';
import { toAppError } from '../../lib/errors';
import { useLook } from '../../lib/look';
import { useNow } from '../../lib/now';
import { notify } from '../../ui';

const PAGES: Record<Exclude<SettingsPage, 'recaps'>, Href> = {
  profile: '/settings/profile', hours: '/settings/hours', timeZone: '/settings/time-zone', pause: '/settings/pause',
  blocked: '/settings/blocked', help: '/help', privacy: '/privacy', terms: '/terms', delete: '/settings/delete', rhythm: '/settings/rhythm', look: '/settings/look', findable: '/settings/find', feed: '/settings/feed',
};

export default function Settings() {
  const { uid } = useAuth();
  const { me, recaps } = useData();
  const now = useNow(60_000);
  const [wanted, setWanted] = useState<boolean | null>(null);
  const [downloading, setDownloading] = useState(false);
  const look = useLook();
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
  const download = async () => {
    setDownloading(true);
    setError(null);
    try {
      const { file } = await call('exportMyData', {});
      const said = await saveFile(`${brand.slug}-data.json`, file);
      if (said) notify(said);
    } catch (e) {
      setError(toAppError(e).message);
    }
    setDownloading(false);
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
      look={look}
      account={signedInWith()}
      downloading={downloading}
      onDownload={() => void download()}
      onOpen={(page) => router.push(page === 'recaps' ? `/recap/${recaps[0]?.month}` : PAGES[page])}
      onNotifications={(on) => void setNotifications(on)}
      onSignOut={signOut}
    />
  );
}
