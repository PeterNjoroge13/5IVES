import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import * as auth from 'firebase/auth';
import type { Persistence } from 'firebase/auth';
import { makeVault } from './vault';

/** The React Native build of the SDK exports this, but the shared types leave it out. */
const { getReactNativePersistence } = auth as unknown as {
  getReactNativePersistence(storage: ReturnType<typeof makeVault>): Persistence;
};

/** A call can wake the app while the phone is locked, so "only while unlocked" would sign people out of their calls. */
const options: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

const vault = makeVault(
  {
    get: (key) => SecureStore.getItemAsync(key, options),
    set: (key, value) => SecureStore.setItemAsync(key, value, options),
    remove: (key) => SecureStore.deleteItemAsync(key, options),
  },
  { get: (key) => AsyncStorage.getItem(key), set: (key, value) => AsyncStorage.setItem(key, value), remove: (key) => AsyncStorage.removeItem(key) },
);
/** The saved sign-in goes in the Keychain on iPhone and behind a Keystore key on Android. */
export const authPersistence = (): Persistence => getReactNativePersistence(vault);
