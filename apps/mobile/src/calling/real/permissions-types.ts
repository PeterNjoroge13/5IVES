/** "ask" means the system prompt can still be shown. "blocked" means only the phone's settings can change it. */
export type PermissionState = 'granted' | 'ask' | 'blocked';

export interface CallPermissions {
  microphone(): Promise<PermissionState>;
  askMicrophone(): Promise<PermissionState>;
  notifications(): Promise<PermissionState>;
  askNotifications(): Promise<PermissionState>;
  /**
   * True on Android 14 and later, where a call may show as a banner instead of filling the lock screen.
   * Android gives apps no reliable answer from JavaScript, so offer the setting without claiming it is off.
   */
  readonly fullScreenCallsMayBeOff: boolean;
  openFullScreenCallSettings(): Promise<void>;
  openSettings(): Promise<void>;
}
