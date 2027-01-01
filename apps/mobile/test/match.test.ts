import { describe, expect, it } from 'vitest';
import { numbersIn, withNames } from '../src/features/find/match';

describe('looking in contacts', () => {
  const book = [
    { name: 'Sam from work', phones: ['(202) 555-0116', '*86', ''] },
    { name: 'Sam twice', phones: ['+12025550116'] },
    { name: 'Asha', phones: ['+254 712 345 678'] },
    { name: 'Bank', phones: ['911'] },
  ];
  it('reads each real number once, and only sends numbers', () => {
    expect([...numbersIn(book, 'US')]).toEqual([['+12025550116', 'Sam from work'], ['+254712345678', 'Asha']]);
    expect([...numbersIn(book, null).keys()]).toEqual(['+12025550116', '+254712345678']);
  });
  it('shows people under the name I saved', () => {
    const p = { displayName: 'Samuel', photoURL: null, tint: null, username: null, phone: '+12025550116' };
    expect(withNames([p], numbersIn(book, 'US'))[0]?.savedAs).toBe('Sam from work');
    expect(withNames([p], new Map())[0]?.savedAs).toBe('Samuel');
  });
});
