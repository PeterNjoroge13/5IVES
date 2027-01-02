import { describe, expect, it } from 'vitest';
import { api, brand, displayNameSchema, isIndecent, tidyName } from '../src';

const rot13 = (s: string) => s.replace(/[a-z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 84) % 26) + 97));

describe('names other people see', () => {
  it('lets real names through, also ones that contain a rude word', () => {
    for (const name of [
      'Maya Chen', 'Zoë', '李小龍', 'محمد', 'Dick Van Dyke', 'Jean Shittu', 'Porntip N', 'Leonard Slutsky', 'Scunthorpe Sam', 'Nazir', 'Pedro',
      'Therapist Tom', 'Anne-Marie', "O'Brien", 'X Æ 12', 'J.R.R. Tolkien', 'Sam 5', '🦊', 'Hancock', 'Niger Delta', 'می‌خواهم',
    ])
      expect(displayNameSchema.safeParse(name).success, name).toBe(true);
  });
  it('turns away slurs and the usual disguises', () => {
    for (const shifted of ['shpx lbh', 'f u v g', 'f.u.v.g', 'snt', 'xvxr', 'K shpxre K'.toLowerCase(), 'sh\u0301px'])
      expect(isIndecent(rot13(shifted)), shifted).toBe(true);
    expect(isIndecent(rot13('avttre').replace('i', '1').replace('e', '3'))).toBe(true);
  });
  it('takes out characters nobody can see, and refuses a name made of them', () => {
    expect(tidyName(' Ann\u202e\u200b  Lee\n')).toBe('Ann Lee');
    for (const empty of ['\u200b\u2060', '\u200d', '...']) expect(displayNameSchema.safeParse(empty).success).toBe(false);
  });
  it('refuses a name that sounds like us', () => {
    for (const name of [brand.name, `${brand.name} Support`, `${brand.spoken} team`]) expect(displayNameSchema.safeParse(name).success, name).toBe(false);
  });
  it('holds for usernames too, when one is chosen', () => {
    const bad = rot13('shpxre_77');
    for (const name of ['checkUsername', 'setUsername'] as const) expect(api[name].safeParse({ username: bad }).success).toBe(false);
    expect(api.setUsername.safeParse({ username: 'maya.chen' }).success).toBe(true);
  });
});
