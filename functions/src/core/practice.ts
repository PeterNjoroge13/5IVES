/**
 * Accounts for the people at Apple and Google who check the app before it's published. They can't bring a friend, or
 * wait up to a day for a ring. So each of theirs has a practice friend who picks up by themselves, and the day's ring
 * comes soon after they sign in. Everything else is the app everyone has: same rules, same limits, one ring a day.
 *
 * Only scripts/admin.mjs makes these accounts. What an account is can be told from its ID, and only the server picks
 * IDs, so nobody can turn a normal account into one.
 */
export const REVIEWER = 'review-';
export const PRACTICE = 'practice-';
export const isReviewer = (uid: string): boolean => uid.startsWith(REVIEWER);
export const isPractice = (uid: string): boolean => uid.startsWith(PRACTICE);

/** They get their rings from here, never from the planner, and are never paired with anyone else by it. */
export const isOutsideThePlan = (uid: string): boolean => isReviewer(uid) || isPractice(uid);

export interface SignIn {
  uid: string;
  token: { firebase?: { sign_in_provider?: string }; reviewUntil?: unknown };
}
/**
 * Everyone signs in with Apple or Google. Passwords work only for review accounts, only until their end date.
 * Without this, turning passwords on in Firebase would let anyone make an account with one.
 */
export const mayUse = (auth: SignIn, now: number): boolean => {
  const until = auth.token.reviewUntil;
  if (isReviewer(auth.uid)) return typeof until === 'number' && now < until;
  return !isPractice(auth.uid) && auth.token.firebase?.sign_in_provider !== 'password';
};
