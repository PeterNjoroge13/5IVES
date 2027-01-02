import { beforeEach, expect, it } from 'vitest';
import { makeVault, type Drawer } from '../src/lib/vault';

const KEY = 'firebase:authUser:abc:[DEFAULT]';
const drawer = () => {
  const held = new Map<string, string>();
  const d: Drawer = {
    get: async (k) => held.get(k) ?? null,
    set: async (k, v) => {
      if (!/^[\w.-]+$/.test(k)) throw new Error(`The phone refuses this name: ${k}`);
      if (Buffer.byteLength(v) > 2048) throw new Error('Too long for the phone');
      held.set(k, v);
    },
    remove: async (k) => void held.delete(k),
  };
  return { ...d, held };
};
let secure: ReturnType<typeof drawer>;
let plain: ReturnType<typeof drawer>;
beforeEach(() => {
  secure = drawer();
  plain = drawer();
});
const long = JSON.stringify({ name: 'Zoë 李'.repeat(60), token: 'x'.repeat(4000) });

it('keeps a long sign-in, and never in ordinary storage', async () => {
  await makeVault(secure, plain).setItem(KEY, long);
  expect(await makeVault(secure, plain).getItem(KEY)).toBe(long);
  expect([...plain.held.values()]).toEqual(['yes']);
});

it('leaves nothing behind after a change or a sign-out', async () => {
  const v = makeVault(secure, plain);
  await v.setItem(KEY, long);
  await v.setItem(KEY, 'short');
  expect(await v.getItem(KEY)).toBe('short');
  expect(secure.held.size).toBe(2);
  await v.removeItem(KEY);
  expect([secure.held.size, plain.held.size]).toEqual([0, 0]);
});

it('does not sign in the next person after the app was deleted and installed again', async () => {
  await makeVault(secure, plain).setItem(KEY, long);
  expect(await makeVault(secure, drawer()).getItem(KEY)).toBeNull();
  expect(secure.held.size).toBe(0);
});

it('still has the old sign-in when saving a new one is cut off', async () => {
  await makeVault(secure, plain).setItem(KEY, 'old');
  let left = 2;
  const failing: Drawer = { ...secure, set: async (k, v) => (left-- > 0 ? secure.set(k, v) : Promise.reject(new Error('closed'))) };
  await expect(makeVault(failing, plain).setItem(KEY, long)).rejects.toThrow('closed');
  expect(await makeVault(secure, plain).getItem(KEY)).toBe('old');
});

it('takes turns, so the last save wins', async () => {
  const v = makeVault(secure, plain);
  await Promise.all([v.setItem(KEY, 'one'), v.setItem(KEY, 'two'), v.setItem(KEY, 'three')]);
  expect(await v.getItem(KEY)).toBe('three');
});
