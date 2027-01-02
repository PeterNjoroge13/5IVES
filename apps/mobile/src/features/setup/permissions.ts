import { callPermissions } from '../../calling/real/permissions';

export interface Granted {
  notifications: boolean;
  microphone: boolean;
}
export const askPermissions = async (): Promise<Granted> => {
  // One prompt at a time.
  const notifications = await callPermissions.askNotifications().catch(() => 'blocked');
  const microphone = await callPermissions.askMicrophone().catch(() => 'blocked');
  return { notifications: notifications === 'granted', microphone: microphone === 'granted' };
};
