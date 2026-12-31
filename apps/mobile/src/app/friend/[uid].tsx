import type { Frequency } from '@app/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useCallFriend } from '../../features/call/CallProvider';
import { FriendView } from '../../features/friends/FriendView';
import { MissingFriend } from '../../features/friends/MissingFriend';
import { call } from '../../lib/api';
import { useData } from '../../lib/data';
import { toAppError } from '../../lib/errors';
import { firstName } from '../../lib/format';
import { goBack } from '../../lib/nav';
import { useNow } from '../../lib/now';
import { notify } from '../../ui';

export default function FriendPage() {
  const { uid } = useLocalSearchParams<{ uid: string }>();
  const { me, friends } = useData();
  const now = useNow(60_000);
  const callFriend = useCallFriend();
  const [calling, setCalling] = useState(false);
  const [callError, setCallError] = useState<string | null>(null);
  const [wanted, setWanted] = useState<Frequency | null>(null);
  const friend = friends.find((f) => f.uid === uid);
  if (!me) return null;
  if (!friend) return <MissingFriend />;
  const leave = (task: 'removeFriend' | 'blockUser', said: string) => async () => {
    await call(task, { friendUid: uid });
    notify(said);
    router.replace('/friends');
  };
  return (
    <FriendView
      friend={{ ...friend, frequency: wanted ?? friend.frequency }}
      now={now}
      zone={me.timeZone}
      calling={calling}
      callError={callError}
      savingFrequency={wanted !== null}
      onBack={() => goBack('/friends')}
      onCall={() => {
        setCalling(true);
        setCallError(null);
        void callFriend(uid).then(setCallError).finally(() => setCalling(false));
      }}
      onFrequency={(frequency) => {
        setWanted(frequency);
        call('setFriendFrequency', { friendUid: uid, frequency })
          .catch((e: unknown) => notify(toAppError(e).message))
          .finally(() => setWanted(null));
      }}
      onNote={async (note) => {
        await call('setFriendNote', { friendUid: uid, note });
      }}
      onRemove={leave('removeFriend', `${firstName(friend.name)} is removed.`)}
      onBlock={leave('blockUser', `${firstName(friend.name)} is blocked.`)}
      onReport={() => router.push(`/report/${uid}`)}
    />
  );
}
