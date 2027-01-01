import type { AppErrorCode } from '@app/shared';

const WORDS: Record<AppErrorCode, string> = {
  closed: 'This account has been closed.',
  signedOut: 'Please sign in again.',
  invalid: "Something in there doesn't look right. Check it and try again.",
  notAllowed: "That isn't available right now.",
  notFound: "We couldn't find that. It may have been removed.",
  slowDown: "That's a lot of tries. Give it a few minutes.",
  usernameTaken: 'That username is taken. Try another one.',
  codeWrong: "That code isn't right, or it's too old. Check it, or ask for a new one.",
  inviteInvalid: 'This invite has run out. Ask your friend for a new link.',
  inviteOwn: 'This is your own invite. Send it to a friend.',
  alreadyFriends: "You're already friends.",
  tooLate: "Didn't line up this time.",
  otherDevice: 'You answered on another device.',
  unreachable: "They can't be called right now. Try another time.",
  nobodyFree: "Nobody else is free right now. Maybe tomorrow.",
  fallbackUsed: "You've already tried someone else today. Maybe tomorrow.",
  busy: "You're already on a call.",
  unexpected: "That didn't work. Check your connection and try again.",
};

const hasCode = (x: unknown): x is { code: AppErrorCode } =>
  typeof x === 'object' && x !== null && 'code' in x && typeof x.code === 'string' && x.code in WORDS;

export class AppError extends Error {
  constructor(
    readonly code: AppErrorCode,
    message: string,
  ) {
    super(message);
  }
}

/** Turns anything thrown into a sentence a person can use. The server's own words win. */
export const toAppError = (e: unknown): AppError => {
  if (e instanceof AppError) return e;
  const details = typeof e === 'object' && e !== null && 'details' in e ? e.details : null;
  if (!hasCode(details)) return new AppError('unexpected', WORDS.unexpected);
  // The SDK adds the HTTP status to the end of the sentence.
  const said = e instanceof Error ? e.message.replace(/\s*\[\d+\]$/, '') : '';
  const message = said && details.code !== 'unexpected' ? said : WORDS[details.code];
  return new AppError(details.code, message);
};
