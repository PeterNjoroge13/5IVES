import type { Granted } from './permissions';

/** The local web version uses neither: the sound is pretend and the ring shows on the page. */
export const askPermissions = async (): Promise<Granted> => ({ notifications: true, microphone: true });
