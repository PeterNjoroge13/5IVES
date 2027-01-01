/** Stands in for firebase/firestore in the play version: only what the app listens to. */
import { store } from './backend';
import { Doc, Folder, type Query, type Snap } from './store';

type Step = (q: Query) => Query;
export const initializeFirestore = () => ({});
export const connectFirestoreEmulator = () => undefined;
export const doc = (_: unknown, ...path: string[]) => new Doc(store, path.join('/'));
export const collection = (_: unknown, ...path: string[]) => new Folder(store, path.join('/'));
export const where = (...a: Parameters<Query['where']>): Step => (q) => q.where(...a);
export const orderBy = (...a: Parameters<Query['orderBy']>): Step => (q) => q.orderBy(...a);
export const limit = (n: number): Step => (q) => q.limit(n);
export const query = (from: Query, ...steps: Step[]) => steps.reduce((q, step) => step(q), from);

const metadata = { fromCache: false, hasPendingWrites: false };
const one = (s: Snap) => ({ id: s.id, metadata, exists: () => s.exists, data: () => s.data() });

export const onSnapshot = (what: Doc | Query, next: (s: unknown) => void): (() => void) => {
  let last: string | null = null;
  let live = true;
  const look = () => {
    if (!live) return;
    const docs = what instanceof Doc ? [what.now()] : what.now().docs;
    const seen = JSON.stringify(docs.map((d) => [d.id, d.data()]));
    if (seen === last) return;
    last = seen;
    next(what instanceof Doc ? one(docs[0] as Snap) : { docs: docs.map(one), empty: docs.length === 0, size: docs.length, metadata });
  };
  const stop = store.watch(look);
  // Never before the caller has its "stop" function.
  queueMicrotask(look);
  return () => {
    live = false;
    stop();
  };
};
