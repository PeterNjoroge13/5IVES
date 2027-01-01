import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking } from 'react-native';
import { contactsOn, pickMore, readContacts } from '../features/find/contacts';
import { ContactsView, type Step } from '../features/find/ContactsView';
import { numbersIn, withNames } from '../features/find/match';
import { call } from '../lib/api';
import { useData } from '../lib/data';
import { goBack } from '../lib/nav';
import { deviceRegion } from '../lib/zone';

export default function Contacts() {
  const { me } = useData();
  /** `?number=new` comes from Settings, to change the number. */
  const { number } = useLocalSearchParams<{ number?: string }>();
  const [step, setStep] = useState<Step>(() => (me?.phone && !number ? { kind: 'ready' } : { kind: 'why' }));
  const back = () => goBack('/friends');
  if (!contactsOn || !me) return null;
  const look = async () => {
    const book = await readContacts();
    if (book.kind === 'refused') return setStep(book);
    const names = numbersIn(book.people, me.phone?.country || deviceRegion());
    const { people } = names.size ? await call('matchContacts', { phones: [...names.keys()] }) : { people: [] };
    setStep({ kind: 'done', people: withNames(people, names), limited: book.limited });
  };
  return (
    <ContactsView
      step={step}
      region={deviceRegion()}
      on={{
        back,
        next: () => setStep({ kind: 'number' }),
        change: () => setStep({ kind: 'number' }),
        send: async (phone) => {
          await call('startPhone', { phone });
          setStep({ kind: 'code', number: phone });
        },
        confirm: async (phone, code) => {
          await call('confirmPhone', { phone, code });
          setStep({ kind: 'ready' });
        },
        look,
        ask: async (phone) => void (await call('requestFriend', { phone })),
        invite: () => router.push('/invite'),
        settings: () => void Linking.openSettings(),
        // Whatever was chosen, look again. A failure leaves the list as it was.
        more: () => void pickMore().then(look).catch(() => undefined),
      }}
    />
  );
}
