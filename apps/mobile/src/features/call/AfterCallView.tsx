import { talkedFor, type CallDoc } from '@app/shared';
import { View } from 'react-native';
import { firstName } from '../../lib/format';
import { ids } from '../../lib/testIds';
import { Avatar, Button, photoSize, Rings, Screen, space, Txt } from '../../ui';
import type { CallFace } from './IncomingView';

/** What happened, in one line. A miss reads the same whatever the reason was. */
export const AfterCallView = ({ friend, call, canTryElse, busy, error, onDone, onTryElse }: {
  friend: CallFace;
  call: Pick<CallDoc, 'outcome' | 'durationSeconds' | 'streakAfter' | 'counted'> | null;
  canTryElse: boolean;
  busy?: boolean;
  error?: string | null;
  onDone: () => void;
  onTryElse: () => void;
}) => {
  const talked = call?.outcome === 'talked';
  const streak = talked && call.counted ? (call.streakAfter ?? 0) : 0;
  return (
    <Screen
      testID={ids.screen.afterCall}
      footer={
        talked ? (
          <Button label="Done" onPress={onDone} testID={ids.call.done} />
        ) : (
          <View style={{ gap: space.m }}>
            {canTryElse ? <Button label="Try someone else" busy={busy} onPress={onTryElse} testID={ids.call.tryElse} /> : null}
            <Button label="Maybe tomorrow" kind={canTryElse ? 'quiet' : 'main'} disabled={busy} onPress={onDone} testID={ids.call.maybeTomorrow} />
          </View>
        )
      }
    >
      <View style={{ flexGrow: 1, justifyContent: 'center' }}>
        <Rings mode="parted" size={150} photo={<Avatar {...friend} size={photoSize(150)} />} />
        <View aria-live="polite" accessibilityLiveRegion="polite" style={{ marginTop: space.xxl }}>
          <Txt v="title" testID={ids.call.outcome}>
            {talked ? `You and ${firstName(friend.name)} talked for ${talkedFor(call.durationSeconds)}.` : "Didn't line up this time."}
          </Txt>
          {streak > 1 ? <Txt v="heading" role="presentation" c="lampText" style={{ marginTop: space.m }} testID={ids.call.streak}>{streak} weeks in a row</Txt> : null}
          {streak === 1 ? <Txt c="soft" style={{ marginTop: space.m }} testID={ids.call.streak}>That&apos;s one week. See you around.</Txt> : null}
          {!talked && canTryElse ? <Txt c="soft" style={{ marginTop: space.m }}>Someone else might be around.</Txt> : null}
          {error ? <Txt role="alert" style={{ marginTop: space.m }}>{error}</Txt> : null}
        </View>
      </View>
    </Screen>
  );
};
