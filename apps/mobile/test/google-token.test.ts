import { expect, it, vi } from 'vitest';
import { googleToken, playToken, type PlayServices } from '../src/features/setup/googleToken';

const asked = { clientId: 'client', redirectUri: 'app:/back', codeVerifier: 'proof' };

it('trades the code from the sign-in page for the token Firebase needs', async () => {
  const exchange = vi.fn(async () => ({ idToken: 'id' }));
  expect(await googleToken({ type: 'success', params: { code: 'c' } }, asked, exchange)).toBe('id');
  expect(exchange).toHaveBeenCalledWith({ code: 'c', clientId: 'client', redirectUri: 'app:/back', extraParams: { code_verifier: 'proof' } });
});
it('takes a closed window as a change of mind, and anything else as a failure', async () => {
  const never = vi.fn();
  for (const type of ['cancel', 'dismiss']) expect(await googleToken({ type }, asked, never)).toBeNull();
  for (const answer of [{ type: 'error' }, { type: 'success', params: {} }, { type: 'locked' }]) await expect(googleToken(answer, asked, never)).rejects.toThrow();
  expect(never).not.toHaveBeenCalled();
  await expect(googleToken({ type: 'success', params: { code: 'c' } }, asked, async () => ({}))).rejects.toThrow('no token');
});
it('on Android, lets the person pick an account every time', async () => {
  const steps: string[] = [];
  const google = (answer: Awaited<ReturnType<PlayServices['signIn']>>): PlayServices => ({
    hasPlayServices: async () => Boolean(steps.push('check')),
    signOut: async () => {
      steps.push('forget');
      throw new Error('nobody was signed in');
    },
    signIn: async () => {
      steps.push('ask');
      return answer;
    },
  });
  expect(await playToken(google({ type: 'success', data: { idToken: 'id' } }))).toBe('id');
  expect(steps).toEqual(['check', 'forget', 'ask']);
  expect(await playToken(google({ type: 'cancelled' }))).toBeNull();
  await expect(playToken(google({ type: 'success', data: { idToken: null } }))).rejects.toThrow('no token');
});
