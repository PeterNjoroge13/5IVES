import { getRecordingPermissionsAsync, requestRecordingPermissionsAsync } from 'expo-audio';
import * as Application from 'expo-application';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Notifications from 'expo-notifications';
import { Linking, Platform } from 'react-native';
import type { CallPermissions, PermissionState } from './permissions-types';

const stateOf = (p: { granted: boolean; canAskAgain: boolean }): PermissionState =>
  p.granted ? 'granted' : p.canAskAgain ? 'ask' : 'blocked';

/** Android asks about notifications only once a channel exists. The server's quiet messages use this one. */
async function prepareChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('default', {
    name: 'Friends',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

/** Written but needs a real phone. */
export const callPermissions: CallPermissions = {
  microphone: async () => stateOf(await getRecordingPermissionsAsync()),
  askMicrophone: async () => stateOf(await requestRecordingPermissionsAsync()),
  notifications: async () => stateOf(await Notifications.getPermissionsAsync()),
  async askNotifications() {
    await prepareChannel();
    return stateOf(await Notifications.requestPermissionsAsync());
  },
  fullScreenCallsMayBeOff: Platform.OS === 'android' && Number(Platform.Version) >= 34,
  async openFullScreenCallSettings() {
    try {
      await IntentLauncher.startActivityAsync('android.settings.MANAGE_APP_USE_FULL_SCREEN_INTENT', {
        data: `package:${Application.applicationId}`,
      });
    } catch {
      // Some phones don't have that page.
      await Linking.openSettings();
    }
  },
  openSettings: () => Linking.openSettings(),
};
