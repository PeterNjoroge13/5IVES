import type { CallMedia } from '../types';

/** Real calls need a phone. This keeps the native modules out of the web bundle. */
const no = (): never => {
  throw new Error('Real call audio only works in the iPhone and Android apps.');
};
export const realCallMedia: CallMedia = { connect: no, disconnect: no, setMuted: no, setSpeaker: no };
