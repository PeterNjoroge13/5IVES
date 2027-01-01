/** Stands in for firebase/functions in the play version: the "server" is in this same page. */
import { ask } from './backend';

export const getFunctions = () => ({});
export const connectFunctionsEmulator = () => undefined;
export const httpsCallable = (_: unknown, name: string) => async (input: unknown) => ({ data: await ask(name, input) });
