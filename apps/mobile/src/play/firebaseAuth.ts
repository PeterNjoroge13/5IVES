/** Stands in for firebase/auth in the play version: an account is just a name tag in the made-up database. */
import { demoPeople } from '../../../../scripts/demo-people.mjs';
import { addAccount, onPerson, setPerson, whoIsHere } from './backend';

interface Here {
  uid: string;
  displayName: string | null;
  providerData: { providerId: string; email: string | null }[];
}
const asUser = (uid: string | null): Here | null => (uid ? { uid, displayName: null, providerData: [] } : null);

const auth = {
  get currentUser() {
    return asUser(whoIsHere());
  },
};
export const initializeAuth = () => auth;
export const connectAuthEmulator = () => undefined;
export const browserLocalPersistence = {};
export const browserSessionPersistence = {};
export const onAuthStateChanged = (_: unknown, fn: (user: Here | null) => void) => onPerson((uid) => fn(asUser(uid)));
export const signOut = async () => setPerson(null);
export const signInWithEmailAndPassword = async (_: unknown, email: string) => setPerson(demoPeople.find((p) => p.email === email)?.uid ?? null);
export const createUserWithEmailAndPassword = async () => setPerson(await addAccount());

const none = async () => {
  throw new Error('Not in the play version');
};
export const signInWithPopup = none;
export const signInWithCredential = none;
export const updateProfile = none;
export class GoogleAuthProvider {}
export class OAuthProvider {}
