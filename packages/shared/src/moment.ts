import type { CallDoc, FriendshipDoc } from './types';

const WORTH_COUNTING = new Set([5, 10, 25, 50, 75]);
const HOUR = 3600;
/** A shorter gap isn't worth pointing at. */
const LONG_GAP_DAYS = 14;

/**
 * One true thing about the call that just ended, or null. Most calls have none, and that's the point:
 * it only says something when there is something to say. `together` is the friendship after this call,
 * or null while it isn't known yet.
 */
export const callMoment = (
  call: Pick<CallDoc, 'counted' | 'gapDays' | 'durationSeconds'>,
  together: Pick<FriendshipDoc, 'totalCalls' | 'totalSeconds'> | null,
): string | null => {
  if (!call.counted) return null;
  if (call.gapDays === null) return 'Your first call together.';
  if (call.gapDays >= LONG_GAP_DAYS) return `Your first call in ${call.gapDays} days.`;
  if (!together) return null;
  const { totalCalls: calls, totalSeconds: seconds } = together;
  if (WORTH_COUNTING.has(calls) || (calls > 0 && calls % 100 === 0)) return `That was your ${calls}th call together.`;
  const hours = Math.floor(seconds / HOUR);
  if (hours > Math.floor((seconds - call.durationSeconds) / HOUR))
    return hours === 1 ? "You've talked for an hour in total now." : `You've talked for ${hours} hours in total now.`;
  return null;
};

export const WEEKS_IN_A_ROUND = 5;
/** Weeks in a row are drawn five at a time. How many of the five are full: week 5 fills them, week 6 starts again. */
export const weeksFilled = (weeks: number): number => (weeks < 1 ? 0 : ((weeks - 1) % WEEKS_IN_A_ROUND) + 1);
