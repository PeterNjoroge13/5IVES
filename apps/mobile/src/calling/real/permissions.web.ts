import type { CallPermissions } from './permissions-types';

/** The browser version uses pretend calls, so it needs no permissions and never asks. */
export const callPermissions: CallPermissions = {
  microphone: async () => 'granted',
  askMicrophone: async () => 'granted',
  notifications: async () => 'granted',
  askNotifications: async () => 'granted',
  fullScreenCallsMayBeOff: false,
  openFullScreenCallSettings: async () => undefined,
  openSettings: async () => undefined,
};
