import { expect, it } from 'vitest';
import { pageFrom } from '../src/lib/pushLink';

it('opens only the pages our own notifications point to', () => {
  for (const ok of ['/friends', '/friend/abc_123', '/recap/2027-01']) expect(pageFrom(ok)).toBe(ok);
  for (const no of [undefined, 7, '', 'https://evil.example', '/settings/delete', '/friend/a/../../settings', '/friends?x=1', '//friends'])
    expect(pageFrom(no)).toBeNull();
});
