import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { useEffect } from 'react';
import { pageFrom } from '../lib/pushLink';

/** Android keeps a tapped push's data in a different place from iPhone. */
const linkIn = ({ request }: Notifications.Notification): unknown => {
  if (request.content.data?.link) return request.content.data.link;
  const trigger = request.trigger;
  return trigger && 'remoteMessage' in trigger ? trigger.remoteMessage?.data.link : undefined;
};

/** Opens the page a notification is about, also when the tap is what started the app. */
export const useNotificationTaps = (ready: boolean): void => {
  const tap = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!ready || !tap) return;
    // Once only: signing in again later must not open it a second time.
    Notifications.clearLastNotificationResponse();
    const page = pageFrom(linkIn(tap.notification));
    if (page) router.push(page as Href);
  }, [ready, tap]);
};
