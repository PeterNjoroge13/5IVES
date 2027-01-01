import { usernameSchema } from '@app/shared';
import { router } from 'expo-router';
import { AddFriendView } from '../features/find/AddFriendView';
import { contactsOn } from '../features/find/contacts';
import { call } from '../lib/api';
import { useData } from '../lib/data';
import { firstName } from '../lib/format';
import { goBack } from '../lib/nav';
import { notify } from '../ui';

export default function Add() {
  const { me } = useData();
  return (
    <AddFriendView
      me={me?.username ?? null}
      onBack={() => goBack('/friends')}
      // Something that can't be a username can't be anyone's.
      onFind={async (username) => (usernameSchema.safeParse(username).success ? (await call('findPerson', { username })).person : null)}
      onAsk={async (username) => {
        const { displayName, status } = await call('requestFriend', { username });
        const name = firstName(displayName);
        notify(status === 'accepted' ? `You and ${name} are friends now.` : `Asked. We'll tell you when ${name} says yes.`);
        // So they can see it waiting there.
        router.replace('/friends');
      }}
      onContacts={contactsOn ? () => router.push('/contacts') : undefined}
      onLink={() => router.push('/invite')}
    />
  );
}
