import { Contact, ContactField, getPermissionsAsync, requestPermissionsAsync } from 'expo-contacts';
import { Platform } from 'react-native';
import { env } from '../../lib/env';
import type { Book, Saved } from './match';

export const contactsOn: boolean = env.backend === 'emulator' || env.contacts === 'on';
const PAGE = 500;

/** Asks the phone if it hasn't been asked, then reads names and numbers. Nothing else in a contact is touched. */
export const readContacts = async (): Promise<Book> => {
  const before = await getPermissionsAsync();
  const now = before.granted ? before : await requestPermissionsAsync();
  if (!now.granted) return { kind: 'refused' };
  const people: Saved[] = [];
  for (;;) {
    const page = await Contact.getAllDetails([ContactField.FULL_NAME, ContactField.PHONES], { limit: PAGE, offset: people.length });
    people.push(...page.map((c) => ({ name: c.fullName ?? '', phones: (c.phones ?? []).flatMap((p) => p.number ?? []) })));
    if (page.length < PAGE) break;
  }
  return { kind: 'ok', people, limited: now.accessPrivileges === 'limited' };
};

/** On iPhone someone can share just a few contacts. This lets them add more. */
export const pickMore = async (): Promise<void> => {
  if (Platform.OS === 'ios') await Contact.presentAccessPicker();
};
