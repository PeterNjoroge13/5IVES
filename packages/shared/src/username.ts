import { z } from 'zod';
import { brand } from './brand';

export const USERNAME = { min: 3, max: 20 } as const;

/** Always lowercase, so two names can't differ only in capitals. */
export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(USERNAME.min, 'Use at least 3 letters')
  .max(USERNAME.max, 'Use 20 letters or fewer')
  .regex(/^[a-z]/, 'Start with a letter')
  .regex(/^[a-z0-9._]+$/, 'Use only letters, numbers, dots and underscores')
  .regex(/^(?!.*[._]{2}).*[a-z0-9]$/, "Dots and underscores can't be doubled or come last");

const NAMES = [brand.name.toLowerCase().replace(/[^a-z0-9]/g, ''), brand.spoken];
/** Names that would let someone pass for the people who run the app. */
const OFFICIAL = new Set([
  ...NAMES, 'admin', 'administrator', 'moderator', 'support', 'help', 'helpdesk', 'official', 'staff', 'team', 'security',
  'safety', 'system', 'root', 'owner', 'privacy', 'terms', 'abuse', 'report', 'contact', 'info', 'billing', 'apple', 'google', 'null', 'undefined', 'deleted', 'everyone',
]);
/** "f1ves_support" and "Admin99" count too. */
export const isOfficial = (username: string): boolean => {
  const plain = username.replace(/[._]/g, '').replace(/1/g, 'i').replace(/0/g, 'o').replace(/\d+$/, '');
  return OFFICIAL.has(plain) || OFFICIAL.has(username) || NAMES.some((name) => plain.startsWith(name) && OFFICIAL.has(plain.slice(name.length)));
};

/** "Zoë Hart" as "zoehart". Empty when there's nothing to work with, such as a name in another script. */
export const usernameFrom = (name: string): string => {
  const letters = name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^\d+/, '').slice(0, USERNAME.max - 3);
  return letters.length >= USERNAME.min ? letters : '';
};
