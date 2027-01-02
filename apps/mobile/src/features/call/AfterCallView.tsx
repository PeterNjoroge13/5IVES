import { callMoment, LIMITS, talkedFor, WEEKS_IN_A_ROUND, weeksFilled, type CallDoc, type FriendshipDoc } from '@app/shared';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { firstName } from '../../lib/format';
import { haptics } from '../../lib/haptics';
import { ids } from '../../lib/testIds';
import { Avatar, Button, Field, LinkButton, Rings, Screen, space, Txt, useSpoken, WEEK_LANDS_MS, Weeks } from '../../ui';
import type { CallFace } from './IncomingView';

const weeksLine = (n: number) => (n === 1 ? "That's one week." : `${n} weeks in a row`);

/** What happened, in one line, and how to leave it well. A miss reads the same whatever the reason was. */
export const AfterCallView = ({ friend, call, together = null, note = '', canTryElse, busy, error, onNote, onDone, onTryElse }: {
  friend: CallFace;
  call: Pick<CallDoc, 'outcome' | 'durationSeconds' | 'streakAfter' | 'counted' | 'gapDays'> | null;
  /** The friendship with this call already in it. Null until it is. */
  together?: Pick<FriendshipDoc, 'totalCalls' | 'totalSeconds'> | null;
  /** What I wrote down before this call. */
  note?: string;
  canTryElse: boolean;
  busy?: boolean;
  error?: string | null;
  /** Rejects with a sentence. Missing when we aren't friends any more. */
  onNote?: (note: string) => Promise<void>;
  onDone: () => void;
  onTryElse: () => void;
}) => {
  const talked = call?.outcome === 'talked';
  const weeks = talked && call.counted ? (call.streakAfter ?? 0) : 0;
  const moment = talked ? callMoment(call, together) : null;
  const [writing, setWriting] = useState(false);
  const [text, setText] = useState(note);
  const [saving, setSaving] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const name = firstName(friend.name);
  const outcome = talked ? `You and ${name} talked for ${talkedFor(call.durationSeconds)}.` : "Didn't line up this time.";
  useSpoken(outcome);

  useEffect(() => {
    if (!weeks) return;
    const round = weeksFilled(weeks) === WEEKS_IN_A_ROUND;
    const timer = setTimeout(round ? haptics.fiveWeeks : haptics.week, WEEK_LANDS_MS + 120);
    return () => clearTimeout(timer);
  }, [weeks]);

  const done = async () => {
    const wanted = text.trim();
    if (!writing || !onNote || wanted === note) return onDone();
    setSaving(true);
    setNoteError(null);
    try {
      await onNote(wanted);
      onDone();
    } catch (e) {
      setNoteError(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  };
  return (
    <Screen
      testID={ids.screen.afterCall}
      footer={
        talked ? (
          <Button label="Done" busy={saving} onPress={() => void done()} testID={ids.call.done} />
        ) : (
          <View style={{ gap: space.m }}>
            {canTryElse ? <Button label="Try someone else" busy={busy} onPress={onTryElse} testID={ids.call.tryElse} /> : null}
            <Button label="Maybe tomorrow" kind={canTryElse ? 'quiet' : 'main'} disabled={busy} onPress={onDone} testID={ids.call.maybeTomorrow} />
          </View>
        )
      }
    >
      <View style={{ flexGrow: 1, justifyContent: 'center' }}>
        <Rings mode={talked ? 'touching' : 'parted'} size={writing ? 96 : 150} photo={(size) => <Avatar {...friend} size={size} />} />
        <View aria-live="polite" accessibilityLiveRegion="polite" style={{ marginTop: space.xl }}>
          <Txt v="title" testID={ids.call.outcome}>
            {outcome}
          </Txt>
          {moment ? <Txt c="soft" style={{ marginTop: space.s }} testID={ids.call.moment}>{moment}</Txt> : null}
          {weeks ? (
            <View style={{ marginTop: space.xl, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.l, rowGap: space.s }}>
              <Weeks weeks={weeks} arriving />
              <Txt v="strong" testID={ids.call.streak}>{weeksLine(weeks)}</Txt>
            </View>
          ) : null}
          {!talked && canTryElse ? <Txt c="soft" style={{ marginTop: space.m }}>Someone else might be around.</Txt> : null}
          {error ? <Txt role="alert" style={{ marginTop: space.m }}>{error}</Txt> : null}
        </View>
        {talked && onNote ? (
          <View style={{ marginTop: space.xl }}>
            {writing ? (
              <Field label="Something to ask next time" value={text} onChangeText={setText} multiline autoFocus maxLength={LIMITS.noteMaxChars} placeholder="How did the move go?" error={noteError} testID={ids.friend.note} />
            ) : (
              <LinkButton label={note ? 'Change what to ask next time' : 'Something to ask next time?'} onPress={() => setWriting(true)} testID={ids.call.nextTime} />
            )}
          </View>
        ) : null}
      </View>
    </Screen>
  );
};
