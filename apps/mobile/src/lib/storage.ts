import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { env } from './env';

interface Store {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

/** Remembers things across restarts. Losing them is never serious, so failures count as "nothing saved". */
export const storage: Store = {
  get: (key) => AsyncStorage.getItem(key).catch(() => null),
  set: (key, value) => AsyncStorage.setItem(key, value).catch(() => undefined),
  remove: (key) => AsyncStorage.removeItem(key).catch(() => undefined),
};

const tab: Store = {
  get: async (key) => sessionStorage.getItem(key),
  set: async (key, value) => sessionStorage.setItem(key, value),
  remove: async (key) => sessionStorage.removeItem(key),
};
/** Per tab in a local browser, so two tabs behave like two phones. */
export const phoneStorage: Store = Platform.OS === 'web' && env.backend === 'emulator' && !env.play ? tab : storage;
