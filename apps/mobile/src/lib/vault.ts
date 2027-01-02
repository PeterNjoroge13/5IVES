/** What the vault needs from the phone: its secure storage, and its ordinary storage. */
export interface Drawer {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}
interface Storage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** Secure storage is meant for about 2,000 bytes at a time, and a saved sign-in is longer. A character is at most 3 bytes. */
const PIECE = 650;

/**
 * Keeps the saved sign-in in the phone's secure storage, in pieces. A new value is written next to the old one and
 * only then takes its place, so closing the app halfway loses nothing.
 *
 * iPhone keeps secure storage after an app is deleted. A note in ordinary storage, which is deleted, tells a fresh
 * install apart, so the next person to install the app on this phone isn't signed in as the last one.
 */
export const makeVault = (secure: Drawer, plain: Drawer): Storage => {
  let last: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(task: () => Promise<T>): Promise<T> => {
    const mine = last.then(task, task);
    last = mine;
    return mine;
  };
  const nameOf = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, '_');
  const note = (key: string) => `vault.${nameOf(key)}`;
  const piece = (key: string, side: string, i: number) => `${nameOf(key)}.${side}.${i}`;

  /** "a.3": the value is in three pieces on side a. */
  const head = async (key: string): Promise<{ side: string; count: number } | null> => {
    const [side, count] = ((await secure.get(nameOf(key))) ?? '').split('.');
    return side && count ? { side, count: Number(count) } : null;
  };
  const clear = async (key: string): Promise<void> => {
    const old = await head(key);
    await secure.remove(nameOf(key));
    for (let i = 0; i < (old?.count ?? 0); i++) await secure.remove(piece(key, old!.side, i));
  };

  return {
    getItem: (key) =>
      inTurn(async () => {
        if (!(await plain.get(note(key)))) {
          await clear(key);
          return null;
        }
        const now = await head(key);
        if (!now) return null;
        const pieces = await Promise.all(Array.from({ length: now.count }, (_, i) => secure.get(piece(key, now.side, i))));
        return pieces.every((p) => p !== null) ? pieces.join('') : null;
      }),
    setItem: (key, value) =>
      inTurn(async () => {
        const old = await head(key);
        const side = old?.side === 'a' ? 'b' : 'a';
        const count = Math.max(1, Math.ceil(value.length / PIECE));
        for (let i = 0; i < count; i++) await secure.set(piece(key, side, i), value.slice(i * PIECE, (i + 1) * PIECE));
        await secure.set(nameOf(key), `${side}.${count}`);
        await plain.set(note(key), 'yes');
        for (let i = 0; i < (old?.count ?? 0); i++) await secure.remove(piece(key, old!.side, i));
      }),
    removeItem: (key) =>
      inTurn(async () => {
        await clear(key);
        await plain.remove(note(key));
      }),
  };
};
