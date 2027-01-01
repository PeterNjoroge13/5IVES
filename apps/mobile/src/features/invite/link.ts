import { brand } from '@app/shared';
import { Platform, Share } from 'react-native';
import { env } from '../../lib/env';

/** The server knows its own address. On this computer the link has to open this computer's app. */
export const inviteUrl = ({ code, url }: { code: string; url: string }): string =>
  Platform.OS === 'web' && env.backend === 'emulator' && !env.play ? `${window.location.origin}/i/${code}` : url;

const message = (url: string) => `Let's talk more. ${brand.name} calls us both at the same moment, once a day, for five minutes. ${url}`;

export type Shared = 'shared' | 'copied' | 'closed';
/** A link from the play version leads nowhere, so it never goes to a real friend. */
export const canShare = (): boolean => !env.play && (Platform.OS !== 'web' || typeof navigator.share === 'function');

export const copyLink = async (url: string): Promise<void> => navigator.clipboard.writeText(url);

export const shareLink = async (url: string): Promise<Shared> => {
  if (Platform.OS !== 'web') {
    const result = await Share.share({ message: message(url) });
    return result.action === Share.dismissedAction ? 'closed' : 'shared';
  }
  if (!canShare()) {
    await copyLink(url);
    return 'copied';
  }
  try {
    await navigator.share({ text: message(url) });
    return 'shared';
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') return 'closed';
    throw e;
  }
};
