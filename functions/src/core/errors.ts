import { brand, type AppErrorCode } from '@app/shared';

/** What people read. Short, plain, and never anyone's fault. */
const MESSAGES: Record<AppErrorCode, string> = {
  closed: `This account has been closed. If you think that's a mistake, write to ${brand.supportEmail}.`,
  signedOut: 'Please sign in again.',
  invalid: "Something there doesn't look right. Check it and try again.",
  notAllowed: "You can't do that here.",
  notFound: "We couldn't find that.",
  slowDown: "That's a lot at once. Try again in a little while.",
  usernameTaken: 'That username is taken. Try another one.',
  codeWrong: "That code isn't right, or it's too old. Check it, or ask for a new one.",
  inviteInvalid: "This invite doesn't work anymore. Ask your friend for a new one.",
  inviteOwn: 'This is your own invite. Send it to a friend.',
  alreadyFriends: "You're already friends.",
  tooLate: 'This call has already wrapped up.',
  otherDevice: 'You picked up on another device.',
  unreachable: "They can't be reached right now. Try another time.",
  nobodyFree: 'Nobody else is free right now. Maybe tomorrow.',
  fallbackUsed: "You've already tried someone else today. Maybe tomorrow.",
  busy: "You're already on a call.",
  unexpected: 'Something went wrong. Please try again.',
};

/** The only kind of error whose words reach the app. */
export class AppError extends Error {
  constructor(
    readonly code: AppErrorCode,
    message: string = MESSAGES[code],
  ) {
    super(message);
    this.name = 'AppError';
  }
}
