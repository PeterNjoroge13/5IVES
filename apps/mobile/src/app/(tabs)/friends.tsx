import { router } from 'expo-router';
import { useState } from 'react';
import { FriendsView } from '../../features/friends/FriendsView';
import { call } from '../../lib/api';
import { useData } from '../../lib/data';
import { toAppError } from '../../lib/errors';
import { useNow } from '../../lib/now';

export default function Friends() {
  const { me, friends, requests, waitingOn } = useData();
  const now = useNow(60_000);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!me) return null;
  const respond = async (friendUid: string, accept: boolean) => {
    setBusyUid(friendUid);
    setError(null);
    try {
      await call('respondToFriendRequest', { friendUid, accept });
    } catch (e) {
      setError(toAppError(e).message);
    }
    setBusyUid(null);
  };
  return <FriendsView friends={friends} requests={requests} waitingOn={waitingOn} now={now} zone={me.timeZone} busyUid={busyUid} error={error} onOpen={(uid) => router.push(`/friend/${uid}`)} onInvite={() => router.push('/invite')} onRespond={(uid, accept) => void respond(uid, accept)} />;
}
