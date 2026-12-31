import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import { demoPeople } from '../../../../../scripts/demo-people.mjs';
import { env } from '../../lib/env';
import { auth } from '../../lib/firebase';

const onlyLocal = () => {
  if (env.backend === 'live') throw new Error('Demo people only exist in the emulators.');
};
export const localPeople = demoPeople;

export const signInAs = async (uid: string): Promise<void> => {
  onlyLocal();
  const person = demoPeople.find((p) => p.uid === uid);
  if (!person) throw new Error('No such demo person');
  await signInWithEmailAndPassword(auth, person.email, person.password);
};
export const signInAsNewPerson = async (): Promise<void> => {
  onlyLocal();
  const id = Math.random().toString(36).slice(2, 10);
  await createUserWithEmailAndPassword(auth, `new-${id}@demo.test`, 'demo-password');
};
