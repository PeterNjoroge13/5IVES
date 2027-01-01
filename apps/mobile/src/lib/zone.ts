import { isValidTimeZone } from '@app/shared';
import { getCalendars, getLocales } from 'expo-localization';

export const deviceZone = (): string => {
  const zone = getCalendars()[0]?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  return zone && isValidTimeZone(zone) ? zone : 'UTC';
};

/** "US". Where this phone is set up for, to read phone numbers without a country code. */
export const deviceRegion = (): string | null => getLocales()[0]?.regionCode ?? null;
