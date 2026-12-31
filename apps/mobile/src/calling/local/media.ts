import { env } from '../../lib/env';
import type { CallMedia, MediaHandlers } from '../types';
import { setTalkingLevel } from './talking';

/** Stands in for the audio service: connects after a moment and pretends the friend is talking. */
const onlyLocal = () => {
  if (env.backend === 'live') throw new Error('The pretend call audio only works with the emulators.');
};

let connectTimer: ReturnType<typeof setTimeout> | null = null;
let talkTimer: ReturnType<typeof setInterval> | null = null;

const clear = () => {
  if (connectTimer) clearTimeout(connectTimer);
  if (talkTimer) clearInterval(talkTimer);
  connectTimer = talkTimer = null;
  setTalkingLevel(0);
};

export const localCallMedia: CallMedia = {
  async connect(_ticket, handlers: MediaHandlers) {
    onlyLocal();
    clear();
    connectTimer = setTimeout(() => {
      handlers.onConnected();
      handlers.onQuality('good');
      let t = 0;
      talkTimer = setInterval(() => {
        t += 1;
        // Sentences with pauses between them.
        const speaking = Math.sin(t / 9) > -0.2;
        setTalkingLevel(speaking ? 0.35 + 0.65 * Math.abs(Math.sin(t * 1.7) * Math.cos(t * 0.6)) : 0);
      }, 160);
    }, 800);
  },
  async disconnect() {
    clear();
  },
  async setMuted() {},
  async setSpeaker() {},
};
