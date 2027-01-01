import { LIMITS, readPhone, type ApiOutput } from '@app/shared';

export interface Saved {
  name: string;
  phones: string[];
}
export type Book = { kind: 'refused' } | { kind: 'ok'; people: Saved[]; limited: boolean };
export type Match = ApiOutput['matchContacts']['people'][number] & { savedAs: string };

/** Each real number once, with the name it's saved under. The names stay on this phone. */
export const numbersIn = (people: Saved[], region: string | null): Map<string, string> => {
  const names = new Map<string, string>();
  for (const p of people)
    for (const text of p.phones) {
      const number = readPhone(text, region)?.number;
      if (number && !names.has(number) && names.size < LIMITS.contactsMax) names.set(number, p.name);
    }
  return names;
};

export const withNames = (found: ApiOutput['matchContacts']['people'], names: Map<string, string>): Match[] =>
  found
    .map((p) => ({ ...p, savedAs: names.get(p.phone) || p.displayName }))
    .sort((a, b) => a.savedAs.localeCompare(b.savedAs));
