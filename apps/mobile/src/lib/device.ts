import { randomUUID } from 'expo-crypto';
import { phoneStorage } from './storage';

let id: Promise<string> | null = null;

/** A random name for this phone. It says nothing about the phone itself. */
export const getDeviceId = (): Promise<string> =>
  (id ??= (async () => {
    const saved = await phoneStorage.get('deviceId');
    if (saved) return saved;
    const fresh = randomUUID();
    await phoneStorage.set('deviceId', fresh);
    return fresh;
  })());
