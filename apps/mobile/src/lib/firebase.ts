import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, initializeAuth } from 'firebase/auth';
import { connectFirestoreEmulator, initializeFirestore } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions } from 'firebase/functions';
import { env } from './env';
import { authPersistence } from './persistence';

const app = initializeApp(env.firebase);
export const auth = initializeAuth(app, { persistence: authPersistence() });
export const db = initializeFirestore(app, {});
export const functions = getFunctions(app);

if (env.backend === 'emulator') {
  connectAuthEmulator(auth, `http://${env.emulatorHost}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(db, env.emulatorHost, 8080);
  connectFunctionsEmulator(functions, env.emulatorHost, 5001);
}
