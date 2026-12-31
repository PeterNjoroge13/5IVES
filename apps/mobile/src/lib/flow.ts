import { useSyncExternalStore } from 'react';
import { phoneStorage } from './storage';

/** What has to survive sign-up: the invite someone opened, and which setup pages are left. */
export interface Flow {
  loaded: boolean;
  inviteCode: string | null;
  /** True from finishing the hours page until the last setup page is done. */
  finishingSetup: boolean;
}
let flow: Flow = { loaded: false, inviteCode: null, finishingSetup: false };
const listeners = new Set<() => void>();
const set = (patch: Partial<Flow>) => {
  flow = { ...flow, ...patch };
  listeners.forEach((fn) => fn());
};

const ready = Promise.all([phoneStorage.get('inviteCode'), phoneStorage.get('finishingSetup')]).then(([code, setup]) =>
  // Something may have been set while this was loading.
  set({ loaded: true, inviteCode: flow.inviteCode ?? code, finishingSetup: flow.finishingSetup || setup === 'yes' }),
);

export const rememberInvite = async (code: string | null): Promise<void> => {
  await ready;
  set({ inviteCode: code });
  await (code ? phoneStorage.set('inviteCode', code) : phoneStorage.remove('inviteCode'));
};
export const setFinishingSetup = async (on: boolean): Promise<void> => {
  await ready;
  set({ finishingSetup: on });
  await (on ? phoneStorage.set('finishingSetup', 'yes') : phoneStorage.remove('finishingSetup'));
};

export const useFlow = (): Flow =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => flow,
    () => flow,
  );
