import type { ApiInput } from '@app/shared';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useCallFriend } from '../../features/call/CallProvider';
import { homeState } from '../../features/home/homeState';
import { HomeView } from '../../features/home/HomeView';
import { useCallNeed } from '../../features/home/useCallNeed';
import { call } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useData } from '../../lib/data';
import { toAppError } from '../../lib/errors';
import { hoursSummary, monthName } from '../../lib/format';
import { useNow } from '../../lib/now';

const WEEK = 7 * 24 * 3_600_000;

export default function Home() {
  const { uid } = useAuth();
  const { me, friends, requests, waitingOn, calls, recaps, person } = useData();
  const now = useNow(20_000);
  const callFriend = useCallFriend();
  const [noOverlap, setNoOverlap] = useState<string[] | null>(null);
  const { need, turnOn } = useCallNeed();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Ask again whenever friends or my own hours change.
  const question = useMemo(() => JSON.stringify([friends.map((f) => f.uid).sort(), me?.availability, me?.timeZone]), [friends, me?.availability, me?.timeZone]);
  const hasFriends = friends.length > 0;
  useEffect(() => {
    if (!hasFriends) return;
    let wanted = true;
    // Only an extra hint, so a failure just means the usual message.
    call('getSharedHours', {}).then((r) => wanted && setNoOverlap(r.noOverlap), () => undefined);
    return () => {
      wanted = false;
    };
  }, [question, hasFriends]);

  if (!uid || !me) return null;
  const state = homeState({ uid, me, friendUids: friends.map((f) => f.uid), waitingOn: waitingOn.length, calls, noOverlap, now });
  const run = async (task: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (e) {
      setError(toAppError(e).message);
    }
    setBusy(false);
  };
  const pause = (p: ApiInput<'setPaused'>['pause']) => run(() => call('setPaused', { pause: p }));
  const recap = recaps[0] && now - recaps[0].createdAt < WEEK ? recaps[0] : null;
  return (
    <HomeView
      state={state}
      person={person}
      friends={friends}
      possible={friends.filter((f) => f.frequency !== 'never' && !noOverlap?.includes(f.uid))}
      hours={hoursSummary(me.availability)}
      requestCount={requests.length}
      recapMonth={recap ? monthName(recap.month) : null}
      now={now}
      zone={me.timeZone}
      off={need}
      busy={busy}
      error={error}
      on={{
        invite: () => router.push('/add'),
        editHours: () => router.push('/settings/hours'),
        resume: () => void pause('off'),
        skip: (skip) => void run(() => call('skipToday', { skip })),
        callBack: (friendUid) => void run(async () => setError(await callFriend(friendUid))),
        openFriend: (id) => router.push(`/friend/${id}`),
        openRequests: () => router.push('/friends'),
        turnOn,
        openRecap: () => recap && router.push(`/recap/${recap.month}`),
      }}
    />
  );
}
