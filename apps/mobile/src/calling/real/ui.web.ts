import type { NativeCallUI } from '../types';

/** Real calls need a phone. This keeps the native modules out of the web bundle. */
const no = (): never => {
  throw new Error('The system call screen only works in the iPhone and Android apps.');
};
export const realCallUI: NativeCallUI = {
  systemScreen: true,
  start: no,
  registerPush: no,
  showIncoming: no,
  showOutgoing: no,
  answeredInApp: no,
  connected: no,
  ended: no,
  setMuted: no,
};
