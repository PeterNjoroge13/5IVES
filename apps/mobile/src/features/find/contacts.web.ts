import { env } from '../../lib/env';
import type { Book } from './match';

/** Browsers have no contacts. With the emulators, a made-up address book stands in. */
export const contactsOn: boolean = env.backend === 'emulator';

export const readContacts = async (): Promise<Book> => ({
  kind: 'ok',
  limited: false,
  people: [
    { name: 'Dentist', phones: ['(202) 555-0170'] },
    { name: 'Marcus R', phones: ['202-555-0111'] },
    { name: 'Nia', phones: ['+1 202 555 0117'] },
    { name: 'Sam from work', phones: ['(202) 555-0116', '*86'] },
    { name: 'No number', phones: [] },
  ],
});

export const pickMore = async (): Promise<void> => undefined;
