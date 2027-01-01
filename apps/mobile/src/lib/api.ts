import type { ApiInput, ApiName, ApiOutput, devApi } from '@app/shared';
import { httpsCallable } from 'firebase/functions';
import type { z } from 'zod';
import { toAppError } from './errors';
import { functions } from './firebase';

const TIMEOUT_MS = 20_000;

const send = async (name: string, input: unknown): Promise<unknown> => {
  try {
    return (await httpsCallable(functions, name, { timeout: TIMEOUT_MS })(input)).data;
  } catch (e) {
    throw toAppError(e);
  }
};

/** Every change the app makes goes through here. Throws an AppError with friendly words. */
export const call = <N extends ApiName>(name: N, input: ApiInput<N>): Promise<ApiOutput[N]> =>
  send(name, input) as Promise<ApiOutput[N]>;

type DevApi = typeof devApi;
/** Emulator only. The server refuses these anywhere else. */
export const devCall = <N extends keyof DevApi>(name: N, input: z.input<DevApi[N]>): Promise<unknown> => send(name, input);

/** Play version only: forgets everything and brings back the sample people. */
export const startOver = (): Promise<unknown> => send('playStartOver', {});
