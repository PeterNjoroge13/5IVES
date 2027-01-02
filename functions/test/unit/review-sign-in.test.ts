import { describe, expect, it } from 'vitest';
import { mayUse } from '../../src/core/practice';

const NOW = 1_800_000_000_000;
const by = (uid: string, provider: string, reviewUntil?: unknown) => mayUse({ uid, token: { firebase: { sign_in_provider: provider }, reviewUntil } }, NOW);

describe('who may use the server', () => {
  it('everyone who signed in with Apple or Google', () => {
    expect(by('AbC123', 'apple.com')).toBe(true);
    expect(by('AbC123', 'google.com')).toBe(true);
  });
  it('nobody who made their own account with a password', () => {
    expect(by('AbC123', 'password')).toBe(false);
    expect(by('AbC123', 'password', NOW + 1)).toBe(false);
  });
  it('a reviewer, until the end date', () => {
    expect(by('review-1', 'password', NOW + 1)).toBe(true);
    for (const until of [NOW, NOW - 1, undefined, 'forever', null]) expect(by('review-1', 'password', until)).toBe(false);
  });
  it('never a practice friend', () => {
    expect(by('practice-1', 'password', NOW + 1)).toBe(false);
    expect(by('practice-1', 'custom', NOW + 1)).toBe(false);
  });
});
