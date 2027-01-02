import { describe, expect, it } from 'vitest';
import { callingCode, isOfficial, readPhone, usernameFrom, usernameSchema } from '../src';

const read = (u: string) => usernameSchema.safeParse(u);

describe('usernames', () => {
  it('come out lowercase', () => expect(read(' Ann.Lee_9 ').data).toBe('ann.lee_9'));
  it.each(['ab', 'a'.repeat(21), '9ann', '.ann', 'ann.', 'ann_', 'a..b', 'a._b', 'ann lee', 'ann-lee', 'añn', 'аnn', 'a/b', '__proto__', '@ann'])(
    'refuses %s', (u) => expect(read(u).success).toBe(false));
  it('keeps official-sounding names away from people', () => {
    for (const u of ['admin', 'fives', 'f1ves', 'fives_support', 'supp0rt', 'support99', 'fives.help', '5ives', '5ives_support']) expect(isOfficial(u), u).toBe(true);
    for (const u of ['ann', 'five', 'fiveson', 'helpful', 'teammate']) expect(isOfficial(u), u).toBe(false);
  });
  it('can be suggested from a name', () => {
    expect(usernameFrom('Zoë Hart')).toBe('zoehart');
    expect(usernameFrom('Oluwaseunfunmi Adebayo-Smith')).toHaveLength(17);
    for (const n of ['محمد', 'Bo', '12']) expect(usernameFrom(n)).toBe('');
    for (const n of ['Zoë Hart', '9 Lives', 'Oluwaseunfunmi Adebayo-Smith']) expect(read(usernameFrom(n)).success).toBe(true);
  });
});

describe('phone numbers', () => {
  it('are read the way people save them', () => {
    expect(readPhone('(202) 555-0123', 'US')).toEqual({ number: '+12025550123', country: 'US' });
    expect(readPhone('0712 345 678', 'KE')).toEqual({ number: '+254712345678', country: 'KE' });
    expect(readPhone('+44 7400 123456', 'US')).toEqual({ number: '+447400123456', country: 'GB' });
  });
  it.each(['', '911', '12', 'hello', '*100#'])('ignores %s', (n) => expect(readPhone(n, 'US')).toBeNull());
  it('needs a country or a plus sign', () => {
    expect(readPhone('202 555 0123')).toBeNull();
    expect(readPhone('202 555 0123', 'XX')).toBeNull();
    expect(callingCode('KE')).toBe('+254');
    expect(callingCode('XX')).toBeNull();
  });
});
