import {
  otherMember,
  type CallDoc,
  type Frequency,
  type FriendPrefDoc,
  type FriendshipDoc,
  type MyCallState,
  type PublicProfile,
  type RecapDoc,
  type UserDoc,
} from '@app/shared';
import { collection, doc, limit, onSnapshot, orderBy, query, where, type FirestoreError } from 'firebase/firestore';
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAuth } from './auth';
import { db } from './firebase';

export interface Friend {
  uid: string;
  name: string;
  photoURL: string | null;
  tint?: number | null;
  username?: string | null;
  /** My own reminder about them. */
  note?: string;
  friendship: FriendshipDoc;
  frequency: Frequency;
}
export type CallRecord = CallDoc & { id: string };

export interface Data {
  status: 'loading' | 'ready' | 'error';
  retry(): void;
  /** null when signed in but not set up yet. */
  me: UserDoc | null;
  /** Accepted, longest silence first. */
  friends: Friend[];
  /** They asked me. */
  requests: Friend[];
  /** I asked them. */
  waitingOn: Friend[];
  /** Newest first. */
  calls: CallRecord[];
  /** Newest first. */
  recaps: RecapDoc[];
  callState: MyCallState | null;
  /** Also works for people who are no longer friends, with a neutral name. */
  person(uid: string): { name: string; photoURL: string | null; tint?: number | null };
}

export const SOMEONE = 'Your friend';
const nothing: Data = {
  status: 'loading',
  retry: () => undefined,
  me: null,
  friends: [],
  requests: [],
  waitingOn: [],
  calls: [],
  recaps: [],
  callState: null,
  person: () => ({ name: SOMEONE, photoURL: null }),
};
const Context = createContext<Data>(nothing);
export const useData = (): Data => use(Context);
export const DataProviderFor = Context.Provider;

/** Everything on screen comes from these listeners. The app never writes to Firestore itself. */
export const DataProvider = ({ children }: { children: ReactNode }) => {
  const { uid } = useAuth();
  // A new key per person throws away the previous person's data.
  return uid ? (
    <Listeners key={uid} uid={uid}>
      {children}
    </Listeners>
  ) : (
    <Context value={nothing}>{children}</Context>
  );
};

const Listeners = ({ uid, children }: { uid: string; children: ReactNode }) => {
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [me, setMe] = useState<UserDoc | null | undefined>();
  const [friendships, setFriendships] = useState<FriendshipDoc[] | undefined>();
  const [profiles, setProfiles] = useState<Record<string, PublicProfile>>({});
  const [prefs, setPrefs] = useState<Record<string, FriendPrefDoc>>({});
  const [calls, setCalls] = useState<CallRecord[] | undefined>();
  const [recaps, setRecaps] = useState<RecapDoc[]>([]);
  const [callState, setCallState] = useState<MyCallState | null>(null);

  const retry = useCallback(() => {
    setFailed(false);
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    const essential = (_e: FirestoreError) => setFailed(true);
    const quiet = () => undefined;
    const mine = where('members', 'array-contains', uid);
    const stops = [
      onSnapshot(doc(db, 'users', uid), (s) => {
        // An empty answer from the cache only means we haven't reached the server yet.
        if (s.exists() || !s.metadata.fromCache) setMe((s.data() as UserDoc | undefined) ?? null);
      }, essential),
      onSnapshot(query(collection(db, 'friendships'), mine), (s) => {
        if (!s.empty || !s.metadata.fromCache) setFriendships(s.docs.map((d) => d.data() as FriendshipDoc));
      }, essential),
      onSnapshot(query(collection(db, 'calls'), mine, orderBy('ringingAt', 'desc'), limit(20)), (s) => {
        setCalls(s.docs.map((d) => ({ ...(d.data() as CallDoc), id: d.id })));
      }, essential),
      onSnapshot(collection(db, 'friendPrefs', uid, 'friends'), (s) => {
        setPrefs(Object.fromEntries(s.docs.map((d) => [d.id, d.data() as FriendPrefDoc])));
      }, quiet),
      onSnapshot(query(collection(db, 'recaps'), where('uid', '==', uid)), (s) => {
        setRecaps(s.docs.map((d) => d.data() as RecapDoc).sort((a, b) => b.month.localeCompare(a.month)));
      }, quiet),
      onSnapshot(doc(db, 'users', uid, 'state', 'call'), (s) => {
        setCallState((s.data() as MyCallState | undefined) ?? null);
      }, essential),
    ];
    return () => stops.forEach((stop) => stop());
  }, [uid, attempt]);

  // Sorted and joined so the profile listeners restart only when the set of people changes.
  const people = useMemo(
    () => (friendships ?? []).map((f) => otherMember(f.members, uid)).sort().join('/'),
    [friendships, uid],
  );
  useEffect(() => {
    if (!people) return;
    const stops = people.split('/').map((id) =>
      onSnapshot(doc(db, 'publicProfiles', id), (s) => {
        const profile = s.data() as PublicProfile | undefined;
        if (profile) setProfiles((all) => ({ ...all, [id]: profile }));
      }, () => undefined),
    );
    return () => stops.forEach((stop) => stop());
  }, [people, attempt]);

  const value = useMemo<Data>(() => {
    const person = (id: string) => ({
      name: profiles[id]?.displayName ?? SOMEONE,
      photoURL: profiles[id]?.photoURL ?? null,
      tint: profiles[id]?.tint ?? null,
    });
    const all: Friend[] = (friendships ?? []).map((friendship) => {
      const id = otherMember(friendship.members, uid);
      return { uid: id, ...person(id), username: profiles[id]?.username ?? null, friendship, frequency: prefs[id]?.frequency ?? 'normal', note: prefs[id]?.note ?? '' };
    });
    const pending = all.filter((f) => f.friendship.status === 'pending');
    const loaded = me !== undefined && friendships !== undefined && calls !== undefined;
    return {
      status: failed ? 'error' : loaded ? 'ready' : 'loading',
      retry,
      me: me ?? null,
      friends: all
        .filter((f) => f.friendship.status === 'accepted')
        .sort((a, b) => (a.friendship.lastTalkedAt ?? 0) - (b.friendship.lastTalkedAt ?? 0) || a.name.localeCompare(b.name)),
      requests: pending.filter((f) => f.friendship.requestedBy !== uid),
      waitingOn: pending.filter((f) => f.friendship.requestedBy === uid),
      calls: calls ?? [],
      recaps,
      callState,
      person,
    };
  }, [uid, failed, retry, me, friendships, profiles, prefs, calls, recaps, callState]);

  return <Context value={value}>{children}</Context>;
};
