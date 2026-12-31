import { useEffect } from 'react';
import { call } from '../../lib/api';
import { useData } from '../../lib/data';
import { toAppError } from '../../lib/errors';
import { rememberInvite, useFlow } from '../../lib/flow';
import { firstName } from '../../lib/format';
import { notify } from '../../ui';

/** Uses an invite and says what happened. */
export const redeem = async (code: string): Promise<void> => {
  const made = await call('redeemInvite', { code });
  const name = firstName(made.displayName);
  notify(made.status === 'accepted' ? `You and ${name} are friends now.` : `${name} just has to say yes.`);
};

/** The invite someone opened before signing up is used as soon as their account is ready. */
export const useInviteAfterSetup = (): void => {
  const { inviteCode } = useFlow();
  const { me } = useData();
  const ready = !!me?.onboardingComplete;
  useEffect(() => {
    if (!ready || !inviteCode) return;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const go = () =>
      redeem(inviteCode).then(
        () => rememberInvite(null),
        (e: unknown) => {
          const { code, message } = toAppError(e);
          if (code === 'unexpected' && ++tries < 4) {
            timer = setTimeout(go, 4000);
            return;
          }
          void rememberInvite(null);
          if (code !== 'alreadyFriends') notify(message);
        },
      );
    void go();
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [ready, inviteCode]);
};
