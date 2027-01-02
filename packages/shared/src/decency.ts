import { brand } from './brand';
import { isOfficial } from './username';

/**
 * Names other people see. Notes stay out of this: only their writer reads them. A list can't catch everything, so
 * reports and `npm run admin` are the other half. It leans toward letting a real name through.
 */
const plain = (words: string): string[] =>
  words.split(' ').map((w) => w.replace(/[a-z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 97 + 13) % 26) + 97)));
/** Shifted by 13 letters, so nobody has to read these to work on the code. Never part of a name. */
const ANYWHERE = plain('avttre avttn snttbg shpx qvyqb oybjwbo unaqwbo phzfubg zbgureshpx puvyqcbea phagf');
/** Only as a word of their own, because real names contain them. */
const WHOLE = new Set(plain('snt sntf xvxr xvxrf fcvp fcvpf puvax puvaxf genaal genaavrf ergneq ergneqf phag fuvg ovgpu ovgpurf juber juberf fyhg fyhgf chffl cbea cbeab uvgyre anmv anmvf encvfg crqb crqbcuvyr cnrqbcuvyr cravf intvan xxx nffubyr tbbx tbbxf pbba pbbaf jrgonpx jrgonpxf gbjryurnq enturnq'));

const LOOKS_LIKE: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i' };

export const isIndecent = (name: string): boolean => {
  const flat = name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
  const read = flat.replace(/[013457@$!]/g, (c) => LOOKS_LIKE[c] as string);
  const letters = read.replace(/[^a-z]/g, '');
  if (ANYWHERE.some((w) => letters.includes(w))) return true;
  // "s h i t" and "s.h.i.t" are one word too.
  const spelledOut = /^(?:[a-z][^a-z]+)+[a-z][^a-z]*$/.test(read) ? [letters] : [];
  return [...read.split(/[^a-z]+/), ...flat.split(/[^a-z]+/), ...spelledOut].some((w) => WHOLE.has(w));
};

/** Characters that take up no space or turn the text around. The joiners stay: some languages and emoji need them. */
 
const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u00ad\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g;
export const tidyName = (name: string): string => name.replace(HIDDEN, ' ').replace(/\s+/g, ' ').trim();

/** Something a person could read out. A name of only spaces and joiners would look like nobody. */
export const isReadable = (name: string): boolean => /[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(name);

const OURS = [brand.name.toLowerCase().replace(/[^a-z0-9]/g, ''), brand.spoken];
/** "5ives Support" could only be someone pretending. */
export const poses = (name: string): boolean => {
  const letters = name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');
  return OURS.some((n) => letters.startsWith(n)) && isOfficial(letters);
};
