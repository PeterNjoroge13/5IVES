import { env } from '../lib/env';
import { localCallMedia } from './local/media';
import { localCallUI } from './local/ui';
import { realCallMedia } from './real/media';
import { realCallUI } from './real/ui';
import type { CallMedia, NativeCallUI } from './types';

export * from './types';
export const nativeCallUI: NativeCallUI = env.callUI === 'system' ? realCallUI : localCallUI;
export const callMedia: CallMedia = env.callMedia === 'livekit' ? realCallMedia : localCallMedia;
