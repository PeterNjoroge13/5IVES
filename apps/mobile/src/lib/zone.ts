import { isValidTimeZone } from '@app/shared';
import { getCalendars } from 'expo-localization';

export const deviceZone = (): string => {
  const zone = getCalendars()[0]?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  return zone && isValidTimeZone(zone) ? zone : 'UTC';
};
