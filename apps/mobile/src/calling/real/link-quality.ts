import type { LinkQuality } from '../types';

/** What the media library last said about each side. No imports from it, so this can be tested anywhere. */
export interface LinkState {
  reconnecting: boolean;
  mine: string;
  friend: string;
}

export const freshLink: LinkState = { reconnecting: false, mine: 'unknown', friend: 'unknown' };

/** LiveKit's words are excellent, good, poor, lost and unknown. Unknown means "not measured yet", which isn't a problem. */
export function linkQuality(link: LinkState): LinkQuality {
  if (link.reconnecting || link.mine === 'lost') return 'reconnecting';
  // A friend who dropped off is also "weak" for me: my own connection is fine and I can't fix theirs.
  return [link.mine, link.friend].some((q) => q === 'poor' || q === 'lost') ? 'weak' : 'good';
}
