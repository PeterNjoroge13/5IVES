import { localDate, type Feed } from '@app/shared';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { FeedView } from '../../features/feed/FeedView';
import { call } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useData } from '../../lib/data';
import { toAppError } from '../../lib/errors';
import { useNow } from '../../lib/now';

/** It only changes once a day, unless someone leaves. So there's nothing to gain from looking often. */
const STALE_MS = 10 * 60_000;

export default function FeedTab() {
  const { uid } = useAuth();
  const { me, friends, person } = useData();
  const focused = useIsFocused();
  const now = useNow(60_000);
  const [got, setGot] = useState<{ feed: Feed; for: string; at: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [turningOn, setTurningOn] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const on = me?.inFeed !== false;
  const day = me ? localDate(now, me.timeZone) : '';
  const wanted = JSON.stringify([day, on, friends.map((f) => f.uid).sort()]);
  const fresh = got?.for === wanted && now - got.at < STALE_MS;
  useEffect(() => {
    if (!focused || !day || fresh) return;
    let current = true;
    call('getFeed', {}).then(
      (feed) => {
        if (!current) return;
        setError(null);
        setGot({ feed, for: wanted, at: Date.now() });
      },
      (e: unknown) => current && setError(toAppError(e).message),
    );
    return () => {
      current = false;
    };
  }, [focused, day, fresh, wanted, attempt]);

  if (!uid || !me) return null;
  const turnOn = async () => {
    setTurningOn(true);
    try {
      await call('setInFeed', { on: true });
    } catch (e) {
      setError(toAppError(e).message);
    }
    setTurningOn(false);
  };
  // An old answer stays up while a new one loads, except when it's about a different switch.
  const feed = got && got.feed.on === on ? got.feed : null;
  return (
    <FeedView
      feed={feed}
      uid={uid}
      me={{ name: me.displayName, photoURL: me.photoURL, tint: me.tint }}
      person={person}
      now={now}
      zone={me.timeZone}
      error={feed ? null : error}
      turningOn={turningOn}
      onRetry={() => {
        setError(null);
        setAttempt((n) => n + 1);
      }}
      onTurnOn={() => void turnOn()}
      onSettings={() => router.push('/settings/feed')}
      onOpen={(id) => router.push(`/friend/${id}`)}
    />
  );
}
