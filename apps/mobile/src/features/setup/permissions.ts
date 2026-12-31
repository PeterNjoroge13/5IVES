import { requestRecordingPermissionsAsync } from 'expo-audio';
import { requestPermissionsAsync } from 'expo-notifications';

export interface Granted {
  notifications: boolean;
  microphone: boolean;
}
export const askPermissions = async (): Promise<Granted> => {
  const notifications = await requestPermissionsAsync().then((r) => r.granted, () => false);
  const microphone = await requestRecordingPermissionsAsync().then((r) => r.granted, () => false);
  return { notifications, microphone };
};
