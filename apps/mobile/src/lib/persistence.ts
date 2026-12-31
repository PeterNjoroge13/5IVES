import AsyncStorage from '@react-native-async-storage/async-storage';
import * as auth from 'firebase/auth';
import type { Persistence } from 'firebase/auth';

/** The React Native build of the SDK exports this, but the shared types leave it out. */
const { getReactNativePersistence } = auth as unknown as {
  getReactNativePersistence(storage: typeof AsyncStorage): Persistence;
};
export const authPersistence = (): Persistence => getReactNativePersistence(AsyncStorage);
