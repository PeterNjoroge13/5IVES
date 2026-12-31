export type Env = Record<string, string | undefined>;

export const isEmulator = (env: Env): boolean =>
  env.FUNCTIONS_EMULATOR === 'true' || Boolean(env.FIRESTORE_EMULATOR_HOST);

/** Every local stand-in calls this first, so none of them can ever run for real people. */
export const onlyInEmulator = (what: string, env: Env): void => {
  if (!isEmulator(env))
    throw new Error(`${what} only runs in the emulator. Set PUSH_MODE=real and ROOMS_MODE=livekit.`);
};

export const mustHave = (env: Env, name: string): string => {
  const value = env[name];
  if (!value) throw new Error(`${name} is not set. See functions/.env.example.`);
  return value;
};
