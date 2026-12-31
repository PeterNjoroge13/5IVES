import { browserLocalPersistence, browserSessionPersistence, type Persistence } from 'firebase/auth';
import { env } from './env';

/** With the emulators each tab keeps its own sign-in, so two tabs can be two people. */
export const authPersistence = (): Persistence =>
  env.backend === 'emulator' ? browserSessionPersistence : browserLocalPersistence;
