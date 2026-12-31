import { env } from '../../lib/env';
import { getDeviceId } from '../../lib/device';
import type { NativeCallUI } from '../types';
import { startRingtone, stopRingtone } from './ringtone';

/** The app draws its own incoming call screen, so this only makes the sound. */
const onlyLocal = () => {
  if (env.backend === 'live') throw new Error('The in-app call screen only works with the emulators.');
};

export const localCallUI: NativeCallUI = {
  systemScreen: false,
  start() {
    onlyLocal();
    return stopRingtone;
  },
  registerPush(onTokens) {
    onlyLocal();
    let wanted = true;
    void getDeviceId().then((id) => {
      if (wanted) onTokens({ pushKind: 'local', pushToken: `local-${id}`, alertToken: null });
    });
    return () => {
      wanted = false;
    };
  },
  async showIncoming() {
    onlyLocal();
    startRingtone();
  },
  async showOutgoing() {
    onlyLocal();
  },
  async answeredInApp() {
    stopRingtone();
  },
  async connected() {
    stopRingtone();
  },
  async ended() {
    stopRingtone();
  },
  async setMuted() {},
};
