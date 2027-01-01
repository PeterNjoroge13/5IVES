import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { call } from '../../lib/api';
import { env } from '../../lib/env';
import { toAppError } from '../../lib/errors';
import { contactsOn } from '../find/contacts';
import { notify } from '../../ui';
import { InviteFriendsView } from './InviteFriendsView';
import { canShare, copyLink, inviteUrl, shareLink } from './link';

export const InviteFriends = ({ setup, onDone }: { setup: boolean; onDone: () => void }) => {
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shared, setShared] = useState(false);
  const load = useCallback(() => {
    setError(null);
    call('createInvite', {}).then((made) => setLink(inviteUrl(made)), (e: unknown) => setError(toAppError(e).message));
  }, []);
  useEffect(load, [load]);
  const act = async (task: () => Promise<'shared' | 'copied' | 'closed'>) => {
    try {
      const result = await task();
      if (result !== 'closed') setShared(true);
      if (result === 'copied') notify('Link copied.');
    } catch {
      notify('Select the link and copy it by hand.');
    }
  };
  return (
    <InviteFriendsView
      link={link}
      error={error}
      setup={setup}
      shared={shared}
      canShare={canShare()}
      canCopy={Platform.OS === 'web'}
      onShare={() => link && void act(() => shareLink(link))}
      onCopy={() => env.play ? notify('Links only work in the real app. Your sample friends are ready.') : link && void act(async () => { await copyLink(link); return 'copied'; })}
      onRetry={load}
      onDone={onDone}
      onContacts={contactsOn ? () => router.push('/contacts') : undefined}
    />
  );
};
