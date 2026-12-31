import { describe, expect, it } from 'vitest';
import { freshLink, linkQuality } from '../src/calling/real/link-quality';

describe('link quality', () => {
  it('starts good, before anything was measured', () => {
    expect(linkQuality(freshLink)).toBe('good');
  });
  it.each([
    ['excellent', 'good', 'good'],
    ['poor', 'excellent', 'weak'],
    ['good', 'poor', 'weak'],
    ['good', 'lost', 'weak'],
    ['lost', 'good', 'reconnecting'],
  ])('mine %s and theirs %s is %s', (mine, friend, expected) => {
    expect(linkQuality({ reconnecting: false, mine, friend })).toBe(expected);
  });
  it('reconnecting wins over everything else', () => {
    expect(linkQuality({ reconnecting: true, mine: 'excellent', friend: 'poor' })).toBe('reconnecting');
  });
});
